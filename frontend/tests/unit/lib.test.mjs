import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extractYouTubeId, youtubeIdFromThumbnail } from '../../lib/youtube.js'
import {
  normalizeFacebookVideoUrl,
  isFacebookReel,
  getFacebookEmbedUrl,
  resolveFacebookShareUrl,
  parseFacebookVideoMeta,
} from '../../lib/facebook.js'
import { getCache, setCache, purgeCache, invalidateCache } from '../../lib/cache.js'
import { rateLimit } from '../../lib/rateLimit.js'
import { getProxiedImageUrl } from '../../lib/imageProxy.js'
import { ROLES } from '../../lib/roles.js'
import {
  chunkText,
  isLocalizedComplete,
  normalizeLocalized,
  translateToTarget,
  translateText,
  translateTextWithMeta,
  getAuthoredText,
  getMaxLocalizedLength,
  localizeArticleFields,
} from '../../lib/translation.js'
import { findLetterboxCropBounds } from '../../lib/bannerTrim.js'
import {
  extractInlineImageFromContent,
  extractInlineYoutubeUrl,
  resolveArticleYoutubeUrl,
  resolveArticleFacebookUrl,
  resolveArticleThumbnail,
  isDirectImageUrl,
  extractStandaloneYoutubeId,
  hydrateInlineMediaLinks,
  resolveArticleBodyGallery,
} from '../../lib/articleMedia.js'
import {
  normalizeAdSenseClientId,
  extractAdSensePublisherNumber,
  normalizeAdSenseSlotId,
  sanitizeAdSenseSettings,
  buildAdsTxtContent,
  isAdSenseActive,
  isAdSenseSlotActive,
  isAdSenseDisallowedPath,
} from '../../lib/adsense.js'
import {
  PROFILE_IMAGE_MAX_UPLOAD_MB,
  PROFILE_IMAGE_MAX_UPLOAD_BYTES,
  PROFILE_IMAGE_MAX_OUTPUT_KB,
  validateProfileImageFile,
  isAllowedProfileImageUrl,
  computeProfileCropRect,
} from '../../lib/imageCompress.js'
import {
  encryptSecretWithKey,
  decryptSecretWithKey,
  sanitizeUserForClient,
  saveReporterCredential,
  resolveReporterPassword,
} from '../../lib/reporterCredentials.js'
import {
  normalizeAuthorName,
  isDeskOrAdminAuthorName,
  pickAuthorImageFromDirectory,
} from '../../lib/authorProfile.js'
import {
  validateAdminLiveTvPayload,
  buildPublicLiveTvConfig,
} from '../../lib/liveTv.js'

// ---------- YouTube ----------
test('extractYouTubeId handles all common URL shapes', () => {
  const id = 'dQw4w9WgXcQ'
  for (const u of [
    id,
    `https://www.youtube.com/watch?v=${id}`,
    `https://youtu.be/${id}`,
    `https://www.youtube.com/embed/${id}`,
    `https://www.youtube.com/live/${id}?si=abc`,
    `https://youtube.com/shorts/${id}?si=x`,
    `https://www.youtube.com/watch?feature=share&v=${id}`,
  ]) assert.equal(extractYouTubeId(u), id, u)
})

test('extractYouTubeId rejects junk', () => {
  for (const u of [null, '', 'https://vimeo.com/123', 'https://youtube.com/@channel', 'not a url']) {
    assert.equal(extractYouTubeId(u), null, String(u))
  }
})

test('youtubeIdFromThumbnail reads both thumbnail hosts', () => {
  assert.equal(youtubeIdFromThumbnail('https://img.youtube.com/vi/GFjuqQmfVIU/hqdefault.jpg'), 'GFjuqQmfVIU')
  assert.equal(youtubeIdFromThumbnail('https://i.ytimg.com/vi/GFjuqQmfVIU/mqdefault.jpg'), 'GFjuqQmfVIU')
  assert.equal(youtubeIdFromThumbnail('https://cdn.example.com/x.jpg'), null)
})

// ---------- server cache ----------
test('cache returns value within TTL and expires after it', async () => {
  setCache('t_key', { a: 1 }, 30)
  assert.deepEqual(getCache('t_key'), { a: 1 })
  await new Promise(r => setTimeout(r, 50))
  assert.equal(getCache('t_key') ?? null, null)
})

test('purgeCache removes keys by substring; invalidateCache by exact key', () => {
  setCache('news_all_1', 1, 10_000); setCache('news_all_2', 2, 10_000); setCache('other', 3, 10_000)
  purgeCache('news_')
  assert.equal(getCache('news_all_1') ?? null, null)
  assert.equal(getCache('news_all_2') ?? null, null)
  assert.equal(getCache('other'), 3)
  invalidateCache('other')
  assert.equal(getCache('other') ?? null, null)
})

// ---------- rate limiter ----------
test('rateLimit allows max requests per window then blocks, per key', () => {
  const rl = rateLimit({ windowMs: 60_000, max: 3 })
  assert.equal(rl.check('ip1').success, true)
  assert.equal(rl.check('ip1').success, true)
  assert.equal(rl.check('ip1').success, true)
  assert.deepEqual(rl.check('ip1'), { success: false, remaining: 0 })
  assert.equal(rl.check('ip2').success, true, 'other keys are independent')
})

