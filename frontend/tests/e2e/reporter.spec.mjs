import { test, expect } from '@playwright/test'
import { noHorizontalOverflow } from './fixtures.mjs'

const FAKE_JWT = 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiJyZXBfMSIsInJvbGUiOiJyZXBvcnRlciJ9.c2ln'

const MOCK_REPORTER = {
  id: 'rep_qa_1',
  userId: 'rep_qa_1',
  name: 'Suhas Vetal',
  email: 'suhasvetal@gmail.com',
  role: 'reporter',
  status: 'active',
  profileImage: '',
}

const MOCK_ARTICLES = [
  {
    id: 'art_1',
    title: { en: 'Pune metro commuter ridership hits record high', mr: 'पुणे मेट्रोला प्रवाशांचा विक्रमी प्रतिसाद' },
    content: { en: '<p>Full commuter story content for mobile QA.</p>' },
    categoryId: 'City News',
    city: 'Pune',
    approvalStatus: 'approved',
    authorName: 'Suhas Vetal',
    sourceLanguage: 'en',
    createdAt: '2026-12-10T10:00:00.000Z',
  },
  {
    id: 'art_2',
    title: { en: 'Shivajinagar traffic diversion notice for weekend' },
    content: { en: '<p>Traffic police issued advisory.</p>' },
    categoryId: 'Crime',
    city: 'Pune',
    approvalStatus: 'pending',
    authorName: 'Suhas Vetal',
    sourceLanguage: 'en',
    createdAt: '2026-12-12T08:00:00.000Z',
  },
]

