'use client'

import { useState, useEffect, useMemo } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Eye, Clock, ArrowLeft, Share2, Bookmark, Facebook, Twitter, MessageCircle, Quote } from 'lucide-react'
import FittedNewsImage from './FittedNewsImage'
import { getLocalizedText, getLocalizedHtml, getTranslatedCategory } from '@/lib/newsData'
import { useLanguage } from '@/contexts/LanguageContext'
import { getArticleAdSettings, fetchArticleAdSettings } from '@/lib/contentStore'
import { news } from '@/lib/api'
import DOMPurify from 'dompurify'
import { formatArticleHtml, stripMarkdown, repairGluedText } from '@/lib/articleFormat'
import { proxyImageUrl } from '@/lib/imageProxy'
import { extractYouTubeId } from '@/lib/youtube'
import { getFacebookEmbedUrl } from '@/lib/facebook'
import { hydrateInlineMediaLinks } from '@/lib/articleMedia'
import { isAdSenseSlotActive } from '@/lib/adsense'
import AdSenseUnit, { useAdSenseSettings } from './AdSenseUnit'
import { translateToTarget } from '@/lib/translation'
import ReadingProgress from './ReadingProgress'

const resolveArticleImage = (item) =>
  item?.mainImage ||
  item?.thumbnailUrl ||
  item?.thumbnails?.[0] ||
  item?.images?.find((u) => u && !u.includes('transparent.gif')) ||
  '/placeholder-news.svg'

const fallbackToPlaceholder = (e) => {
  if (!e.currentTarget.src.endsWith('/placeholder-news.svg')) {
    e.currentTarget.src = '/placeholder-news.svg'
    e.currentTarget.srcset = ''
  }
}

/**
 * SECURITY: Sanitize HTML content to prevent XSS attacks.
 * Only allows safe formatting tags — strips all scripts, event handlers, and dangerous attributes.
 */
const SANITIZE_CONFIG = {
  ALLOWED_TAGS: [
    'p', 'br', 'b', 'i', 'em', 'strong', 'u', 's', 'strike',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'ul', 'ol', 'li', 'a', 'blockquote', 'pre', 'code',
    'span', 'div', 'sub', 'sup', 'hr', 'table', 'thead',
    'tbody', 'tr', 'th', 'td', 'img', 'figure', 'figcaption', 'font', 'mark',
  ],
  ALLOWED_ATTR: [
    'href', 'target', 'rel', 'src', 'alt', 'width', 'height',
    'class', 'style', 'title', 'colspan', 'rowspan', 'size', 'color', 'face', 'align',
  ],
  ALLOW_DATA_ATTR: false,
  ADD_ATTR: ['target'],
};