test('rateLimit window resets', async () => {
  const rl = rateLimit({ windowMs: 30, max: 1 })
  assert.equal(rl.check('k').success, true)
  assert.equal(rl.check('k').success, false)
  await new Promise(r => setTimeout(r, 45))
  assert.equal(rl.check('k').success, true)
})

// ---------- image proxy URL builder ----------
test('getProxiedImageUrl leaves local/data URLs alone', () => {
  for (const u of ['/api/file/abc', '/placeholder-news.svg', 'data:image/png;base64,xx', 'blob:http://x/y', '']) {
    assert.equal(getProxiedImageUrl(u), u)
  }
})

test('getProxiedImageUrl never double-proxies', () => {
  const once = getProxiedImageUrl('https://example.org/a.jpg')
  assert.equal(getProxiedImageUrl(once), once)
})

// ---------- roles ----------
test('role names are stable (server checks compare these strings)', () => {
  assert.equal(ROLES.SUPER_ADMIN, 'super_admin')
  assert.equal(ROLES.REPORTER, 'reporter')
})

// ---------- translation chunking & normalization ----------
test('chunkText keeps Devanagari Hindi/Marathi chunks under safe URI size', () => {
  const marathi = 'पुण्यातील कोंढवा परिसरात अनधिकृत बांधकामांवर महापालिकेची मोठी कारवाई करण्यात आली आहे.\n\n'.repeat(40)
  const chunks = chunkText(marathi, 900)
  assert.ok(chunks.length > 5)
  for (const c of chunks) {
    assert.ok(encodeURIComponent(c).length <= 900, `encoded length too large: ${encodeURIComponent(c).length}`)
  }
})

test('isLocalizedComplete rejects identical fallback objects and accepts translated ones', () => {
  assert.equal(isLocalizedComplete('plain text'), false)
  assert.equal(isLocalizedComplete({ en: 'Same text for every field', hi: 'Same text for every field', mr: 'Same text for every field' }), false)
  assert.equal(isLocalizedComplete({ en: 'Hello news headline', hi: 'नमस्ते समाचार शीर्षक', mr: 'नमस्कार बातम्यांचे शीर्षक' }), true)
  assert.deepEqual(normalizeLocalized('खबर'), { en: '', hi: 'खबर', mr: '' })
})

// ---------- Facebook ----------
test('normalizeFacebookVideoUrl accepts & normalizes supported Facebook video URLs', () => {
  assert.equal(
    normalizeFacebookVideoUrl('  http://www.facebook.com/StarNews/videos/1234567890/?fbclid=IwAR123  '),
    'https://www.facebook.com/StarNews/videos/1234567890/'
  )
  assert.equal(
    normalizeFacebookVideoUrl('facebook.com/watch/?v=987654321'),
    'https://facebook.com/watch/?v=987654321'
  )
  assert.equal(
    normalizeFacebookVideoUrl('https://m.facebook.com/reel/555666777/'),
    'https://m.facebook.com/reel/555666777/'
  )
  assert.equal(
    normalizeFacebookVideoUrl('https://web.facebook.com/share/v/1AbCdEfG/'),
    'https://web.facebook.com/share/v/1AbCdEfG/'
  )
  assert.equal(
    normalizeFacebookVideoUrl('https://www.facebook.com/share/r/1XyZ987/'),
    'https://www.facebook.com/share/r/1XyZ987/'
  )
  assert.equal(
    normalizeFacebookVideoUrl('http://fb.watch/abc123XYZ/'),
    'https://fb.watch/abc123XYZ/'
  )
})

test('normalizeFacebookVideoUrl rejects non-Facebook and non-video URLs', () => {
  for (const u of [
    null,
    undefined,
    '',
    '   ',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://vimeo.com/123456',
    'https://facebook.com.evil.com/videos/123',
    'https://notfacebook.com/reel/123',
    'https://www.facebook.com/StarNews',
    'https://www.facebook.com/StarNews/posts/123456',
    'https://www.facebook.com/watch/',
    'https://fb.watch/',
    'javascript:alert(1)',
  ]) {
    assert.equal(normalizeFacebookVideoUrl(u), null, String(u))
  }
})

test('isFacebookReel identifies reels and share/r URLs only', () => {
  assert.equal(isFacebookReel('https://www.facebook.com/reel/123456789'), true)
  assert.equal(isFacebookReel('https://m.facebook.com/share/r/1AbCdEf/'), true)
  assert.equal(isFacebookReel('https://www.facebook.com/StarNews/videos/123456789/'), false)
  assert.equal(isFacebookReel('https://www.facebook.com/watch/?v=123456789'), false)
  assert.equal(isFacebookReel('https://www.facebook.com/share/v/1AbCdEf/'), false)
  assert.equal(isFacebookReel('https://fb.watch/abc123/'), false)
  assert.equal(isFacebookReel('https://youtube.com/reel/123'), false)
})

test('getFacebookEmbedUrl builds plugin embed URL or returns null for invalid URLs', () => {
  const src = 'https://www.facebook.com/StarNews/videos/123456789/'
  assert.equal(
    getFacebookEmbedUrl('  http://www.facebook.com/StarNews/videos/123456789/  '),
    `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(src)}&show_text=false&width=560`
  )
  assert.equal(getFacebookEmbedUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), null)
  assert.equal(getFacebookEmbedUrl(''), null)
})

