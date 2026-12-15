import { test, expect, noHorizontalOverflow } from './fixtures.mjs'

const VIEWS = ['home', 'news', 'city', 'businesses', 'classifieds', 'live-tv', 'enewspaper', 'about', 'terms', 'privacy', 'login']

test.describe('every public view renders without crashing', () => {
  for (const view of VIEWS) {
    test(`view: ${view}`, async ({ page }) => {
      await page.goto(`/?view=${view}`)
      await expect(page.locator('main')).toBeVisible()
      await page.waitForTimeout(1200)
      await expect(page.getByText('This section failed to load')).toHaveCount(0)
      expect(page.pageErrors, page.pageErrors.join('\n')).toEqual([])
      await noHorizontalOverflow(page)
    })
  }
})

test('article deep link renders formatted content (no raw markdown)', async ({ page }) => {
  await page.goto('/?article=a1')
  await expect(page.locator('main h1')).toContainText('Kalepadal police')
  const body = page.locator('.article-prose-content').first()
  await expect(body.locator('h2, h3').first()).toHaveText('Police under scrutiny')
  await expect(body.locator('strong').first()).toHaveText('who gives the orders')
  const text = await page.locator('main').innerText()
  expect(text).not.toMatch(/###|\*\*|text-align/)
  expect(page.pageErrors).toEqual([])
})

test('deleted / unknown article link falls back to home instead of a blank page', async ({ page }) => {
  await page.goto('/?article=does-not-exist')
  // Fallback = 404 from the API, then home renders; allow for slow engines under parallel load
  await expect.poll(async () => (await page.locator('main').innerText()).trim().length, { timeout: 10_000 }).toBeGreaterThan(50)
  expect(page.pageErrors).toEqual([])
})

test('BUG-001 regression: business with 3 photos opens and gallery navigates', async ({ page }) => {
  await page.goto('/?view=businesses')
  await page.getByText('QA Multi Photo Cafe').first().click()
  await expect(page.locator('main h1')).toHaveText('QA Multi Photo Cafe')
  await expect(page.getByText('1 / 3')).toBeVisible()
  const next = page.locator('main button:has(svg.lucide-chevron-right)').first()
  await next.click({ force: true })
  await expect(page.getByText('2 / 3')).toBeVisible()
  expect(page.pageErrors).toEqual([])
})

test('business directory: locality chip filters results', async ({ page }) => {
  await page.goto('/?view=businesses')
  await expect(page.getByText(/Showing\s*3\s*businesses/)).toBeVisible()
  await page.getByRole('button', { name: /Maharashtra/ }).first().click()
  await expect(page.getByText(/Showing\s*1\s*businesses/)).toBeVisible()
  await expect(page.getByText('QA Vineyard')).toBeVisible()
})

test('classifieds: search and category tabs filter', async ({ page }) => {
  await page.goto('/?view=classifieds')
  await expect(page.getByText(/Showing\s*2\s*ads/)).toBeVisible()
  await page.getByPlaceholder(/Search for products/).fill('sofa')
  await expect(page.getByText(/Showing\s*1\s*ads/)).toBeVisible()
  await page.getByPlaceholder(/Search for products/).fill('')
  await page.getByRole('button', { name: 'Vehicles' }).first().click()
  await expect(page.getByText('Honda Activa 2019')).toBeVisible()
  await expect(page.getByText('Old sofa for sale')).toHaveCount(0)
})

test('Post Your Ad: business tab offers More Images; classified validation blocks empty submit', async ({ page }) => {
  await page.goto('/')
  const dialog = page.getByRole('dialog')
  // The listener is attached after hydration (slower on WebKit/Firefox): re-send until it opens
  await expect.poll(async () => {
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('openPostAdModal', { detail: { tab: 'business' } })))
    return dialog.getByText('More Images').isVisible()
  }, { timeout: 20_000 }).toBe(true)
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('openPostAdModal', { detail: { tab: 'classified' } })))
  const alerts = []
  page.on('dialog', d => { alerts.push(d.message()); d.dismiss() })
  await dialog.getByRole('button', { name: 'Submit Ad' }).click()
  await page.waitForTimeout(500)
  // native "required" validation or our alert must stop the submit; no POST is sent
  const posted = await page.evaluate(() => performance.getEntriesByType('resource').some(e => e.name.includes('/api/classifieds/submit')))
  expect(posted).toBe(false)
})

