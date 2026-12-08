import { extractYouTubeId } from './youtube.js'
import { normalizeFacebookVideoUrl } from './facebook.js'

const collectLocalizedStrings = (value) => {
  if (!value) return []
  if (typeof value === 'string') return [value]
  if (typeof value === 'object') {
    return Object.values(value).filter((v) => typeof v === 'string' && v.trim())
  }
  return []
}

/**
 * Extracts the first article body image URL (skipping YouTube embed thumbnails and tracking pixels).
 */
export function extractInlineImageFromContent(content) {
  for (const html of collectLocalizedStrings(content)) {
    const cleaned = html
      .replace(/<figure[^>]*class="[^"]*\byt-embed\b[^"]*"[^>]*>[\s\S]*?<\/figure>/gi, '')
      .replace(/<figure[^>]*class="[^"]*\bfb-embed\b[^"]*"[^>]*>[\s\S]*?<\/figure>/gi, '')
    const matches = [...cleaned.matchAll(/<img\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)]
    for (const m of matches) {
      const src = (m[1] || '').trim()
      if (!src || src.includes('transparent.gif')) continue
      if (/^https?:\/\/(?:i\.ytimg\.com|img\.youtube\.com)\//i.test(src)) continue
      return src
    }
  }
  return ''
}

/**
 * Extracts a canonical YouTube watch/short URL from RichTextEditor HTML embeds or text links.
 */
export function extractInlineYoutubeUrl(content) {
  for (const html of collectLocalizedStrings(content)) {
    const blockMatch = html.match(/title="youtube:([A-Za-z0-9_-]{11})"/i)
    if (blockMatch?.[1]) return `https://youtu.be/${blockMatch[1]}`

    const urlMatches = [...html.matchAll(/https?:\/\/(?:www\.|m\.)?(?:youtube\.com|youtu\.be)\/[^\s"'<>]+/gi)]
    for (const m of urlMatches) {
      const id = extractYouTubeId(m[0])
      if (id) return `https://youtu.be/${id}`
    }
  }
  return ''
}

/**
 * Extracts a Facebook Video/Reel URL from RichTextEditor HTML embeds.
 */
export function extractInlineFacebookUrl(content) {
  for (const html of collectLocalizedStrings(content)) {
    const blockMatch = html.match(/title="facebook:([^"]+)"/i)
    if (blockMatch?.[1]) {
      let decoded = blockMatch[1]
      try { decoded = decodeURIComponent(decoded) } catch {}
      const norm = normalizeFacebookVideoUrl(decoded)
      if (norm) return norm
    }
  }
  return ''
}

/**
 * Resolves the article's YouTube URL from explicit fields or inline editor content.
 */
export function resolveArticleYoutubeUrl(article) {
  if (!article || typeof article !== 'object') return ''
  for (const candidate of [article.youtubeUrl, article.videoUrl]) {
    if (typeof candidate === 'string' && candidate.trim() && !normalizeFacebookVideoUrl(candidate)) {
      const id = extractYouTubeId(candidate)
      if (id || /youtu\.?be/i.test(candidate)) return candidate.trim()
    }
  }
  return extractInlineYoutubeUrl(article.content)
}

/**
 * Resolves the article's Facebook Video URL from explicit fields or inline editor content.
 */
export function resolveArticleFacebookUrl(article) {
  if (!article || typeof article !== 'object') return ''
  for (const candidate of [article.facebookUrl, article.videoUrl, article.youtubeUrl]) {
    if (typeof candidate === 'string' && candidate.trim()) {
      const norm = normalizeFacebookVideoUrl(candidate)
      if (norm) return norm
    }
  }
  return extractInlineFacebookUrl(article.content)
}

/**
 * Resolves the best display image for an article across mainImage, thumbnails,
 * galleryImages, inline editor images, and YouTube video thumbnails.
 */
export function resolveArticleThumbnail(article) {
  if (!article || typeof article !== 'object') return ''
  const candidates = [
    article.mainImage,
    article.image,
    article.thumbnailUrl,
    ...(Array.isArray(article.thumbnails) ? article.thumbnails : []),
    ...(Array.isArray(article.galleryImages) ? article.galleryImages : []),
    ...(Array.isArray(article.images) ? article.images : []),
    extractInlineImageFromContent(article.content),
  ]
  for (const c of candidates) {
    if (typeof c === 'string' && c.trim() && !c.includes('transparent.gif')) {
      return c.trim()
    }
  }
  const ytUrl = resolveArticleYoutubeUrl(article)
  const ytId = ytUrl ? extractYouTubeId(ytUrl) : null
  return ytId ? `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg` : ''
}
