import { withDeadline } from '@/lib/deadline'
import { NextResponse } from 'next/server'
import { getDb } from '@/lib/firebaseAdmin'
import { getCurrentUser, isSuperAdmin } from '@/lib/auth'
import { getCache, setCache, purgeCache } from '@/lib/cache'

// Server-stored ad settings for the article-page ads (banner + sticky) and the
// home "business" ad. They used to live only in the admin's browser storage, so
// visitors on other devices never saw them. (premium + sidebar have own routes.)
const SLOTS = { article: 'article_ad', business: 'business_ad' }

const clean = (v) => (typeof v === 'string' ? v.slice(0, 2000) : '')
const pick = (o = {}) => ({
  enabled: o.enabled !== false,
  imageUrl: clean(o.imageUrl),
  linkUrl: clean(o.linkUrl),
  title: clean(o.title),
  ...(o.subtitle !== undefined ? { subtitle: clean(o.subtitle) } : {}),
  ...(o.buttonText !== undefined ? { buttonText: clean(o.buttonText) } : {}),
})

export async function GET(request, { params }) {
  const docId = SLOTS[params.slot]
  if (!docId) return NextResponse.json({ error: 'Unknown ad slot' }, { status: 404 })
  const key = `site_settings_${docId}`
  const cached = getCache(key)
  const headers = { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' }
  if (cached) return NextResponse.json(cached, { headers })
  const db = getDb()
  if (!db) return NextResponse.json({ settings: null }, { headers })
  try {
    const doc = await withDeadline(db.collection('site_settings').doc(docId).get())
    const data = { settings: doc.exists ? (doc.data().settings || null) : null }
    setCache(key, data, 60 * 1000)
    return NextResponse.json(data, { headers })
  } catch (e) {
    console.error('Ads slot GET error:', e.message)
    return NextResponse.json({ settings: null }, { headers })
  }
}

export async function POST(request, { params }) {
  const docId = SLOTS[params.slot]
  if (!docId) return NextResponse.json({ error: 'Unknown ad slot' }, { status: 404 })
  const db = getDb()
  if (!db) return NextResponse.json({ error: 'Database connection failed' }, { status: 503 })
  const user = await getCurrentUser(request)
  if (!isSuperAdmin(user)) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  try {
    const body = await request.json()
    const settings = params.slot === 'article'
      ? { banner: pick(body.banner), sticky: pick(body.sticky) }
      : pick(body)
    await db.collection('site_settings').doc(docId).set({ settings, updatedAt: new Date().toISOString() }, { merge: true })
    purgeCache(`site_settings_${docId}`)
    return NextResponse.json({ success: true, settings })
  } catch (e) {
    console.error('Ads slot POST error:', e.message)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
