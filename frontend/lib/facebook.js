const ALLOWED_FACEBOOK_HOSTS = new Set([
  'facebook.com',
  'www.facebook.com',
  'm.facebook.com',
  'web.facebook.com',
  'fb.watch',
])

/**
 * Validates & normalizes a Facebook Video, Reel, Watch, or fb.watch share URL.
 * Ensures https://, trims whitespace, strips tracking parameters (fbclid),
 * and returns the clean URL string or null if invalid.
 */
export function normalizeFacebookVideoUrl(url) {
  if (typeof url !== 'string') return null
  let raw = url.trim()
  if (!raw || /\s/.test(raw)) return null

  if (/^http:\/\//i.test(raw)) {
    raw = 'https://' + raw.slice(7)
  } else if (/^https:\/\//i.test(raw)) {
    raw = 'https://' + raw.slice(8)
  } else if (raw.startsWith('//')) {
    raw = 'https:' + raw
  } else if (/^(?:(?:www\.|m\.|web\.)?facebook\.com|fb\.watch)\//i.test(raw)) {
    raw = 'https://' + raw
  } else {
    return null
  }

  let parsed
  try {
    parsed = new URL(raw)
  } catch {
    return null
  }

  if (parsed.protocol !== 'https:') return null

  const host = parsed.hostname.toLowerCase()
  if (!ALLOWED_FACEBOOK_HOSTS.has(host)) return null

  const pathname = parsed.pathname
  const pathLower = pathname.toLowerCase()

  if (host === 'fb.watch') {
    if (!/^\/[^/]+/.test(pathname)) return null
  } else {
    const isVideosPath = /\/videos\/[^/]+/.test(pathLower)
    const isWatchPath =
      (pathLower === '/watch' || pathLower.startsWith('/watch/')) &&
      (Boolean(parsed.searchParams.get('v')) || /^\/watch\/(?!live\/?$)[^/]+/.test(pathLower))
    const isReelPath = /\/reel\/[^/]+/.test(pathLower)
    const isShareVideoOrReelPath = /\/share\/[vr]\/[^/]+/.test(pathLower)

    if (!isVideosPath && !isWatchPath && !isReelPath && !isShareVideoOrReelPath) {
      return null
    }
  }

  parsed.searchParams.delete('fbclid')
  parsed.hash = ''

  return parsed.toString()
}

/**
 * Returns true if the URL is a valid Facebook Reel (/reel/ or /share/r/).
 */
export function isFacebookReel(url) {
  const normalized = normalizeFacebookVideoUrl(url)
  if (!normalized) return false
  const pathLower = new URL(normalized).pathname.toLowerCase()
  return pathLower.includes('/reel/') || pathLower.includes('/share/r/')
}

/**
 * Returns the Facebook video plugin embed URL for a valid Facebook video/reel URL, or null.
 */
export function getFacebookEmbedUrl(url) {
  const normalized = normalizeFacebookVideoUrl(url)
  if (!normalized) return null
  return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(normalized)}&show_text=false&width=560`
}

function extractCanonicalFacebookUrl(finalUrl) {
  if (!finalUrl) return null
  try {
    const parsed = new URL(finalUrl)
    if (parsed.pathname.toLowerCase().startsWith('/login') && parsed.searchParams.get('next')) {
      const nextNormalized = normalizeFacebookVideoUrl(parsed.searchParams.get('next'))
      if (nextNormalized) return nextNormalized
    }
  } catch {
    return null
  }
  return normalizeFacebookVideoUrl(finalUrl)
}

function isCanonicalVideoUrl(url) {
  if (!url) return false
  try {
    const parsed = new URL(url)
    const host = parsed.hostname.toLowerCase()
    const pathLower = parsed.pathname.toLowerCase()
    return host !== 'fb.watch' && !pathLower.includes('/share/')
  } catch {
    return false
  }
}

/**
 * Server-safe helper that resolves fb.watch/ and facebook.com/share/ redirect URLs
 * to canonical facebook.com/.../videos/... or .../reel/... URLs with a 4s timeout.
 * Safely falls back to the normalized original URL on any failure.
 */
export async function resolveFacebookShareUrl(url) {
  const normalized = normalizeFacebookVideoUrl(url)
  if (!normalized) return null

  const parsed = new URL(normalized)
  const host = parsed.hostname.toLowerCase()
  const pathLower = parsed.pathname.toLowerCase()
  const isShortOrShare = host === 'fb.watch' || pathLower.includes('/share/')
  if (!isShortOrShare) return normalized

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4000)

  try {
    let headResolved = null
    try {
      const headRes = await fetch(normalized, {
        method: 'HEAD',
        redirect: 'follow',
        signal: controller.signal,
      })
      headResolved = extractCanonicalFacebookUrl(headRes.url)
      if (isCanonicalVideoUrl(headResolved)) return headResolved
    } catch {
      if (controller.signal.aborted) return normalized
    }

    try {
      const getRes = await fetch(normalized, {
        method: 'GET',
        redirect: 'follow',
        signal: controller.signal,
      })
      try {
        await getRes.body?.cancel?.()
      } catch {
        // Ignore stream cancel errors
      }
      const getResolved = extractCanonicalFacebookUrl(getRes.url)
      if (isCanonicalVideoUrl(getResolved)) return getResolved
      return getResolved || headResolved || normalized
    } catch {
      return headResolved || normalized
    }
  } finally {
    clearTimeout(timer)
  }
}