test.describe('Reporter Portal mobile & desktop UI responsiveness and buttons', () => {
  test.beforeEach(async ({ page }) => {
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.pageErrors = errors

    let articlesState = [...MOCK_ARTICLES]
    let papersState = [
      { id: 'pap_1', title: 'Pune Morning Edition', editionDate: '2026-12-12', pdfUrl: 'https://example.com/ed1.pdf' },
    ]
    let tickerState = {
      liveTicker: { text: 'Live Pune Municipal Update' },
      myRequests: [{ id: 'tr_1', proposedTickerText: 'Breaking: Pune rainfall alert', status: 'pending', createdAt: '2026-12-12T09:00:00.000Z' }],
      pendingRequest: { id: 'tr_1', proposedTickerText: 'Breaking: Pune rainfall alert', status: 'pending' },
    }

    await page.addInitScript((token) => {
      try {
        localStorage.setItem('token', token)
        localStorage.setItem('starNewsLanguage', 'en')
      } catch {}
    }, FAKE_JWT)

    await page.route('**/api/**', async (route) => {
      const req = route.request()
      const u = new URL(req.url())
      const p = u.pathname
      const method = req.method()

      if (p === '/api/auth/me') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MOCK_REPORTER) })
      }
      if (p === '/api/reporter/news' && method === 'GET') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ articles: articlesState }) })
      }
      if (p === '/api/reporter/news' && method === 'POST') {
        const body = req.postDataJSON() || {}
        const created = {
          id: `art_${Date.now()}`,
          title: body.title || { en: 'Submitted story' },
          content: body.content || { en: '<p>Story</p>' },
          categoryId: body.categoryId || 'City News',
          city: body.city || '',
          approvalStatus: 'pending',
          authorName: body.authorName || MOCK_REPORTER.name,
          sourceLanguage: body.sourceLanguage || 'en',
          createdAt: new Date().toISOString(),
        }
        articlesState = [created, ...articlesState]
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, article: created }) })
      }
      if (p.startsWith('/api/reporter/news/') && method === 'PUT') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) })
      }
      if (p === '/api/reporter/breaking-ticker' && method === 'GET') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(tickerState) })
      }
      if (p === '/api/reporter/breaking-ticker' && method === 'POST') {
        const body = req.postDataJSON() || {}
        tickerState = {
          ...tickerState,
          pendingRequest: { id: 'tr_new', proposedTickerText: body.text, status: 'pending' },
          myRequests: [{ id: 'tr_new', proposedTickerText: body.text, status: 'pending', createdAt: new Date().toISOString() }, ...tickerState.myRequests],
        }
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) })
      }
      if (p === '/api/reporter/enewspaper' && method === 'GET') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ papers: papersState }) })
      }
      if (p.startsWith('/api/reporter/enewspaper/') && method === 'DELETE') {
        const id = p.split('/').pop()
        papersState = papersState.filter((x) => x.id !== id)
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true }) })
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({}) })
    })
  })

  test('all tabs, buttons, quick actions, modals, and forms work cleanly without clipping', async ({ page }) => {
    await page.goto('/reporter')
    await expect(page.getByRole('heading', { name: 'Submit News Article' })).toBeVisible({ timeout: 20_000 })

    // Regression guard: <main> must never collapse below 300px on mobile or desktop
    const mainBox = await page.locator('main').boundingBox()
    expect(mainBox).toBeTruthy()
    expect(mainBox.height).toBeGreaterThan(300)

    // All 6 navigation buttons must be visible (not cut off off-screen on phones)
    const nav = page.locator('aside[aria-label="Reporter portal sections"]')
    for (const label of ['Submit News', 'My Submissions', 'Breaking Ticker', 'E-Newspapers', 'My Profile', 'Help & Support']) {
      await expect(nav.getByRole('button', { name: new RegExp(label, 'i') })).toBeVisible()
    }
    await noHorizontalOverflow(page)

    // Ensure Main Image upload button sits fully inside viewport and card
    const uploadMainBox = await page.locator('main label', { hasText: 'Upload' }).first().boundingBox()
    const viewport = page.viewportSize()
    expect(uploadMainBox).toBeTruthy()
    expect(uploadMainBox.x + uploadMainBox.width).toBeLessThanOrEqual(viewport.width + 1)

    // 1. Switch to My Submissions -> search -> preview modal -> close -> Edit -> Cancel Edit
    await nav.getByRole('button', { name: /My Submissions/i }).click()
    await expect(page.getByRole('heading', { name: 'My News Submissions' })).toBeVisible()
    await expect(page.getByText('Pune metro commuter ridership hits record high')).toBeVisible()

    // Search works on both mobile & desktop
    await page.getByPlaceholder(/Search your submissions|Search submissions, news/i).filter({ visible: true }).first().fill('Shivajinagar')
    await expect(page.getByText('Pune metro commuter ridership hits record high')).toHaveCount(0)
    await expect(page.getByText('Shivajinagar traffic diversion notice for weekend')).toBeVisible()
    await page.getByRole('button', { name: 'Clear search' }).filter({ visible: true }).first().click()
    await expect(page.getByText('Pune metro commuter ridership hits record high')).toBeVisible()
    await noHorizontalOverflow(page)

    // View submission modal opens and closes cleanly
    await page.getByRole('button', { name: /^View$/i }).first().click()
    await expect(page.getByRole('button', { name: 'Edit Story' })).toBeVisible()
    await page.getByRole('button', { name: 'Close submission preview' }).click()
    await expect(page.getByRole('button', { name: 'Edit Story' })).toHaveCount(0)

    // Edit button loads article in form & Cancel Edit resets cleanly
    await page.getByRole('button', { name: /^Edit$/i }).first().click()
    await expect(page.getByRole('heading', { name: 'Edit News Article' })).toBeVisible()
    await page.getByRole('button', { name: 'Cancel Edit' }).click()
    await expect(page.getByRole('heading', { name: 'Submit News Article' })).toBeVisible()

    // 2. Submit News form submits cleanly and jumps to My Submissions
    await page.getByPlaceholder('Enter a compelling article title').fill('Mobile QA test headline')
    await page.locator('.rte-surface').click()
    await page.locator('.rte-surface').fill('Breaking local update typed cleanly from mobile portal QA.')
    await page.locator('main form button[type="submit"]').click()
    await expect(page.getByRole('heading', { name: 'My News Submissions' })).toBeVisible({ timeout: 10_000 })
    await expect(page.getByText('Mobile QA test headline')).toBeVisible()

    // 3. Header notification bell & profile dropdown open, toggle cleanly, and alert routes to Breaking Ticker
    await page.getByRole('button', { name: 'Notifications' }).click()
    await expect(page.getByText('Breaking Ticker Pending')).toBeVisible()
    await page.getByText('Breaking Ticker Pending').click()
    await expect(page.getByRole('heading', { name: 'Breaking News Ticker' })).toBeVisible()

    await page.getByRole('button', { name: 'Account menu' }).click()
    await expect(page.getByText('suhasvetal@gmail.com')).toBeVisible()
    await page.getByRole('button', { name: /My Profile & Photo/i }).click()
    await expect(page.getByRole('heading', { name: 'Reporter Profile' })).toBeVisible()
    await expect(page.getByText(/Min 2MB upload limit supported/i)).toBeVisible()
    await noHorizontalOverflow(page)

    // 4. E-Newspapers tab & inline delete confirmation cancel
    await nav.getByRole('button', { name: /E-Newspapers/i }).click()
    await expect(page.getByRole('heading', { name: 'E-Newspapers Edition Manager' })).toBeVisible()
    await page.getByRole('button', { name: 'Delete E-Newspaper' }).first().click()
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible()
    await page.getByRole('button', { name: 'Cancel' }).click()
    await noHorizontalOverflow(page)

    // 5. Quick Actions buttons at bottom switch tabs & bring heading back on screen
    await page.getByRole('button', { name: /Visit Help Center/i }).click()
    await expect(page.getByRole('heading', { name: 'Editorial Guidelines & Help Center' })).toBeVisible()
    await noHorizontalOverflow(page)

    await page.getByRole('button', { name: /View My Submissions Track your submitted news/i }).click()
    await expect(page.getByRole('heading', { name: 'My News Submissions' })).toBeVisible()

    // Verify notification & profile dropdown close on outside tap
    await page.getByRole('button', { name: 'Account menu' }).click()
    await expect(page.getByText('suhasvetal@gmail.com')).toBeVisible()
    await page.locator('main').click({ position: { x: 10, y: 10 } })
    await expect(page.getByText('suhasvetal@gmail.com')).toHaveCount(0)

    expect(page.pageErrors, page.pageErrors.join('\n')).toEqual([])
  })
})
