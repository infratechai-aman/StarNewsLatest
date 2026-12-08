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
import { chunkText, isLocalizedComplete, normalizeLocalized } from '../../lib/translation.js'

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
