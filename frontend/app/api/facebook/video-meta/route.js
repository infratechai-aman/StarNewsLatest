import { NextResponse } from 'next/server'
import { normalizeFacebookVideoUrl, fetchFacebookVideoMeta } from '@/lib/facebook'
import { getCache, setCache } from '@/lib/cache'

const CACHE_TTL_MS = 60 * 60 * 1000 // 1 hour
const CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800',
}

export async function GET(request) {
  const { searchParams } = new URL(request.url)
  const rawUrl = searchParams.get('url') || ''
  const normalized = normalizeFacebookVideoUrl(rawUrl)

  if (!normalized) {
    return NextResponse.json({ error: 'Invalid Facebook video URL' }, { status: 400 })
  }

  const cacheKey = `fb_video_meta_${normalized}`
  const cached = getCache(cacheKey)
  if (cached) {
    return NextResponse.json(cached, { headers: CACHE_HEADERS })
  }

  const meta = await fetchFacebookVideoMeta(normalized)
  const payload = meta
    ? { ok: true, ...meta }
    : {
        ok: true,
        resolvedUrl: normalized,
        width: null,
        height: null,
        aspectRatio: 1.7778,
        isPortrait: false,
      }

  // Only cache resolved metadata (don't pin transient failures for an hour)
  if (meta) {
    setCache(cacheKey, payload, CACHE_TTL_MS)
  }

  return NextResponse.json(payload, { headers: CACHE_HEADERS })
}
