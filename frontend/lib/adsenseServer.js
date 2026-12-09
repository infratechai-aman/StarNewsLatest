import { withDeadline } from '@/lib/deadline'
import { sanitizeAdSenseSettings } from '@/lib/adsense'

let serverAdSenseCache = { data: null, ts: 0 }
const CACHE_TTL_MS = 60 * 1000

const getEnvClientId = () =>
  process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID || process.env.ADSENSE_PUBLISHER_ID || ''

/**
 * Clears in-memory server AdSense configuration cache immediately after admin updates.
 */
export function invalidateAdSenseServerCache() {
  serverAdSenseCache = { data: null, ts: 0 }
}

/**
 * Loads Google AdSense settings on the server from Firestore (`site_settings/adsense`)
 * with an env fallback and a tight deadline so SSR and `/ads.txt` never block.
 */
export async function getServerAdSenseSettings(options = {}) {
  const { bypassCache = false, timeoutMs = 1500 } = options
  const envClient = getEnvClientId()

  if (!bypassCache && serverAdSenseCache.data && Date.now() - serverAdSenseCache.ts < CACHE_TTL_MS) {
    return serverAdSenseCache.data
  }

  try {
    const { getDb } = await import('@/lib/firebaseAdmin')
    const db = getDb()
    if (!db) {
      return sanitizeAdSenseSettings(null, envClient)
    }
    const doc = await withDeadline(db.collection('site_settings').doc('adsense').get(), timeoutMs)
    const raw = doc.exists ? doc.data()?.settings || doc.data() : null
    const settings = sanitizeAdSenseSettings(raw, envClient)
    serverAdSenseCache = { data: settings, ts: Date.now() }
    return settings
  } catch {
    return sanitizeAdSenseSettings(null, envClient)
  }
}
