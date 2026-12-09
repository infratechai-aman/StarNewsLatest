import { NextResponse } from 'next/server'
import { getDb } from '@/lib/firebaseAdmin'
import { getCurrentUser, isSuperAdmin } from '@/lib/auth'
import { sanitizeAdSenseSettings } from '@/lib/adsense'
import { getServerAdSenseSettings, invalidateAdSenseServerCache } from '@/lib/adsenseServer'

export const dynamic = 'force-dynamic'

const envClient = () =>
  process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID || process.env.ADSENSE_PUBLISHER_ID || ''

export async function GET() {
  const headers = { 'Cache-Control': 'no-store, no-cache, must-revalidate' }
  const settings = await getServerAdSenseSettings({ bypassCache: true, timeoutMs: 3000 })
  return NextResponse.json({ settings }, { headers })
}

export async function POST(request) {
  const db = getDb()
  if (!db) {
    return NextResponse.json({ error: 'Database connection failed' }, { status: 503 })
  }
  const user = await getCurrentUser(request)
  if (!isSuperAdmin(user)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
  }
  try {
    const body = await request.json()
    const payload = body?.settings && typeof body.settings === 'object' ? body.settings : body
    const settings = sanitizeAdSenseSettings(payload, envClient())
    await db
      .collection('site_settings')
      .doc('adsense')
      .set({ settings, updatedAt: new Date().toISOString() }, { merge: true })
    invalidateAdSenseServerCache()
    return NextResponse.json(
      { success: true, settings },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error) {
    console.error('AdSense POST error:', error.message)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
