import { extractYouTubeId } from './youtube.js'
import { normalizeFacebookVideoUrl, getFacebookEmbedUrl, isFacebookReel } from './facebook.js'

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
      try { decoded = decodeURIComponent(decoded) } catch { }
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

const escapeHtmlAttr = (s) =>
  String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

const decodeSimpleEntities = (s) =>
  String(s || '')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&nbsp;/gi, ' ')

/**
 * Returns true when a URL points directly to an image asset or local /api/file upload.
 */
export function isDirectImageUrl(url) {
  if (typeof url !== 'string') return false
  const trimmed = url.replace(/[\u200B-\u200D\uFEFF]/g, '').trim()
  if (!trimmed || /\s/.test(trimmed)) return false
  if (/^\/api\/file\/[A-Za-z0-9_-]+$/i.test(trimmed)) return true
  if (!/^https?:\/\//i.test(trimmed)) return false
  try {
    const parsed = new URL(trimmed)
    const host = parsed.hostname.toLowerCase()
    if (/\.(?:jpe?g|png|gif|webp|avif|bmp)$/i.test(parsed.pathname)) return true
    if (/^\/api\/file\/[A-Za-z0-9_-]+$/i.test(parsed.pathname)) return true
    if (host === 'images.unsplash.com' && parsed.pathname.startsWith('/photo-')) return true
    if (host.endsWith('.googleusercontent.com') && parsed.pathname.length > 4) return true
    if (host === 'firebasestorage.googleapis.com' && parsed.searchParams.get('alt') === 'media') return true
    const fmt = (parsed.searchParams.get('fm') || parsed.searchParams.get('format') || '').toLowerCase()
    if (/^(?:jpe?g|png|gif|webp|avif)$/.test(fmt)) return true
    return false
  } catch {
    return false
  }
}

/**
 * Extracts a standalone YouTube URL or video ID only when given a URL string (not an arbitrary 11-letter word).
 */
export function extractStandaloneYoutubeId(text) {
  if (typeof text !== 'string') return null
  const clean = decodeSimpleEntities(text).replace(/[\u200B-\u200D\uFEFF]/g, '').trim()
  if (!clean || /\s/.test(clean)) return null
  if (!/^(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube(?:-nocookie)?\.com|youtu\.be)\//i.test(clean)) return null
  return extractYouTubeId(clean)
}

const buildYoutubePlayerHtml = (id) =>
  `<div class="yt-embed-player"><iframe src="https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1" title="YouTube video" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>`

const buildFacebookPlayerHtml = (url, forceReel = false) => {
  const normalized = normalizeFacebookVideoUrl(url)
  const embedSrc = normalized ? getFacebookEmbedUrl(normalized) : null
  if (!embedSrc) return ''
  const reel = Boolean(forceReel || isFacebookReel(normalized))
  return `<div class="fb-embed-player${reel ? ' fb-embed-reel' : ''}"><iframe src="${escapeHtmlAttr(embedSrc)}" title="Facebook video" loading="lazy" scrolling="no" allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share" allowfullscreen></iframe></div>`
}

/**
 * Hydrates sanitized article HTML so <figure class="yt-embed">/<figure class="fb-embed"> blocks,
 * standalone pasted/linked YouTube & Facebook URLs, and standalone image URLs render as players/images.
 */
export function hydrateInlineMediaLinks(html, options = {}) {
  if (!html) return ''
  const { interactiveVideo = true, proxyImage = (u) => u } = options

  let out = String(html)

  // Upgrade standalone <p> or <div> blocks that contain only a URL or single <a href="...">
  out = out.replace(/<(p|div)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi, (full, _tag, inner) => {
    const cleanInner = inner.replace(/^(?:\s|<br\s*\/?>|&nbsp;)+|(?:\s|<br\s*\/?>|&nbsp;)+$/gi, '').trim()
    if (!cleanInner) return full

    let candidateUrl = ''
    const anchorMatch = cleanInner.match(/^<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>$/i)
    if (anchorMatch) {
      const href = decodeSimpleEntities(anchorMatch[1]).replace(/[\u200B-\u200D\uFEFF]/g, '').trim()
      const linkText = decodeSimpleEntities(anchorMatch[2].replace(/<[^>]+>/g, '')).replace(/[\u200B-\u200D\uFEFF]/g, '').trim()
      // Only auto-embed an anchor when its visible text is empty or matches a URL (not prose anchor text)
      if (href && (!linkText || /^https?:\/\//i.test(linkText) || /^\/api\/file\//i.test(linkText) || extractStandaloneYoutubeId(href) === extractStandaloneYoutubeId(linkText))) {
        candidateUrl = href
      }
    } else if (!/<[^>]+>/.test(cleanInner)) {
      candidateUrl = decodeSimpleEntities(cleanInner).replace(/[\u200B-\u200D\uFEFF]/g, '').trim()
    }

    if (!candidateUrl || /\s/.test(candidateUrl)) return full

    const ytId = extractStandaloneYoutubeId(candidateUrl)
    if (ytId) {
      return interactiveVideo
        ? buildYoutubePlayerHtml(ytId)
        : `<figure class="yt-embed" title="youtube:${ytId}"><img src="https://i.ytimg.com/vi/${ytId}/hqdefault.jpg" alt="YouTube video"></figure>`
    }

    const fbNorm = normalizeFacebookVideoUrl(candidateUrl)
    if (fbNorm) {
      if (interactiveVideo) return buildFacebookPlayerHtml(fbNorm)
      return `<figure class="fb-embed${isFacebookReel(fbNorm) ? ' fb-embed-reel' : ''}" title="facebook:${encodeURIComponent(fbNorm)}"><span class="fb-embed-badge">▶ Facebook Video</span><span class="fb-embed-url">${escapeHtmlAttr(fbNorm)}</span></figure>`
    }

    if (isDirectImageUrl(candidateUrl)) {
      const proxied = typeof proxyImage === 'function' ? proxyImage(candidateUrl) : candidateUrl
      return `<figure class="article-img"><img src="${escapeHtmlAttr(proxied)}" alt=""></figure>`
    }

    return full
  })

  if (interactiveVideo) {
    out = out
      .replace(
        /<figure[^>]*class="[^"]*\byt-embed\b[^"]*"[^>]*title="youtube:([A-Za-z0-9_-]{11})"[^>]*>[\s\S]*?<\/figure>/g,
        (_, id) => buildYoutubePlayerHtml(id)
      )
      .replace(
        /<figure[^>]*class="([^"]*\bfb-embed\b[^"]*)"[^>]*title="facebook:([^"]+)"[^>]*>[\s\S]*?<\/figure>/g,
        (_, cls, encodedUrl) => {
          let rawUrl = encodedUrl
          try { rawUrl = decodeURIComponent(encodedUrl) } catch { }
          return buildFacebookPlayerHtml(rawUrl, /\bfb-embed-reel\b/.test(cls))
        }
      )
  }

  // Proxy external non-CDN <img> URLs inside article prose so hotlink-protected pictures still load
  if (typeof proxyImage === 'function') {
    out = out.replace(/(<img\b[^>]*\bsrc\s*=\s*["'])([^"']+)(["'][^>]*>)/gi, (_, pre, src, post) => {
      const cleanSrc = decodeSimpleEntities(src).trim()
      if (!cleanSrc || cleanSrc.startsWith('data:') || cleanSrc.startsWith('blob:') || cleanSrc.startsWith('/')) {
        return `${pre}${src}${post}`
      }
      return `${pre}${escapeHtmlAttr(proxyImage(cleanSrc))}${post}`
    })
  }

  // Deduplicate adjacent identical video embeds
  return out
    .replace(/(<div class="yt-embed-player"><iframe src="https:\/\/www\.youtube-nocookie\.com\/embed\/([A-Za-z0-9_-]{11})[^"]*"[^>]*><\/iframe><\/div>)((?:\s|<p>(?:\s|<br\s*\/?>|&nbsp;)*<\/p>|<figure[^>]*>\s*<\/figure>)*)<div class="yt-embed-player"><iframe src="https:\/\/www\.youtube-nocookie\.com\/embed\/\2[^"]*"[^>]*><\/iframe><\/div>/g, '$1$3')
    .replace(/(<div class="fb-embed-player[^"]*"><iframe src="([^"]+)"[^>]*><\/iframe><\/div>)((?:\s|<p>(?:\s|<br\s*\/?>|&nbsp;)*<\/p>|<figure[^>]*>\s*<\/figure>)*)<div class="fb-embed-player[^"]*"><iframe src="\2"[^>]*><\/iframe><\/div>/g, '$1$3')
}

/**
 * Resolves unique in-body gallery images for an article detail page.
 * When a video takes the top hero slot (`hasTopVideo`), `mainImage` (or a single
 * card-thumbnail fallback if `mainImage` is empty) is included once without duplicating
 * a distinct card `thumbnailUrl` alongside `mainImage`.
 */
export function resolveArticleBodyGallery(article, hasTopVideo = false) {
  if (!article || typeof article !== 'object') return []

  const rawGallery = Array.isArray(article.galleryImages) ? article.galleryImages : []
  const rawThumbs = Array.isArray(article.thumbnails) ? article.thumbnails : []
  const rawImages = Array.isArray(article.images) ? article.images : []
  const mainImg = typeof article.mainImage === 'string' ? article.mainImage : ''
  const thumbImg = typeof article.thumbnailUrl === 'string' ? article.thumbnailUrl : ''
  const heroImage =
    mainImg ||
    thumbImg ||
    rawThumbs[0] ||
    rawImages.find((u) => typeof u === 'string' && u && !u.includes('transparent.gif')) ||
    ''

  // Treat a single-item `thumbnails[]` equal to `thumbnailUrl` as the feed-card cover only,
  // not as an extra body image when `mainImage` is already displayed.
  const extraThumbs =
    rawThumbs.length > 1
      ? (mainImg ? rawThumbs.filter((t) => t !== thumbImg) : rawThumbs)
      : (rawThumbs.length === 1 && rawThumbs[0] !== thumbImg ? rawThumbs : [])

  const videoBodyPrimary = hasTopVideo ? (mainImg || thumbImg || rawThumbs[0] || '') : ''

  const candidateImgs = [
    ...(videoBodyPrimary ? [videoBodyPrimary] : []),
    ...rawGallery,
    ...extraThumbs,
    ...rawImages,
  ]

  return candidateImgs.filter(
    (img, i, arr) =>
      img &&
      typeof img === 'string' &&
      !img.includes('transparent.gif') &&
      (hasTopVideo || img !== heroImage) &&
      arr.indexOf(img) === i
  )
}