test('Live TV autoplays muted, shows only admin streams, supports filtering/chat/switching', async ({ page, isMobile }) => {
  await page.goto('/?view=live-tv')
  const iframe = page.locator('main iframe').first()
  const src = await iframe.getAttribute('src')
  expect(src).toContain('autoplay=1')
  expect(src).toContain('mute=1')
  expect(src).toContain('dQw4w9WgXcQ')
  // Zero hardcoded fallback IDs allowed
  expect(src).not.toContain('2g811Eo7K8U')
  expect(src).not.toContain('GFjuqQmfVIU')
  await expect(page.getByRole('button', { name: /unmute/i })).toBeVisible()
  await expect(page.getByText('Dead Channel').first()).toBeVisible()
  // No external news-videos RSS section and unused categories are hidden
  await expect(page.getByText('Latest News Videos')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Kids & Cartoons/i })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Business & Markets/i })).toBeVisible()

  // Category chip filters both sidebar and shelves
  await page.getByRole('button', { name: /Business & Markets/i }).click()
  await expect(page.getByText('Dead Channel')).toHaveCount(0)
  await expect(page.getByText('QA Biz Desk').first()).toBeVisible()
  await page.getByRole('button', { name: /^All$/i }).first().click()

  // Post a message in Live Chat
  await page.getByPlaceholder('Chat as Viewer...').fill('QA hello live')
  await page.locator('form button[type="submit"]').click()
  await expect(page.getByText('QA hello live')).toBeVisible()

  // Switch to Channels tab, filter via search + reset, then switch to replay stream
  await page.getByRole('button', { name: /Channels \(3\)/i }).click()
  await page.getByPlaceholder(/Search live news|चॅनेल|चैनल/i).filter({ visible: true }).first().fill('no-such-channel-xyz')
  await expect(page.getByText('No matching streams found')).toBeVisible()
  await page.getByRole('button', { name: 'Reset filters' }).click()
  await page.getByText('QA Replay').first().click()
  await expect(page.locator('main h1')).toHaveText('QA Replay')
  await expect(page.locator('main iframe').first()).toHaveAttribute('src', /aqz-KE-bpKQ/)
  await expect(page.getByText('News Video').first()).toBeVisible()

  // Home page Live TV card uses Admin primary stream, not hardcoded GFjuqQmfVIU
  if (!isMobile) {
    await page.goto('/')
    await expect(page.locator('iframe[src*="GFjuqQmfVIU"]')).toHaveCount(0)
    await expect(page.getByText('QA Channel').first()).toBeVisible()
  }
})

test('Live TV offline / empty admin config shows offline notice with zero hardcoded YT videos', async ({ page, isMobile }) => {
  await page.route('**/api/live-tv', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ enabled: false, streams: [], primaryStreamId: null }),
    })
  })

  await page.goto('/?view=live-tv')
  await expect(page.getByText(/No Live Broadcast Currently Active/i)).toBeVisible()
  await expect(page.locator('main iframe')).toHaveCount(0)
  await noHorizontalOverflow(page)

  if (!isMobile) {
    await page.goto('/')
    await expect(page.getByText(/Live Broadcast Currently Offline/i)).toBeVisible()
    await expect(page.locator('iframe[src*="GFjuqQmfVIU"], iframe[src*="2g811Eo7K8U"]')).toHaveCount(0)
  }
})

test('language switch to Hindi changes navigation labels', async ({ page, isMobile }) => {
  test.skip(isMobile, 'language menu is in the desktop header')
  await page.goto('/')
  await page.evaluate(() => { localStorage.setItem('starNewsLanguage', 'hi') })
  await page.reload()
  await expect(page.locator('header').getByText('होम').first()).toBeVisible()
})