test('resolveFacebookShareUrl returns normalized non-share URL immediately and falls back on fetch failure', async () => {
  const direct = 'https://www.facebook.com/reel/11223344/'
  assert.equal(await resolveFacebookShareUrl(direct), direct)
  assert.equal(await resolveFacebookShareUrl('https://vimeo.com/123'), null)

  const originalFetch = globalThis.fetch
  try {
    globalThis.fetch = async () => ({
      ok: true,
      url: 'https://www.facebook.com/StarNews/videos/999888777/?fbclid=abc',
      body: { cancel: async () => {} },
    })
    assert.equal(
      await resolveFacebookShareUrl('http://fb.watch/short123/'),
      'https://www.facebook.com/StarNews/videos/999888777/'
    )

    globalThis.fetch = async () => {
      throw new Error('network down')
    }
    assert.equal(
      await resolveFacebookShareUrl('http://fb.watch/short123/'),
      'https://fb.watch/short123/'
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('parseFacebookVideoMeta detects landscape reels and portrait reels accurately', () => {
  const landscapeHtml = '<div style="padding-bottom:55.71%;"><video height="312" width="560" data-video-width="560" data-video-height="312"></video></div>'
  assert.deepEqual(parseFacebookVideoMeta(landscapeHtml), {
    width: 560,
    height: 312,
    aspectRatio: 1.7949,
    isPortrait: false,
  })

  const portraitHtml = '<div style="padding-bottom:177.78%;"><video height="560" width="315" data-video-width="315" data-video-height="560"></video></div>'
  assert.deepEqual(parseFacebookVideoMeta(portraitHtml), {
    width: 315,
    height: 560,
    aspectRatio: 0.5625,
    isPortrait: true,
  })

  const paddingOnlyPortrait = '<div style="padding-bottom:177.78%;"></div>'
  assert.deepEqual(parseFacebookVideoMeta(paddingOnlyPortrait), {
    width: null,
    height: null,
    aspectRatio: 0.5625,
    isPortrait: true,
  })

  assert.equal(parseFacebookVideoMeta(''), null)
  assert.equal(parseFacebookVideoMeta('<div>no video dimensions</div>'), null)
})

test('translateToTarget preserves img, YouTube, Facebook embeds, and div/anchor HTML', async () => {
  const originalFetch = globalThis.fetch
  try {
    globalThis.fetch = async (url) => {
      const q = new URL(url).searchParams.get('q') || ''
      return {
        ok: true,
        json: async () => [[[`[TR:${q}]`]], null, 'hi'],
      }
    }

    const html =
      '<div>पुणे अपडेट</div>' +
      '<div><img src="/api/file/photo1" alt="photo">देखें <a href="https://starnewsindia.in">लिंक</a></div>' +
      '<figure class="yt-embed" title="youtube:dQw4w9WgXcQ" contenteditable="false"><img src="https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg" alt="YouTube video"></figure>' +
      '<figure class="fb-embed" title="facebook:https%3A%2F%2Fwww.facebook.com%2Freel%2F123456%2F" contenteditable="false"><img src="/api/file/fbthumb" alt="Facebook video"></figure>' +
      '<p><img src="/api/file/photo2" alt="solo"></p>'

    const res = await translateToTarget(html, 'en', 'hi')
    assert.ok(res.translated.includes('<img src="/api/file/photo1" alt="photo">'))
    assert.ok(res.translated.includes('<a href="https://starnewsindia.in">[TR:लिंक]</a>'))
    assert.ok(res.translated.includes('<figure class="yt-embed" title="youtube:dQw4w9WgXcQ" contenteditable="false">'))
    assert.ok(res.translated.includes('<figure class="fb-embed" title="facebook:https%3A%2F%2Fwww.facebook.com%2Freel%2F123456%2F" contenteditable="false">'))
    assert.ok(res.translated.includes('<p><img src="/api/file/photo2" alt="solo"></p>'))
    assert.ok(res.translated.includes('<div>[TR:पुणे अपडेट]</div>'))

    const onlyMedia = '<figure class="yt-embed" title="youtube:dQw4w9WgXcQ" contenteditable="false"><img src="https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg" alt="YouTube video"></figure>'
    const mediaRes = await translateToTarget(onlyMedia, 'en', 'hi')
    assert.equal(mediaRes.translated, onlyMedia)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('translateTextWithMeta respects explicit sourceLanguage and prevents Devanagari from detecting as en', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  try {
    globalThis.fetch = async (url) => {
      const u = new URL(url)
      const sl = u.searchParams.get('sl')
      const tl = u.searchParams.get('tl')
      const q = u.searchParams.get('q') || ''
      calls.push({ sl, tl, q })
      return {
        ok: true,
        json: async () => [[[`${tl}:${q}`]], null, sl === 'auto' ? 'en' : sl],
      }
    }

    // Explicit Marathi stays Marathi without auto overwrite
    const marathiInput = 'पुण्यात मुसळधार पाऊस'
    const mrMeta = await translateTextWithMeta(marathiInput, 'mr')
    assert.equal(mrMeta.sourceLanguage, 'mr')
    assert.equal(mrMeta.translations.mr, marathiInput)
    assert.equal(mrMeta.translations.en, `en:${marathiInput}`)
    assert.equal(mrMeta.translations.hi, `hi:${marathiInput}`)
    assert.ok(calls.every((c) => c.sl === 'mr'), 'explicit mr should pass sl=mr to targets')

    calls.length = 0
    // Devanagari text whose first word is English must not misclassify as English
    const mixedHindi = 'RBI MPC Meeting: दिसंबर में बड़ा फैसला'
    const autoMeta = await translateTextWithMeta(mixedHindi, 'auto')
    assert.equal(autoMeta.sourceLanguage, 'hi')
    assert.equal(autoMeta.translations.hi, mixedHindi)
    assert.equal(autoMeta.translations.en, `en:${mixedHindi}`)

    // Explicit Hindi must not be wiped to auto when Devanagari is present
    const hiTranslations = await translateText('आज की ताजा खबर', 'hi')
    assert.equal(hiTranslations.hi, 'आज की ताजा खबर')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('getAuthoredText, getMaxLocalizedLength, and localizeArticleFields preserve upload language', async () => {
  const originalFetch = globalThis.fetch
  try {
    globalThis.fetch = async (url) => {
      const u = new URL(url)
      const sl = u.searchParams.get('sl')
      const tl = u.searchParams.get('tl')
      const q = u.searchParams.get('q') || ''
      const detected = sl === 'auto' ? (/[\u0900-\u097F]/.test(q) ? 'mr' : 'en') : sl
      return {
        ok: true,
        json: async () => [[[`${tl}:${q}`]], null, detected],
      }
    }

    const localizedObj = { en: 'English Title', hi: 'हिंदी शीर्षक', mr: 'मराठी शीर्षक' }
    assert.equal(getAuthoredText(localizedObj, 'mr'), 'मराठी शीर्षक')
    assert.equal(getAuthoredText(localizedObj, 'hi'), 'हिंदी शीर्षक')
    assert.equal(getAuthoredText(localizedObj, 'en'), 'English Title')
    assert.equal(getAuthoredText(localizedObj), 'हिंदी शीर्षक')

    assert.equal(getMaxLocalizedLength('abc'), 3)
    assert.equal(getMaxLocalizedLength(localizedObj), 'English Title'.length)

    // Mixed English headline + Marathi body under auto anchors on Marathi body
    const res = await localizeArticleFields({
      title: 'Pune Update',
      content: '<p>पुण्यातील महत्त्वाची बातमी</p>',
      sourceLanguage: 'auto',
    })
    assert.equal(res.sourceLanguage, 'mr')
    assert.equal(res.title.en, 'Pune Update')
    assert.equal(res.content.mr, '<p>पुण्यातील महत्त्वाची बातमी</p>')

    // Marathi headline containing English words preserves exact headline in mr
    const mixedRes = await localizeArticleFields({
      title: 'RBI MPC: पुण्यात महत्त्वाची बैठक',
      content: '<p>पुण्यातील महत्त्वाची बातमी</p>',
      sourceLanguage: 'mr',
    })
    assert.equal(mixedRes.sourceLanguage, 'mr')
    assert.equal(mixedRes.title.mr, 'RBI MPC: पुण्यात महत्त्वाची बैठक')
    assert.equal(mixedRes.content.mr, '<p>पुण्यातील महत्त्वाची बातमी</p>')
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('findLetterboxCropBounds detects top/bottom black padding without trimming full-bleed banners', () => {
  const w = 100
  const h = 40
  // Banner with 10px black top bar (0..9), colorful middle (10..29), 10px black bottom bar (30..39)
  const padded = new Uint8ClampedArray(w * h * 4)
  for (let y = 10; y < 30; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4
      padded[idx] = 220
      padded[idx + 1] = 20
      padded[idx + 2] = 40
      padded[idx + 3] = 255
    }
  }
  assert.deepEqual(findLetterboxCropBounds(padded, w, h), { x: 0, y: 10, width: 100, height: 20 })

  // Full-bleed banner with dark navy gradient background must not be cropped
  const fullBleed = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4
      fullBleed[idx] = 10
      fullBleed[idx + 1] = 35
      fullBleed[idx + 2] = 95
      fullBleed[idx + 3] = 255
    }
  }
  assert.equal(findLetterboxCropBounds(fullBleed, w, h), null)
})

test('articleMedia resolves thumbnail fallbacks, inline editor images, YouTube and Facebook links', () => {
  const inlineContent = {
    hi: '<p>खबर</p><figure class="article-img"><img src="/api/file/inline123" alt=""></figure><figure class="yt-embed" title="youtube:dQw4w9WgXcQ"><img src="https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg"></figure>',
    en: '<p>News</p>',
  }

  assert.equal(extractInlineImageFromContent(inlineContent), '/api/file/inline123')
  assert.equal(extractInlineYoutubeUrl(inlineContent), 'https://youtu.be/dQw4w9WgXcQ')

  const fromContentOnly = { mainImage: '', content: inlineContent }
  assert.equal(resolveArticleThumbnail(fromContentOnly), '/api/file/inline123')
  assert.equal(resolveArticleYoutubeUrl(fromContentOnly), 'https://youtu.be/dQw4w9WgXcQ')

  const ytOnly = { mainImage: '', youtubeUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }
  assert.equal(resolveArticleThumbnail(ytOnly), 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg')

  const thumbOnly = { mainImage: '', thumbnailUrl: '/api/file/thumb999', galleryImages: ['/api/file/gal1'] }
  assert.equal(resolveArticleThumbnail(thumbOnly), '/api/file/thumb999')

  const fbLegacy = { youtubeUrl: 'https://www.facebook.com/reel/4604507136504723' }
  assert.equal(resolveArticleFacebookUrl(fbLegacy), 'https://www.facebook.com/reel/4604507136504723')
  assert.equal(resolveArticleYoutubeUrl(fbLegacy), '')
})

test('hydrateInlineMediaLinks converts standalone YT/FB/image URLs and blocks into players and images', () => {
  assert.equal(isDirectImageUrl('https://cdn.example.com/photo.jpg?w=800'), true)
  assert.equal(isDirectImageUrl('https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=600&auto=format'), true)
  assert.equal(isDirectImageUrl('https://firebasestorage.googleapis.com/v0/b/demo/o/img?alt=media&token=1'), true)
  assert.equal(isDirectImageUrl('/api/file/abc123'), true)
  assert.equal(isDirectImageUrl('javascript:alert(1)'), false)
  assert.equal(extractStandaloneYoutubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ')
  assert.equal(extractStandaloneYoutubeId('information'), null)

  const raw =
    '<p>Watch below</p>' +
    '<p>https://youtu.be/dQw4w9WgXcQ</p>' +
    '<p><a href="https://www.youtube.com/shorts/GFjuqQmfVIU">https://www.youtube.com/shorts/GFjuqQmfVIU</a></p>' +
    '<p>https://www.facebook.com/reel/123456789/</p>' +
    '<p>https://cdn.example.com/news.webp</p>' +
    '<p>/api/file/photo77</p>'

  const out = hydrateInlineMediaLinks(raw, { proxyImage: (u) => (u.startsWith('http') ? `/proxy?u=${u}` : u) })
  assert.ok(out.includes('<div class="yt-embed-player"><iframe src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ'))
  assert.ok(out.includes('<div class="yt-embed-player"><iframe src="https://www.youtube-nocookie.com/embed/GFjuqQmfVIU'))
  assert.ok(out.includes('<div class="fb-embed-player fb-embed-reel"><iframe src="https://www.facebook.com/plugins/video.php'))
  assert.ok(out.includes('<figure class="article-img"><img src="/proxy?u=https://cdn.example.com/news.webp" alt=""></figure>'))
  assert.ok(out.includes('<figure class="article-img"><img src="/api/file/photo77" alt=""></figure>'))
})

// ---------- Google AdSense ----------
test('adsense helpers normalize IDs, sanitize slots, generate ads.txt, and enforce path guards', () => {
  assert.equal(normalizeAdSenseClientId('ca-pub-1234567890123456'), 'ca-pub-1234567890123456')
  assert.equal(normalizeAdSenseClientId('pub-1234567890123456'), 'ca-pub-1234567890123456')
  assert.equal(normalizeAdSenseClientId('1234567890123456'), 'ca-pub-1234567890123456')
  assert.equal(normalizeAdSenseClientId('bad-id'), '')
  assert.equal(extractAdSensePublisherNumber('ca-pub-1234567890123456'), 'pub-1234567890123456')

  assert.equal(normalizeAdSenseSlotId('9876543210'), '9876543210')
  assert.equal(normalizeAdSenseSlotId('123'), '')

  const unconfigured = sanitizeAdSenseSettings(null)
  assert.equal(isAdSenseActive(unconfigured), false)
  assert.ok(buildAdsTxtContent(unconfigured).includes('Set your Google AdSense Publisher ID'))

  const valid = sanitizeAdSenseSettings({
    enabled: true,
    clientId: 'pub-1234567890123456',
    testMode: true,
    adsTxtCustom: 'example.com, 999, RESELLER, abc\n<script>bad</script>',
    slots: {
      articleInArticle: { enabled: true, slotId: '1234567890', format: 'fluid', layout: 'in-article' },
      homeTop: { enabled: true, slotId: 'bad', format: 'invalid-format' },
    },
  })

  assert.equal(valid.clientId, 'ca-pub-1234567890123456')
  assert.equal(valid.testMode, true)
  assert.equal(isAdSenseActive(valid), true)
  assert.equal(isAdSenseSlotActive(valid, 'articleInArticle'), true)
  assert.equal(isAdSenseSlotActive(valid, 'homeTop'), false)
  assert.equal(valid.slots.homeTop.format, 'horizontal')

  const adsTxt = buildAdsTxtContent(valid)
  assert.ok(adsTxt.includes('google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0'))
  assert.ok(adsTxt.includes('example.com, 999, RESELLER, abc'))
  assert.ok(!adsTxt.includes('<script>'))

  assert.equal(isAdSenseDisallowedPath('/admin'), true)
  assert.equal(isAdSenseDisallowedPath('/reporter'), true)
  assert.equal(isAdSenseDisallowedPath('/login'), true)
  assert.equal(isAdSenseDisallowedPath('/news/abc123'), false)
})

test('next.config.js CSP allows Cloudflare Web Analytics beacon without blocking AdSense', async () => {
  const { default: nextConfig } = await import('../../next.config.js')
  const headerGroups = await nextConfig.headers()
  const cspHeader = headerGroups
    .flatMap((g) => g.headers || [])
    .find((h) => h.key === 'Content-Security-Policy')
  assert.ok(cspHeader)
  const csp = cspHeader.value
  const scriptSrc = csp.split(';').find((d) => d.trim().startsWith('script-src ')) || ''
  const connectSrc = csp.split(';').find((d) => d.trim().startsWith('connect-src ')) || ''
  assert.ok(scriptSrc.includes('https://static.cloudflareinsights.com'))
  assert.ok(scriptSrc.includes('https://pagead2.googlesyndication.com'))
  assert.ok(connectSrc.includes('https://cloudflareinsights.com'))
  assert.ok(connectSrc.includes('https://static.cloudflareinsights.com'))
})

test('resolveArticleBodyGallery avoids duplicating card thumbnail alongside mainImage on video articles', () => {
  assert.deepEqual(
    resolveArticleBodyGallery({
      mainImage: '/api/file/main123',
      thumbnailUrl: '/api/file/thumb456',
      thumbnails: ['/api/file/thumb456'],
      galleryImages: [],
      images: null,
    }, true),
    ['/api/file/main123']
  )

  assert.deepEqual(
    resolveArticleBodyGallery({
      mainImage: '',
      thumbnailUrl: '/api/file/thumb456',
      thumbnails: ['/api/file/thumb456'],
      galleryImages: [],
    }, true),
    ['/api/file/thumb456']
  )

  assert.deepEqual(
    resolveArticleBodyGallery({
      mainImage: '/api/file/main123',
      thumbnailUrl: '/api/file/thumb456',
      thumbnails: ['/api/file/thumb456'],
      galleryImages: ['/api/file/second789'],
    }, true),
    ['/api/file/main123', '/api/file/second789']
  )

  assert.deepEqual(
    resolveArticleBodyGallery({
      mainImage: '/api/file/main123',
      thumbnailUrl: '/api/file/thumb456',
      thumbnails: ['/api/file/thumb456'],
      galleryImages: ['/api/file/second789'],
    }, false),
    ['/api/file/second789']
  )
})

test('profile image validation supports 2MB+ photos up to limit, enforces 200KB output target, and validates URLs', () => {
  assert.ok(PROFILE_IMAGE_MAX_UPLOAD_MB >= 2)
  assert.equal(PROFILE_IMAGE_MAX_OUTPUT_KB, 200)

  assert.equal(validateProfileImageFile({ size: 2 * 1024 * 1024, type: 'image/jpeg' }).valid, true)
  assert.equal(validateProfileImageFile({ size: 4 * 1024 * 1024, type: 'image/png' }).valid, true)
  assert.equal(validateProfileImageFile({ size: PROFILE_IMAGE_MAX_UPLOAD_BYTES + 1, type: 'image/jpeg' }).valid, false)
  assert.equal(validateProfileImageFile({ size: 100 * 1024, type: 'application/pdf' }).valid, false)

  assert.equal(isAllowedProfileImageUrl(''), true)
  assert.equal(isAllowedProfileImageUrl('/api/file/abc123_XYZ'), true)
  assert.equal(isAllowedProfileImageUrl('https://cdn.example.com/avatar.jpg'), true)
  assert.equal(isAllowedProfileImageUrl('http://insecure.example.com/a.jpg'), false)
  assert.equal(isAllowedProfileImageUrl('javascript:alert(1)'), false)
  assert.equal(isAllowedProfileImageUrl('data:image/png;base64,AAAA'), false)
})

test('computeProfileCropRect centers cover frame and clamps pan offsets cleanly', () => {
  const centered = computeProfileCropRect({
    naturalWidth: 1200,
    naturalHeight: 800,
    frameSize: 240,
    zoom: 1,
    offsetX: 0,
    offsetY: 0,
  })
  assert.equal(Math.round(centered.sx), 200)
  assert.equal(Math.round(centered.sy), 0)
  assert.equal(Math.round(centered.sw), 800)
  assert.equal(Math.round(centered.sh), 800)

  // Excess pan beyond image edge must clamp inside [0..naturalWidth-sw]
  const clampedRight = computeProfileCropRect({
    naturalWidth: 1200,
    naturalHeight: 800,
    frameSize: 240,
    zoom: 1,
    offsetX: 9999,
    offsetY: 9999,
  })
  assert.equal(clampedRight.sx, 0)
  assert.equal(clampedRight.sy, 0)

  const zoomed = computeProfileCropRect({
    naturalWidth: 1200,
    naturalHeight: 800,
    frameSize: 240,
    zoom: 2,
    offsetX: 0,
    offsetY: 0,
  })
  assert.equal(Math.round(zoomed.sw), 400)
  assert.equal(Math.round(zoomed.sh), 400)
})

// ---------- reporter credential vault ----------
test('encryptSecretWithKey & decryptSecretWithKey round-trip and reject tampering', () => {
  const keyA = Buffer.alloc(32, 0x1a)
  const keyB = Buffer.alloc(32, 0x2b)
  const enc = encryptSecretWithKey('Star#Test99!', keyA)

  const parts = enc.split(':')
  const tamperedCiphertext = `${parts[0]}:${parts[1]}:${parts[2]}:${parts[3][0] === 'A' ? 'B' : 'A'}${parts[3].slice(1)}`

  assert.ok(enc.startsWith('v1:'))
  assert.equal(enc.includes('Star#Test99!'), false)
  assert.equal(decryptSecretWithKey(enc, keyA), 'Star#Test99!')
  assert.equal(decryptSecretWithKey(enc, keyB), null)
  assert.equal(decryptSecretWithKey(tamperedCiphertext, keyA), null)
  assert.equal(decryptSecretWithKey('plaintext', keyA), null)
})

test('sanitizeUserForClient strips stored credential fields', () => {
  const sanitized = sanitizeUserForClient({
    id: 'rep_1',
    name: 'Reporter Name',
    email: 'rep@starnews.in',
    encryptedPassword: 'v1:abc:def:ghi',
    tempPassword: 'secret',
    currentPassword: 'secret',
    profileImage: '/api/file/123',
  })
  assert.equal(sanitized.id, 'rep_1')
  assert.equal(sanitized.profileImage, '/api/file/123')
  assert.equal('encryptedPassword' in sanitized, false)
  assert.equal('tempPassword' in sanitized, false)
  assert.equal('currentPassword' in sanitized, false)
})

test('saveReporterCredential & resolveReporterPassword sync admin and reporter password changes', async () => {
  const stores = new Map()
  const getCol = (name) => {
    if (!stores.has(name)) stores.set(name, new Map())
    return stores.get(name)
  }
  const makeSnap = (colMap, id) => ({
    id,
    exists: colMap.has(id),
    data: () => colMap.get(id),
    ref: makeRef(colMap, id),
  })
  const makeRef = (colMap, id) => ({
    id,
    get: async () => makeSnap(colMap, id),
    create: async (val) => {
      if (colMap.has(id)) throw new Error('ALREADY_EXISTS')
      colMap.set(id, { ...val })
    },
    set: async (val, opts) => {
      const prev = opts?.merge && colMap.has(id) ? colMap.get(id) : {}
      colMap.set(id, { ...prev, ...val })
    },
  })
  const mockDb = {
    collection: (name) => {
      const colMap = getCol(name)
      return {
        doc: (id) => makeRef(colMap, id),
        where: (field, _op, value) => ({
          get: async () => {
            const docs = []
            for (const [docId, docVal] of colMap.entries()) {
              if (docVal[field] === value) {
                docs.push(makeSnap(colMap, docId))
              }
            }
            return { empty: docs.length === 0, docs }
          },
        }),
      }
    },
  }

  getCol('reporter_applications').set('app_1', {
    accountId: 'rep_uid_1',
    email: 'suhas@starnews.in',
    tempPassword: 'OldInitPassword1',
  })

  // 1. Legacy fallback when no encrypted password exists yet
  const legacyResolved = await resolveReporterPassword(
    mockDb,
    { id: 'rep_uid_1', email: 'suhas@starnews.in' },
    getCol('reporter_applications').get('app_1')
  )
  assert.equal(legacyResolved.currentPassword, 'OldInitPassword1')
  assert.equal(legacyResolved.passwordSource, 'initial')

  // 2. Reporter changes their password -> overrides legacy & records reporter as source
  await saveReporterCredential(mockDb, {
    userId: 'rep_uid_1',
    email: 'suhas@starnews.in',
    password: 'ReporterNewPass#2026',
    updatedBy: 'reporter',
  })
  const afterReporterChange = await resolveReporterPassword(
    mockDb,
    getCol('users').get('rep_uid_1'),
    getCol('reporter_applications').get('app_1')
  )
  assert.equal(afterReporterChange.currentPassword, 'ReporterNewPass#2026')
  assert.equal(afterReporterChange.passwordSource, 'reporter')
  assert.equal(getCol('reporter_applications').get('app_1').tempPassword, null)

  // 3. Admin resets reporter password -> updates vault & marks admin as source
  await saveReporterCredential(mockDb, {
    userId: 'rep_uid_1',
    email: 'suhas@starnews.in',
    password: 'AdminReset#9999',
    updatedBy: 'admin',
  })
  const afterAdminReset = await resolveReporterPassword(
    mockDb,
    getCol('users').get('rep_uid_1'),
    getCol('reporter_applications').get('app_1')
  )
  assert.equal(afterAdminReset.currentPassword, 'AdminReset#9999')
  assert.equal(afterAdminReset.passwordSource, 'admin')
})

// ---------- author avatar resolution ----------
test('pickAuthorImageFromDirectory prioritizes named reporter avatar over admin uploader logo', () => {
  const directory = [
    { id: 'admin_1', name: 'StarNews Admin', email: 'riyaz@starnews.com', role: 'super_admin', profileImage: '/api/file/admin_logo' },
    { id: 'rep_suhas', name: 'Suhas Vetal', email: 'suhas@gmail.com', role: 'reporter', profileImage: '/api/file/suhas_face' },
    { id: 'rep_prashant', name: 'Prashant Vyvahare Shirur', email: 'prashant@starnews.in', role: 'reporter', profileImage: '' },
  ]

  assert.equal(normalizeAuthorName('  Suhas   Vetal '), 'suhas vetal')
  assert.equal(isDeskOrAdminAuthorName('Star News Admin'), true)
  assert.equal(isDeskOrAdminAuthorName('Suhas Vetal'), false)

  // Admin uploaded an article under Suhas Vetal's name -> must show Suhas's avatar, not Admin's
  assert.equal(
    pickAuthorImageFromDirectory({ authorId: 'admin_1', authorName: 'Suhas Vetal', authorImage: '/api/file/admin_logo' }, directory),
    '/api/file/suhas_face'
  )

  // Admin uploaded an article under Prashant's name (no photo yet) -> must return '' (initial fallback), never Admin's logo
  assert.equal(
    pickAuthorImageFromDirectory({ authorId: 'admin_1', authorName: 'Prashant Vyvahare Shirur', authorImage: '/api/file/admin_logo' }, directory),
    ''
  )

  // Admin uploaded an article under an external guest writer name -> never show Admin's logo
  assert.equal(
    pickAuthorImageFromDirectory({ authorId: 'admin_1', authorName: 'Guest Columnist', authorImage: '/api/file/admin_logo' }, directory),
    ''
  )

  // Admin desk article -> shows Admin logo
  assert.equal(
    pickAuthorImageFromDirectory({ authorId: 'admin_1', authorName: 'Star News Admin' }, directory),
    '/api/file/admin_logo'
  )

  // Legacy Admin article with empty authorId -> falls back to Admin logo
  assert.equal(
    pickAuthorImageFromDirectory({ authorId: '', authorName: 'Admin' }, directory),
    '/api/file/admin_logo'
  )
})

// ---------- Live TV config & filtering (zero hardcoded fallbacks) ----------
test('buildPublicLiveTvConfig returns only admin-configured active streams and respects enabled/isLive flags', () => {
  assert.deepEqual(buildPublicLiveTvConfig(null), { enabled: false, streams: [], primaryStreamId: null })
  assert.deepEqual(
    buildPublicLiveTvConfig({
      enabled: false,
      primaryStreamId: 's1',
      streams: [{ id: 's1', title: 'Hidden Broadcast', url: 'https://youtu.be/dQw4w9WgXcQ', isActive: true }],
    }),
    { enabled: false, streams: [], primaryStreamId: null }
  )

  const live = buildPublicLiveTvConfig({
    enabled: true,
    primaryStreamId: 's2',
    streams: [
      { id: 's0', title: 'Hidden Stream', url: 'https://youtu.be/dQw4w9WgXcQ', isActive: false, order: 1 },
      { id: 's1', title: 'Replay Video', url: 'https://www.youtube.com/live/dQw4w9WgXcQ', isActive: true, isLive: false, order: 2 },
      { id: 's2', title: 'Main Live', url: 'https://m.youtube.com/watch?v=aqz-KE-bpKQ', isActive: true, isLive: true, order: 3 },
      { id: 's_bad', title: 'Broken URL', url: 'https://vimeo.com/12345', isActive: true, isLive: true, order: 4 },
    ],
  })

  assert.equal(live.enabled, true)
  assert.equal(live.primaryStreamId, 's2')
  assert.equal(live.streams.length, 2)
  assert.equal(live.streams[0].id, 's1')
  assert.equal(live.streams[0].isLive, false)
  assert.equal(live.streams[1].id, 's2')
  assert.equal(live.streams[1].isLive, true)

  // If primary stream was hidden/deleted, falls back to first remaining active admin stream
  const fallbackPrimary = buildPublicLiveTvConfig({
    enabled: true,
    primaryStreamId: 's0',
    streams: [
      { id: 's0', title: 'Hidden', url: 'https://youtu.be/dQw4w9WgXcQ', isActive: false },
      { id: 's1', title: 'Only Active', url: 'https://youtu.be/dQw4w9WgXcQ', isActive: true },
    ],
  })
  assert.equal(fallbackPrimary.primaryStreamId, 's1')
})

test('validateAdminLiveTvPayload accepts valid YouTube shapes and rejects invalid links or empty titles', () => {
  const valid = validateAdminLiveTvPayload({
    enabled: true,
    primaryStreamId: 'missing-id',
    streams: [
      { id: 's1', title: 'StarNews Pune Live', url: 'https://m.youtube.com/live/dQw4w9WgXcQ', category: 'news', isLive: false },
    ],
  })
  assert.equal(valid.error, undefined)
  assert.equal(valid.config.streams.length, 1)
  assert.equal(valid.config.streams[0].isLive, false)
  assert.equal(valid.config.primaryStreamId, 's1')

  assert.ok(validateAdminLiveTvPayload({ streams: [{ title: 'Bad', url: 'https://example.com/video' }] }).error)
  assert.ok(validateAdminLiveTvPayload({ streams: [{ title: '', url: 'https://youtu.be/dQw4w9WgXcQ' }] }).error)
})