function sanitizeHtml(html) {
  if (!html) return '';
  if (typeof window === 'undefined') {
    // Server render (no DOM for DOMPurify): drop active content so nothing runs before
    // the browser re-sanitizes the same HTML with DOMPurify on hydration.
    return formatArticleHtml(html)
      .replace(/<(script|style|iframe|object|embed|svg|math|form|input|button|textarea|select|link|meta|base)\b[\s\S]*?(<\/\1\s*>|$)/gi, '')
      .replace(/<\/?(script|style|iframe|object|embed|svg|math|form|input|button|textarea|select|link|meta|base)\b[^>]*>/gi, '')
      .replace(/\s(on[a-z]+|formaction|srcdoc)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/(href|src)\s*=\s*(["']?)\s*(javascript|vbscript|data:(?!image\/))[^"'\s>]*/gi, '$1=$2#');
  }
  const clean = DOMPurify.sanitize(formatArticleHtml(html), SANITIZE_CONFIG)
    // Editor caption text never shows to readers
    .replace(/<figcaption>\s*▶?\s*YouTube video\s*<\/figcaption>/gi, '')
    .replace(/<p>\s*▶?\s*YouTube video\s*<\/p>/gi, '');
  // Convert editor embeds and standalone YT/FB/image URL paragraphs into players & fitted images.
  return hydrateInlineMediaLinks(clean, { interactiveVideo: true, proxyImage: proxyImageUrl });
}

// Share buttons: links point at /news/<id>, which serves preview tags (headline + photo).
const shareArticle = async (article, target) => {
  if (typeof window === 'undefined' || !article?.id) return
  const url = `${window.location.origin}/news/${encodeURIComponent(article.id)}`
  const t = article.title
  const title = typeof t === 'string' ? t : (t?.en || t?.mr || t?.hi || 'Star News India')
  const links = {
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
    x: `https://twitter.com/intent/tweet?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`,
    whatsapp: `https://wa.me/?text=${encodeURIComponent(`${title}
${url}`)}`,
  }
  if (target === 'native') {
    if (navigator.share) { try { await navigator.share({ title, url }) } catch { } return }
    try { await navigator.clipboard.writeText(url) } catch { }
    return
  }
  window.open(links[target], '_blank', 'noopener,noreferrer')
}

// Byline shown in the author box: the real author, with the legacy import name mapped to the desk.
const authorDisplayName = (a) => {
  const n = a?.authorName || a?.author?.name
  return !n || n === 'Pune Majha News' ? 'StarNews Admin' : n
}

const NewsDetailPage = ({ article, setCurrentView, setSelectedArticle }) => {
  const { language, t } = useLanguage()
  const adsenseSettings = useAdSenseSettings()
  const [fontSizeLevel, setFontSizeLevel] = useState('base') // 'sm' | 'base' | 'lg'

  // Article page ad settings state
  const [articleAdSettings, setArticleAdSettings] = useState({
    banner: { enabled: true, imageUrl: '', linkUrl: '', title: 'Advertise Your Business' },
    sticky: { enabled: true, imageUrl: '', linkUrl: '', title: 'Premium Ad Space' }
  })

  // State for latest news from API
  const [latestNews, setLatestNews] = useState([])
  const [relatedNewsFromApi, setRelatedNewsFromApi] = useState([])

  // Load article ad settings on mount
  useEffect(() => {
    const loadSettings = () => {
      const settings = getArticleAdSettings()
      if (settings) {
        setArticleAdSettings(settings)
      }
    }
    loadSettings()
    fetchArticleAdSettings().then((st) => st && setArticleAdSettings(st)).catch(() => { })
    if (typeof window !== 'undefined') {
      window.addEventListener('adSettingsChanged', loadSettings)
      window.addEventListener('storage', loadSettings)
      return () => {
        window.removeEventListener('adSettingsChanged', loadSettings)
        window.removeEventListener('storage', loadSettings)
      }
    }
  }, [])

  // Fetch latest news from API
  useEffect(() => {
    const fetchLatestNews = async () => {
      try {
        const response = await news.getAll({ limit: 20 })
        const articles = response?.articles || response || []

        // Ensure articles is an array
        if (!Array.isArray(articles)) {
          throw new Error('Invalid response format')
        }

        // Sort by date (newest first) and exclude current article
        const sorted = articles
          .filter(a => a && a.id !== article?.id)
          .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))

        setLatestNews(sorted.slice(0, 5))



        // Find related news by category
        const currentCategory = getLocalizedText(article?.category, 'en')?.toLowerCase() || ''
        if (currentCategory) {
          const related = sorted.filter(a => {
            const cat = getLocalizedText(a?.category, 'en')?.toLowerCase() || ''
            return cat === currentCategory
          }).slice(0, 4)
          setRelatedNewsFromApi(related.length > 0 ? related : sorted.slice(0, 4))
        } else {
          setRelatedNewsFromApi(sorted.slice(0, 4))
        }
      } catch (error) {
        console.error('Failed to fetch latest news:', error)
        setLatestNews([])
        setRelatedNewsFromApi([])
      }
    }
    if (article?.id) {
      fetchLatestNews()
    }
  }, [article?.id])

  const [fullArticle, setFullArticle] = useState(article)

  useEffect(() => {
    setFullArticle(article)
    // If article only has a preview snippet (<= 160 chars), fetch full article from API
    // Lists/home only carry a preview (often the summary), so always load the full article.
    if (article?.id) {
      news.getOne(article.id).then(res => {
        const data = res?.article || res
        if (data && data.content) {
          setFullArticle(data)
        }
      }).catch(err => console.warn('Failed to load full article content:', err))
    }
  }, [article?.id])

  const activeArticle = fullArticle || article

  const fbMatchedUrl = useMemo(() => {
    if (!activeArticle) return ''
    return (
      [activeArticle.facebookUrl, activeArticle.videoUrl, activeArticle.youtubeUrl].find((u) =>
        Boolean(getFacebookEmbedUrl(u))
      ) || ''
    )
  }, [activeArticle])

  const [fbVideoMeta, setFbVideoMeta] = useState(null)

  useEffect(() => {
    let cancelled = false
    setFbVideoMeta(null)
    if (!fbMatchedUrl) return undefined

    fetch(`/api/facebook/video-meta?url=${encodeURIComponent(fbMatchedUrl)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((meta) => {
        if (!cancelled && meta && meta.aspectRatio) {
          setFbVideoMeta(meta)
        }
      })
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [fbMatchedUrl])


  const [dynamicTitle, setDynamicTitle] = useState('')
  const [dynamicSummary, setDynamicSummary] = useState('')
  const [dynamicContent, setDynamicContent] = useState('')

  useEffect(() => {
    let isCancelled = false
    setDynamicTitle('')
    setDynamicSummary('')
    setDynamicContent('')

    if (!activeArticle?.id) return

    const cacheKey = `tr_v4_${activeArticle.id}_${language}`
    try {
      const cached = sessionStorage.getItem(cacheKey)
      if (cached) {
        const parsed = JSON.parse(cached)
        if (parsed.title) setDynamicTitle(parsed.title)
        if (parsed.summary) setDynamicSummary(parsed.summary)
        if (parsed.content) setDynamicContent(parsed.content)
        if (parsed.done) return
      }
    } catch { }

    // Old machine translations were saved as sentence fragments, one per paragraph
    // ("Is. An important decision…", "। डीएमके…"). Count those break marks.
    const brokenScore = (txt) => {
      if (!txt || typeof txt !== 'string' || /<p[\s>]/i.test(txt)) return 0
      const paras = txt.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
      return paras.filter((p, i) => i > 0 && (/^[।॥.,;:]/.test(p) || (p.length < 45 && /[.।]$/.test(p)) || /^(Is|Are|Was|Were|Has|Have|Had|Will|Can)\b/.test(p))).length
    }
    const looksBroken = (txt) => brokenScore(txt) >= 2
    // Translate from the authored language first when available, falling back to cleanest stored version.
    const extractSource = (raw) => {
      if (typeof raw === 'string') return raw.trim()
      if (!raw || typeof raw !== 'object') return ''
      const preferred = activeArticle?.sourceLanguage
      const order = [preferred, 'hi', 'mr', 'en'].filter((k, i, arr) => k && arr.indexOf(k) === i)
      const versions = order.map((k) => (raw[k] || '').trim()).filter(Boolean)
      versions.sort((a, b) => brokenScore(a) - brokenScore(b))
      return repairGluedText(versions[0] || '')
    }

    // Translate when missing, identical to another language slot (failed 429 fallback), or wrong script
    const needsTranslation = (rawField, targetLang) => {
      if (!rawField) return false
      if (typeof rawField === 'string') {
        const hasDevanagari = /[\u0900-\u097F]/.test(rawField)
        if (targetLang === 'en') return hasDevanagari
        return (!hasDevanagari && /[a-zA-Z]{4,}/.test(rawField)) || (targetLang === 'mr' && hasDevanagari)
      }
      const val = (rawField[targetLang] || '').trim()
      if (!val) return true
      const others = ['en', 'hi', 'mr']
        .filter((k) => k !== targetLang)
        .map((k) => (rawField[k] || '').trim())
        .filter(Boolean)
      if (val.length > 8 && others.some((o) => o === val)) return true
      if (looksBroken(val) && others.some((o) => brokenScore(o) < brokenScore(val))) return true
      const hasDevanagari = /[\u0900-\u097F]/.test(val)
      if (targetLang === 'en' && hasDevanagari) return true
      if (targetLang !== 'en' && !hasDevanagari && /[a-zA-Z]{4,}/.test(val)) return true
      return false
    }

    const rawTitle = activeArticle.title || ''
    const rawSummary = activeArticle.metaDescription || activeArticle.shortDescription || activeArticle.summary || ''
    const rawContent = activeArticle.content || ''

    const runDynamicTranslations = async () => {
      const out = { title: '', summary: '', content: '', done: false }
      let allComplete = true

      if (needsTranslation(rawTitle, language)) {
        const src = extractSource(rawTitle)
        if (src) {
          const r = await translateToTarget(src, language, 'auto')
          if (!isCancelled && r.ok && r.translated && r.translated !== src) {
            out.title = r.translated
            setDynamicTitle(r.translated)
          }
        }
      }

      if (needsTranslation(rawSummary, language)) {
        const src = extractSource(rawSummary)
        if (src) {
          const r = await translateToTarget(src, language, 'auto')
          if (!isCancelled && r.ok && r.translated && r.translated !== src) {
            out.summary = r.translated
            setDynamicSummary(r.translated)
          }
        }
      }

      if (needsTranslation(rawContent, language)) {
        const src = extractSource(rawContent)
        if (src) {
          const r = await translateToTarget(src, language, 'auto')
          if (r.complete === false) allComplete = false
          if (!isCancelled && r.ok && r.translated && r.translated !== src) {
            out.content = r.translated
            setDynamicContent(r.translated)
          }
        }
      }

      if (!isCancelled) {
        // Only remember a translation as finished when every piece translated,
        // otherwise the next visit tries again instead of keeping mixed languages.
        out.done = allComplete
        try {
          sessionStorage.setItem(cacheKey, JSON.stringify(out))
        } catch { }
      }
    }

    runDynamicTranslations().catch(() => { })

    return () => {
      isCancelled = true
    }
  }, [activeArticle?.id, language, activeArticle?.title, activeArticle?.metaDescription, activeArticle?.content, activeArticle?.sourceLanguage])

  // Get localized content with dynamic fallback
  // Early return only after every hook has run (rules of hooks)
  if (!activeArticle) return null

  const title = dynamicTitle || getLocalizedText(activeArticle.title, language)
  const category = getTranslatedCategory(activeArticle.category, language)
  const content = dynamicContent || getLocalizedHtml(activeArticle.content, language)
  const summary = dynamicSummary || getLocalizedText(activeArticle.metaDescription || activeArticle.shortDescription || activeArticle.summary, language)

  const ytVideoId = extractYouTubeId(activeArticle.youtubeUrl) || extractYouTubeId(activeArticle.videoUrl)
  const fbEmbedUrl = fbMatchedUrl ? getFacebookEmbedUrl(fbMatchedUrl) : null
  const hasTopVideo = Boolean(ytVideoId || fbEmbedUrl)

  // Get related news - use API data if available, otherwise fallback to static
  const relatedNews = relatedNewsFromApi
  const sidebarLatest = latestNews.slice(0, 5)

  // Format date based on language
  const formatDate = (dateStr) => {
    const date = new Date(dateStr)
    const locale = language === 'mr' ? 'mr-IN' : language === 'hi' ? 'hi-IN' : 'en-IN'
    return date.toLocaleDateString(locale, {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  // Handle related news click
  const handleRelatedClick = (newsItem) => {
    setSelectedArticle(newsItem)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }



  // Handle back to home
  const handleBackToHome = () => {
    if (setCurrentView) {
      setCurrentView('home')
    }
    if (setSelectedArticle) {
      setSelectedArticle(null)
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-4 md:py-8 min-w-0 overflow-x-hidden supports-[overflow:clip]:overflow-x-clip" key={language}>
      <ReadingProgress />
      {/* Breadcrumbs */}
      <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] md:text-xs font-bold text-gray-500 mb-4 md:mb-6 overflow-hidden whitespace-nowrap min-w-0">
        <button onClick={handleBackToHome} className="hover:text-red-600 transition-colors cursor-pointer flex items-center gap-1 shrink-0">
          <ArrowLeft className="w-3 md:w-3.5 h-3 md:h-3.5" /> {t('home') || (language === 'mr' ? 'मुख्यपृष्ठ' : language === 'hi' ? 'होम' : 'Home')}
        </button>
        <span className="shrink-0 text-gray-400">&gt;</span>
        <button onClick={() => { if (setCurrentView) setCurrentView('news') }} className="hover:text-red-600 transition-colors cursor-pointer shrink-0">
          {t('news') || (language === 'mr' ? 'बातम्या' : language === 'hi' ? 'समाचार' : 'News')}
        </button>
        <span className="shrink-0 text-gray-400">&gt;</span>
        <button className="hover:text-red-600 transition-colors cursor-pointer shrink-0">
          {category}
        </button>
        <span className="shrink-0 text-gray-400">&gt;</span>
        <span className="text-gray-900 truncate min-w-0 flex-1">{title}</span>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 lg:gap-12 w-full min-w-0">
        {/* Main Article Content */}
        <article className="lg:col-span-8 space-y-5 sm:space-y-6 select-none w-full min-w-0 overflow-hidden" onContextMenu={(e) => e.preventDefault()}>
          {/* Header Section */}
          <div className="space-y-4 sm:space-y-5 w-full min-w-0">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <Badge className="bg-red-600 hover:bg-red-700 text-white px-3.5 py-1 font-bold uppercase text-[11px] border-none rounded-full shrink-0 shadow-sm">
                {category}
              </Badge>
              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                <div className="flex bg-gray-100 rounded-full p-0.5 sm:p-1 border border-gray-200">
                  <button
                    onClick={() => setFontSizeLevel('sm')}
                    className={`px-2.5 sm:px-3 py-1 text-xs font-bold rounded-full transition-all ${fontSizeLevel === 'sm' ? 'bg-white text-black shadow-sm' : 'text-gray-600 hover:text-black'}`}
                    title="Small Font"
                  >
                    A-
                  </button>
                  <button
                    onClick={() => setFontSizeLevel('base')}
                    className={`px-2.5 sm:px-3 py-1 text-xs font-bold rounded-full transition-all ${fontSizeLevel === 'base' ? 'bg-white text-black shadow-sm' : 'text-gray-600 hover:text-black'}`}
                    title="Standard Font"
                  >
                    A
                  </button>
                  <button
                    onClick={() => setFontSizeLevel('lg')}
                    className={`px-2.5 sm:px-3 py-1 text-xs font-bold rounded-full transition-all ${fontSizeLevel === 'lg' ? 'bg-white text-black shadow-sm' : 'text-gray-600 hover:text-black'}`}
                    title="Large Font"
                  >
                    A+
                  </button>
                </div>
                <button className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-gray-600 hover:text-black bg-gray-100 rounded-full border border-gray-200 transition-all">
                  <Bookmark className="w-3.5 h-3.5" /> {t('save') || (language === 'mr' ? 'जतन करा' : language === 'hi' ? 'सुरक्षित करें' : 'Save')}
                </button>
              </div>
            </div>

            <h1 className="text-xl sm:text-2xl md:text-3xl lg:text-[38px] font-black text-gray-900 leading-[1.52] sm:leading-[1.48] lg:leading-[1.45] tracking-[0.004em] [text-wrap:wrap] break-words [overflow-wrap:anywhere] w-full">
              {title}
            </h1>

            {summary && (
              <p className="text-sm sm:text-base md:text-lg font-medium text-gray-600 leading-[1.6] break-words [overflow-wrap:anywhere] w-full">
                {stripMarkdown(summary)}
              </p>
            )}
          </div>

          {/* Author & Meta */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4 sm:py-5 border-y border-gray-200 w-full min-w-0">
            <div className="flex flex-wrap items-center gap-3 sm:gap-5 text-[11px] font-bold text-gray-500 min-w-0">
              {(article.authorName || article.author?.name) && (
                <div className="flex items-center gap-2 shrink-0">
                  <div className="w-8 h-8 rounded-full bg-red-600 flex items-center justify-center text-white font-black text-sm shrink-0">
                    {(() => {
                      const name = article.authorName || article.author?.name
                      return (name === 'Pune Majha News' ? 'StarNews Admin' : name)?.charAt(0)
                    })()}
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="text-gray-900 text-xs font-bold">
                      {(article.authorName || article.author?.name) === 'Pune Majha News' ? 'StarNews Admin' : (article.authorName || article.author?.name)}
                    </span>
                    <svg className="w-3.5 h-3.5 text-blue-500 shrink-0" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10 10-4.5 10-10S17.5 2 12 2zm-1.9 14.7L6 12.6l1.5-1.5 2.6 2.6 6.4-6.4 1.5 1.5-7.9 7.9z" />
                    </svg>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 sm:gap-4 border-l border-gray-300 pl-3 sm:pl-4 min-w-0">
                <span className="flex items-center gap-1.5 shrink-0">
                  <Clock className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                  {formatDate(article.publishedAt || article.createdAt)}
                </span>
                <span className="flex items-center gap-1.5 shrink-0">
                  <Clock className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                  {language === 'mr' ? '५ मिनिट वाचन' : language === 'hi' ? '५ मिनट पढ़ें' : '5 min read'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 pt-1 sm:pt-0">
              <span className="text-[11px] font-bold text-gray-500 mr-1">
                {language === 'mr' ? 'शेअर करा:' : language === 'hi' ? 'शेयर करें:' : 'Share:'}
              </span>
              <button type="button" aria-label="Share on Facebook" onClick={() => shareArticle(article, 'facebook')} className="w-9 h-9 sm:w-8 sm:h-8 rounded-full bg-[#1877F2] text-white flex items-center justify-center hover:opacity-85 active:scale-95 transition"><Facebook className="w-4 h-4" /></button>
              <button type="button" aria-label="Share on X" onClick={() => shareArticle(article, 'x')} className="w-9 h-9 sm:w-8 sm:h-8 rounded-full bg-black text-white flex items-center justify-center hover:opacity-85 active:scale-95 transition">
                <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>
              </button>
              <button type="button" aria-label="Share on WhatsApp" onClick={() => shareArticle(article, 'whatsapp')} className="w-9 h-9 sm:w-8 sm:h-8 rounded-full bg-[#25D366] text-white flex items-center justify-center hover:opacity-85 active:scale-95 transition">
                <MessageCircle className="w-4 h-4" />
              </button>
              <button type="button" aria-label="Share" onClick={() => shareArticle(article, 'native')} className="w-9 h-9 sm:w-8 sm:h-8 rounded-full bg-gray-600 text-white flex items-center justify-center hover:opacity-85 active:scale-95 transition">
                <Share2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Article Top AdSense Banner */}
          <AdSenseUnit
            slotKey="articleTop"
            className="mb-2"
            label={language === 'mr' ? 'जाहिरात' : language === 'hi' ? 'विज्ञापन' : 'Advertisement'}
          />

          {/* Visual Content: Video or Image */}
          {(() => {
            if (hasTopVideo) {
              return (
                <div className="space-y-4 w-full min-w-0">
                  {ytVideoId && (
                    <div className="relative w-full max-w-full rounded-xl overflow-hidden shadow-sm min-w-0" style={{ paddingTop: '56.25%' }}>
                      <iframe
                        src={`https://www.youtube-nocookie.com/embed/${ytVideoId}?autoplay=1&mute=1&loop=1&playlist=${ytVideoId}&rel=0`}
                        className="absolute top-0 left-0 w-full h-full"
                        frameBorder="0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        referrerPolicy="strict-origin-when-cross-origin"
                        allowFullScreen
                      ></iframe>
                    </div>
                  )}
                  {fbEmbedUrl && (
                    <div
                      className={
                        fbVideoMeta?.isPortrait
                          ? 'relative w-full max-w-[360px] mx-auto rounded-xl overflow-hidden shadow-sm bg-gray-950'
                          : 'relative w-full rounded-xl overflow-hidden shadow-sm bg-gray-950'
                      }
                      style={{ aspectRatio: String(fbVideoMeta?.aspectRatio || '16 / 9') }}
                    >
                      <iframe
                        src={fbEmbedUrl}
                        title={title ? `${title} - Facebook video` : 'Facebook video'}
                        className="absolute inset-0 w-full h-full border-0"
                        style={{ border: 'none', overflow: 'hidden' }}
                        scrolling="no"
                        frameBorder="0"
                        allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
                        allowFullScreen
                      />
                    </div>
                  )}
                </div>
              )
            }
            const heroImage =
              activeArticle.mainImage ||
              activeArticle.thumbnailUrl ||
              activeArticle.thumbnails?.[0] ||
              activeArticle.images?.find((u) => u && !u.includes('transparent.gif'))
            if (!heroImage) return null
            return (
              <div className="relative aspect-video rounded-xl overflow-hidden shadow-sm border border-gray-100 bg-[#0f111a] w-full max-w-full min-w-0">
                {/* Blurred copy fills the frame; the real photo is shown whole (portrait photos are not cut) */}
                <FittedNewsImage
                  src={proxyImageUrl(heroImage)}
                  alt={title}
                  sizes="(max-width: 1024px) 100vw, 840px"
                  backdropClassName="blur-2xl"
                  priority
                  onError={fallbackToPlaceholder}
                />
                <div className="absolute top-3 right-3 sm:top-4 sm:right-4 z-10 bg-red-600 text-white text-[9px] font-black tracking-widest px-2.5 py-0.5 rounded shadow-sm">
                  FILE PHOTO
                </div>
              </div>
            )
          })()}

          {/* Article Body with Inline Gallery Images */}
          <div className={`text-gray-800 leading-relaxed space-y-4 pb-6 break-words [overflow-wrap:anywhere] article-prose-content w-full min-w-0 ${fontSizeLevel === 'sm' ? 'text-sm sm:text-base' : fontSizeLevel === 'lg' ? 'text-lg sm:text-xl' : 'text-base sm:text-lg'
            }`}>
            {(() => {
              const rawGallery = Array.isArray(activeArticle.galleryImages) ? activeArticle.galleryImages : []
              const rawThumbs = Array.isArray(activeArticle.thumbnails) ? activeArticle.thumbnails : []
              const rawImages = Array.isArray(activeArticle.images) ? activeArticle.images : []

              // Include thumbnails when uploaded as gallery (2+ items or distinct from card thumbnail) or when video takes the top slot
              const extraThumbs = (hasTopVideo || rawThumbs.length > 1 || (rawThumbs.length === 1 && rawThumbs[0] !== activeArticle.thumbnailUrl))
                ? rawThumbs
                : []

              // If a YouTube or Facebook video occupies the top hero slot, keep mainImage visible inside the article body
              const candidateImgs = [
                ...(hasTopVideo && activeArticle.mainImage ? [activeArticle.mainImage] : []),
                ...rawGallery,
                ...extraThumbs,
                ...rawImages,
              ]

              const galleryImgs = candidateImgs.filter(
                (img, i, arr) =>
                  img &&
                  typeof img === 'string' &&
                  !img.includes('transparent.gif') &&
                  (hasTopVideo || img !== activeArticle.mainImage) &&
                  arr.indexOf(img) === i
              )

              if (galleryImgs.length === 0) {
                const bodyParts = content ? content.split(/(<\/p>)/i) : ['']
                const bodyParagraphs = []
                for (let i = 0; i < bodyParts.length; i += 2) {
                  const chunk = bodyParts[i] + (bodyParts[i + 1] || '')
                  if (chunk.trim()) bodyParagraphs.push(chunk)
                }
                if (isAdSenseSlotActive(adsenseSettings, 'articleInArticle') && bodyParagraphs.length >= 2) {
                  const splitAt = Math.min(2, Math.floor(bodyParagraphs.length / 2) || 1)
                  const headHtml = bodyParagraphs.slice(0, splitAt).join('')
                  const tailHtml = bodyParagraphs.slice(splitAt).join('')
                  return (
                    <>
                      <div
                        className="space-y-3 article-prose-content break-words [overflow-wrap:anywhere] w-full min-w-0"
                        dangerouslySetInnerHTML={{ __html: sanitizeHtml(headHtml) }}
                      />
                      <AdSenseUnit
                        slotKey="articleInArticle"
                        className="my-5"
                        label={language === 'mr' ? 'जाहिरात' : language === 'hi' ? 'विज्ञापन' : 'Advertisement'}
                      />
                      {tailHtml && (
                        <div
                          className="space-y-3 article-prose-content break-words [overflow-wrap:anywhere] w-full min-w-0"
                          dangerouslySetInnerHTML={{ __html: sanitizeHtml(tailHtml) }}
                        />
                      )}
                    </>
                  )
                }
                return (
                  <div
                    className="space-y-3 article-prose-content break-words [overflow-wrap:anywhere] w-full min-w-0"
                    dangerouslySetInnerHTML={{ __html: sanitizeHtml(content) }}
                  />
                )
              }

              const parts = content ? content.split(/(<\/p>)/i) : ['']
              const paragraphs = []
              for (let i = 0; i < parts.length; i += 2) {
                const text = parts[i] + (parts[i + 1] || '')
                if (text.trim()) paragraphs.push(text)
              }

              if (paragraphs.length <= 1) {
                return (
                  <>
                    <div
                      className="space-y-3 article-prose-content break-words [overflow-wrap:anywhere] w-full min-w-0"
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(content) }}
                    />
                    <div className="my-6 sm:my-8 space-y-6 w-full min-w-0">
                      {galleryImgs.map((img, idx) => (
                        <div key={idx} className="relative w-full max-w-full rounded-xl overflow-hidden shadow-sm bg-[#0f111a]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={proxyImageUrl(img)} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-55 brightness-75 pointer-events-none" onError={fallbackToPlaceholder} />
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={proxyImageUrl(img)} alt={`${title} - Image ${idx + 2}`} loading="lazy" className="relative z-[1] block w-full h-auto max-h-[80vh] object-contain mx-auto" onError={fallbackToPlaceholder} />
                        </div>
                      ))}
                    </div>
                  </>
                )
              }

              const insertAfterIdx = Math.min(1, paragraphs.length - 1)
              const firstPart = paragraphs.slice(0, insertAfterIdx + 1).join('')
              const secondPart = paragraphs.slice(insertAfterIdx + 1).join('')

              return (
                <>
                  <div
                    className="space-y-3 article-prose-content break-words [overflow-wrap:anywhere] w-full min-w-0"
                    dangerouslySetInnerHTML={{ __html: sanitizeHtml(firstPart) }}
                  />
                  <div className="my-6 sm:my-8 space-y-6 w-full min-w-0">
                    {galleryImgs.map((img, idx) => (
                      <div key={idx} className="w-full max-w-full rounded-xl overflow-hidden shadow-sm bg-gray-100">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={proxyImageUrl(img)} alt={`${title} - Image ${idx + 2}`} loading="lazy" className="block w-full h-auto max-h-[80vh] object-contain mx-auto" onError={fallbackToPlaceholder} />
                      </div>
                    ))}
                  </div>
                  <AdSenseUnit
                    slotKey="articleInArticle"
                    className="my-5"
                    label={language === 'mr' ? 'जाहिरात' : language === 'hi' ? 'विज्ञापन' : 'Advertisement'}
                  />
                  {secondPart && (
                    <div
                      className="space-y-3 article-prose-content break-words [overflow-wrap:anywhere] w-full min-w-0"
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(secondPart) }}
                    />
                  )}
                </>
              )
            })()}
          </div>

          {/* Banner ad after the article text (AdSense slot or custom banner fallback) */}
          {isAdSenseSlotActive(adsenseSettings, 'articleBottom') ? (
            <AdSenseUnit
              slotKey="articleBottom"
              className="my-4"
              label={language === 'mr' ? 'जाहिरात' : language === 'hi' ? 'विज्ञापन' : 'Advertisement'}
            />
          ) : (
            articleAdSettings?.banner?.enabled && articleAdSettings.banner.imageUrl && (
              <a href={articleAdSettings.banner.linkUrl || '#'} target="_blank" rel="noopener noreferrer" className="relative block w-full rounded-2xl overflow-hidden bg-[#0f111a] shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={proxyImageUrl(articleAdSettings.banner.imageUrl)} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-50" />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={proxyImageUrl(articleAdSettings.banner.imageUrl)} alt={articleAdSettings.banner.title || 'Advertisement'} className="relative block w-full h-auto max-h-[420px] object-contain mx-auto" />
                <span className="absolute top-2 right-2 bg-black/60 text-white text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded">Ad</span>
              </a>
            )
          )}

          {/* Tags intentionally hidden on public article pages */}

          {/* Author Box */}
          <div className="bg-gray-50 rounded-2xl p-4 sm:p-6 border border-gray-100 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 sm:gap-6 my-6 sm:my-8 w-full min-w-0 overflow-hidden">
            <div className="flex items-center gap-4 min-w-0">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-red-600 flex items-center justify-center text-white font-black text-xl sm:text-2xl shadow-sm shrink-0">
                {(authorDisplayName(activeArticle) || 'S').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h4 className="font-bold text-gray-900 text-base sm:text-lg truncate">{authorDisplayName(activeArticle)}</h4>
                  <svg className="w-4 h-4 text-blue-500 shrink-0" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10 10-4.5 10-10S17.5 2 12 2zm-1.9 14.7L6 12.6l1.5-1.5 2.6 2.6 6.4-6.4 1.5 1.5-7.9 7.9z" />
                  </svg>
                </div>
                <p className="text-xs sm:text-sm text-gray-500 font-medium">
                  {language === 'mr' ? 'वृत्त कक्ष' : language === 'hi' ? 'समाचार कक्ष' : 'News Desk'}
                </p>
              </div>
            </div>

            <div className="flex flex-col items-start md:items-end gap-2.5 shrink-0 w-full md:w-auto">
              <div className="flex items-center gap-2">
                <button className="w-8 h-8 rounded-full border border-gray-300 text-gray-500 flex items-center justify-center hover:bg-gray-100 transition-colors"><Facebook className="w-4 h-4" /></button>
                <button className="w-8 h-8 rounded-full border border-gray-300 text-gray-500 flex items-center justify-center hover:bg-gray-100 transition-colors">
                  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>
                </button>
                <button className="w-8 h-8 rounded-full border border-gray-300 text-gray-500 flex items-center justify-center hover:bg-gray-100 transition-colors">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33 2.78 2.78 0 0 0 1.94 2c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-2 29 29 0 0 0 .46-5.33 29 29 0 0 0-.46-5.33z"></path><polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02"></polygon></svg>
                </button>
                <button className="w-8 h-8 rounded-full border border-gray-300 text-gray-500 flex items-center justify-center hover:bg-gray-100 transition-colors"><svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line></svg></button>
              </div>
              <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">
                {language === 'mr' ? 'विश्वासार्ह, निष्पक्ष, जनतेसाठी.' : language === 'hi' ? 'विश्वसनीय, निष्पक्ष, जनता के लिए।' : 'Trusted, Unbiased, For the People.'}
              </p>
            </div>
          </div>

          {/* Prev/Next Articles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 w-full min-w-0">
            <button className="flex items-center gap-3 sm:gap-4 p-3.5 sm:p-4 rounded-2xl border border-gray-200 hover:border-red-600 hover:bg-red-50/50 transition-colors text-left group w-full min-w-0 overflow-hidden">
              <ArrowLeft className="w-5 h-5 text-red-500 group-hover:-translate-x-1 transition-transform shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold text-gray-500 uppercase mb-0.5">
                  {language === 'mr' ? 'मागील बातमी' : language === 'hi' ? 'पिछला समाचार' : 'Previous Article'}
                </p>
                <p className="text-xs sm:text-sm font-medium text-gray-800 line-clamp-2 break-words">
                  {relatedNews[0] ? getLocalizedText(relatedNews[0].title, language) : (language === 'mr' ? 'महाराष्ट्र राजकीय आणि सामाजिक घडामोडी' : language === 'hi' ? 'महाराष्ट्र राजनीतिक और सामाजिक घटनाक्रम' : 'Maharashtra political and social updates')}
                </p>
              </div>
            </button>
            <button className="flex items-center justify-between gap-3 sm:gap-4 p-3.5 sm:p-4 rounded-2xl border border-gray-200 hover:border-red-600 hover:bg-red-50/50 transition-colors text-right group w-full min-w-0 overflow-hidden">
              <div className="min-w-0 flex-1 text-left sm:text-right">
                <p className="text-[11px] font-bold text-gray-500 uppercase mb-0.5">
                  {language === 'mr' ? 'पुढील बातमी' : language === 'hi' ? 'अगला समाचार' : 'Next Article'}
                </p>
                <p className="text-xs sm:text-sm font-medium text-gray-800 line-clamp-2 break-words">
                  {relatedNews[1] ? getLocalizedText(relatedNews[1].title, language) : (language === 'mr' ? 'सर्वोच्च न्यायालयातील ताज्या सुनावण्या' : language === 'hi' ? 'सुप्रीम कोर्ट की ताज़ा सुनवाई' : 'Latest updates from Supreme Court hearings')}
                </p>
              </div>
              <ArrowLeft className="w-5 h-5 text-red-500 rotate-180 group-hover:translate-x-1 transition-transform shrink-0" />
            </button>
          </div>

          {/* Multiplex / Related AdSense Grid */}
          <AdSenseUnit
            slotKey="multiplexMatched"
            className="mt-6"
            label={language === 'mr' ? 'प्रायोजित शिफारसी' : language === 'hi' ? 'प्रायोजित सुझाव' : 'Sponsored'}
          />
        </article>

        {/* Right Sidebar */}
        <aside className="lg:col-span-4 space-y-6 sm:space-y-8 w-full min-w-0 overflow-hidden lg:overflow-visible">
          {/* Related Stories */}
          <div className="w-full min-w-0">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-1 h-5 bg-red-600 rounded-full shrink-0"></div>
              <h3 className="text-base sm:text-lg font-bold text-gray-900 truncate">
                {t('relatedStories')}
              </h3>
              <button onClick={() => setCurrentView('news')} className="ml-auto text-xs font-bold text-blue-600 hover:underline shrink-0">{t('viewAll') || 'View All'} +</button>
            </div>

            <div className="space-y-3 sm:space-y-4 w-full min-w-0">
              {relatedNews.slice(0, 5).map((item) => (
                <div
                  key={item.id}
                  className="flex gap-3 sm:gap-4 group cursor-pointer bg-white p-2 rounded-xl hover:bg-gray-50 transition-colors w-full min-w-0"
                  onClick={() => handleRelatedClick(item)}
                >
                  <div className="relative w-20 sm:w-24 h-16 sm:h-20 shrink-0 rounded-lg overflow-hidden bg-[#0f111a]">
                    <FittedNewsImage
                      src={proxyImageUrl(resolveArticleImage(item))}
                      alt={getLocalizedText(item.title, language)}
                      sizes="96px"
                      onError={fallbackToPlaceholder}
                    />
                  </div>
                  <div className="flex-1 py-0.5 sm:py-1 flex flex-col min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[10px] font-bold text-red-600 truncate">{getTranslatedCategory(item.category, language)}</span>
                      <span className="text-[10px] text-gray-400 shrink-0">{new Date(item.publishedAt || item.createdAt).toLocaleDateString()}</span>
                    </div>
                    <h4 className="font-bold text-xs sm:text-sm text-gray-900 group-hover:text-red-600 transition-colors line-clamp-2 leading-[1.45] break-words">
                      {getLocalizedText(item.title, language)}
                    </h4>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Trending Now */}
          <div className="bg-gray-50 rounded-2xl p-4 sm:p-6 border border-gray-100 w-full min-w-0">
            <div className="flex items-center gap-2 mb-4 sm:mb-6">
              <svg className="w-5 h-5 text-red-600 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"></polyline><polyline points="17 6 23 6 23 12"></polyline></svg>
              <h3 className="text-base sm:text-lg font-bold text-gray-900 truncate">
                {t('trending') || (language === 'mr' ? 'सध्या ट्रेंडिंग' : language === 'hi' ? 'ट्रेंडिंग समाचार' : 'Trending Now')}
              </h3>
            </div>

            <div className="space-y-4 sm:space-y-5 w-full min-w-0">
              {sidebarLatest.slice(0, 5).map((newsItem, idx) => (
                <div
                  key={newsItem.id}
                  className="flex gap-3 sm:gap-4 items-center group cursor-pointer w-full min-w-0"
                  onClick={() => handleRelatedClick(newsItem)}
                >
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white text-gray-400 font-bold text-xs sm:text-sm flex items-center justify-center shrink-0 border border-gray-200">
                    {idx + 1}
                  </div>
                  <div className="relative w-14 sm:w-16 h-10 sm:h-12 shrink-0 rounded-md overflow-hidden bg-[#0f111a]">
                    <FittedNewsImage
                      src={proxyImageUrl(resolveArticleImage(newsItem))}
                      alt=""
                      sizes="64px"
                      onError={fallbackToPlaceholder}
                    />
                  </div>
                  <p className="font-bold text-xs sm:text-sm text-gray-900 group-hover:text-red-600 transition-colors line-clamp-2 leading-[1.45] break-words flex-1 min-w-0">
                    {getLocalizedText(newsItem.title, language)}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Sticky block: stays in view while the reader scrolls the article,
              so the right side never looks empty (sidebar ad + newsletter). */}
          <div className="lg:sticky lg:top-24 space-y-6">
            {isAdSenseSlotActive(adsenseSettings, 'articleSidebarSticky') ? (
              <AdSenseUnit
                slotKey="articleSidebarSticky"
                label={language === 'mr' ? 'जाहिरात' : language === 'hi' ? 'विज्ञापन' : 'Advertisement'}
              />
            ) : (
              articleAdSettings?.sticky?.enabled && articleAdSettings.sticky.imageUrl && (
                <a href={articleAdSettings.sticky.linkUrl || '#'} target="_blank" rel="noopener noreferrer" className="relative block rounded-2xl overflow-hidden bg-[#0f111a] shadow-md">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={proxyImageUrl(articleAdSettings.sticky.imageUrl)} alt="" aria-hidden="true" className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-50" />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={proxyImageUrl(articleAdSettings.sticky.imageUrl)} alt={articleAdSettings.sticky.title || 'Advertisement'} className="relative block w-full h-auto max-h-[50vh] object-contain mx-auto" />
                  <span className="absolute top-2 right-2 bg-black/60 text-white text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded">Ad</span>
                </a>
              )
            )}
            {/* Newsletter / Stay Informed */}
            <div className="bg-red-600 rounded-2xl p-6 sm:p-8 relative overflow-hidden text-white shadow-xl w-full min-w-0">
              <div className="relative z-10 w-full min-w-0">
                <h3 className="text-xl sm:text-2xl font-black leading-tight mb-2 break-words">
                  {language === 'mr' ? <>स्टार न्यूजसह<br />माहितीपूर्ण राहा</> : language === 'hi' ? <>स्टार न्यूज़ के साथ<br />अपडेट रहें</> : <>Stay Informed<br />with StarNews</>}
                </h3>
                <p className="text-red-100 text-xs sm:text-sm mb-5 sm:mb-6 leading-relaxed">
                  {language === 'mr' ? 'ताज्या बातम्या, ब्रेकिंग अपडेट्स आणि प्रमुख घडामोडी थेट मिळवा.' : language === 'hi' ? 'ताज़ा ख़बरें, ब्रेकिंग अपडेट्स और शीर्ष कहानियां सीधे प्राप्त करें।' : 'Get the latest news, breaking updates and top stories delivered to you.'}
                </p>

                <form className="flex flex-col gap-3 w-full" onSubmit={(e) => e.preventDefault()}>
                  <input
                    type="email"
                    placeholder={language === 'mr' ? 'तुमचा ईमेल प्रविष्ट करा' : language === 'hi' ? 'अपना ईमेल दर्ज करें' : 'Enter your email'}
                    className="w-full px-4 py-3 rounded-xl text-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-red-400"
                  />
                  <Button className="w-full bg-red-700 hover:bg-red-800 text-white font-bold py-3 rounded-xl transition-colors">
                    {language === 'mr' ? 'सदस्यता घ्या' : language === 'hi' ? 'सब्सक्राइब करें' : 'Subscribe'}
                  </Button>
                </form>
              </div>

              <div className="absolute top-4 right-4 opacity-20 transform rotate-45 pointer-events-none">
                <svg className="w-16 h-16 text-white" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                </svg>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}

export default NewsDetailPage