test('search modal opens with Ctrl/Cmd+K and closes with Escape', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keyboard shortcut is desktop-only')
  await page.goto('/')
  await page.keyboard.press('Control+k')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('BUG-024 regression: newest article is listed on the News page on every screen size', async ({ page }) => {
  await page.goto('/?view=news')
  await expect(page.locator('main').getByText('Kalepadal police: serious questions raised').filter({ visible: true }).first()).toBeVisible()
})

test('article media links hydrate into YT/FB players & images without red drop-cap', async ({ page }) => {
  await page.goto('/?article=a3')
  const prose = page.locator('.article-prose-content').first()
  await expect(prose.locator('iframe[src*="youtube-nocookie.com/embed/dQw4w9WgXcQ"]')).toBeVisible()
  await expect(prose.locator('iframe[src*="facebook.com/plugins/video.php"]')).toBeVisible()
  await expect(prose.locator('figure.article-img img')).toBeVisible()

  const firstLetterSize = await prose.evaluate((el) => {
    const p = el.querySelector('p')
    if (!p) return null
    return {
      pFontSize: parseFloat(getComputedStyle(p).fontSize),
      firstLetterFloat: getComputedStyle(p, '::first-letter').float,
      firstLetterColor: getComputedStyle(p, '::first-letter').color,
    }
  })
  expect(firstLetterSize).toBeTruthy()
  expect(firstLetterSize.firstLetterFloat).toBe('none')
  expect(firstLetterSize.firstLetterColor).not.toBe('rgb(229, 57, 53)')
})

test('About Us, Privacy Policy & Footer use StarNews branding without public phone numbers', async ({ page }) => {
  await page.goto('/?view=about')
  await expect(page.locator('main')).toContainText('The Voice of Punekars')
  await expect(page.locator('main')).toContainText('modern digital media platform')
  const aboutText = await page.locator('main').innerText()
  expect(aboutText).not.toMatch(/Pune Majha|70208|70280/i)

  await page.goto('/?view=privacy')
  await expect(page.locator('main')).toContainText('Privacy Policy Of StarNews')
  await expect(page.locator('main')).toContainText('Remember Me')
  await expect(page.locator('main')).toContainText('Google AdSense')
  const privacyText = await page.locator('main').innerText()
  expect(privacyText).not.toMatch(/Pune Majha|70208|70280|punemajha/i)

  const footerText = await page.locator('footer').innerText()
  expect(footerText).toContain('contact@starnews.in')
  expect(footerText).not.toMatch(/70208|70280/)
})

test('Google AdSense injects head tags & renders article/home units without loading on login', async ({ page }) => {
  await page.route('**/pagead2.googlesyndication.com/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.adsbygoogle = window.adsbygoogle || [];' }))
  await page.route('**/api/ads/adsense*', r => r.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      settings: {
        enabled: true,
        clientId: 'ca-pub-1234567890123456',
        autoAdsEnabled: true,
        verifyMetaEnabled: true,
        testMode: true,
        slots: {
          homeTop: { enabled: true, slotId: '1111111111', format: 'horizontal', fullWidthResponsive: true },
          articleInArticle: { enabled: true, slotId: '2222222222', format: 'fluid', layout: 'in-article', fullWidthResponsive: true },
          multiplexMatched: { enabled: true, slotId: '3333333333', format: 'autorelaxed', fullWidthResponsive: true },
        },
      },
    }),
  }))

  await page.goto('/?article=a3')
  await expect(page.locator('meta[name="google-adsense-account"]')).toHaveAttribute('content', 'ca-pub-1234567890123456')
  await expect(page.locator('script[src*="adsbygoogle.js?client=ca-pub-1234567890123456"]')).toHaveCount(1)
  await expect(page.locator('ins.adsbygoogle[data-ad-slot="2222222222"]')).toBeAttached()
  await expect(page.locator('ins.adsbygoogle[data-ad-slot="3333333333"]')).toBeAttached()
  await expect(page.locator('ins.adsbygoogle[data-adtest="on"]').first()).toBeAttached()

  await page.goto('/?view=login')
  await expect(page.locator('ins.adsbygoogle')).toHaveCount(0)
})
