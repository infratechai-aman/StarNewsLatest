'use client'

import RichTextEditor from '@/components/RichTextEditor'
import { useState, useEffect, useRef } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import {
  Radio, Newspaper, LogOut, Edit, Trash2, Clock, X, MessageSquare,
  AlertTriangle, Check, FileText, Upload, File, Search, Bell,
  ChevronDown, ChevronRight, Lock, ArrowRight, Zap, BarChart2,
  HelpCircle, ExternalLink, User, ShieldCheck, Eye, Sparkles, Send,
  RefreshCw, Youtube, Camera, EyeOff, Loader2
} from 'lucide-react'
import DOMPurify from 'dompurify'
import { formatArticleHtml } from '@/lib/articleFormat'
import { useToast } from '@/hooks/use-toast'
import { INDIAN_CITIES_SORTED } from '@/lib/indianCities'
import { auth, getFreshToken, authenticatedFetch } from '@/lib/api'
import {
  compressImage,
  validateProfileImageFile,
  computeProfileCropRect,
  cropAndCompressProfileImage,
  formatFileSize,
  PROFILE_IMAGE_MAX_UPLOAD_MB,
  PROFILE_IMAGE_MAX_OUTPUT_KB,
} from '@/lib/imageCompress'
import { proxyImageUrl } from '@/lib/imageProxy'
import { localizeArticleFields, getAuthoredText } from '@/lib/translation'
import { normalizeFacebookVideoUrl } from '@/lib/facebook'
import {
  resolveArticleThumbnail,
  resolveArticleYoutubeUrl,
  resolveArticleFacebookUrl,
  extractInlineImageFromContent,
  extractInlineYoutubeUrl,
  extractInlineFacebookUrl,
  hydrateInlineMediaLinks,
} from '@/lib/articleMedia'

const extractReporterText = (v, preferredLang = null) => getAuthoredText(v, preferredLang)

const createEmptyNewsForm = (authorName = '') => ({
  title: '',
  content: '',
  categoryId: 'City News',
  city: '',
  mainImage: '',
  secondImage: '',
  youtubeUrl: '',
  facebookUrl: '',
  thumbnailUrl: '',
  metaDescription: '',
  tags: '',
  featured: false,
  showOnHome: true,
  authorName: authorName || '',
  sourceLanguage: 'auto',
})

const ReporterDashboard = ({ user, onLogout, onUserUpdated, setCurrentView }) => {
  const { toast } = useToast()
  const [profileUser, setProfileUser] = useState(user)
  const [activeTab, setActiveTab] = useState('submit-news')
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [avatarSizeNote, setAvatarSizeNote] = useState('')
  const [cropModal, setCropModal] = useState(null) // { file, objectUrl, naturalWidth, naturalHeight, zoom, offsetX, offsetY }
  const cropDragRef = useRef(null)
  const mainRef = useRef(null)
  const headerMenusRef = useRef(null)
  const [passwordForm, setPasswordForm] = useState({
    oldPassword: '',
    newPassword: '',
    confirmPassword: ''
  })
  const [showPasswords, setShowPasswords] = useState({ old: false, next: false, confirm: false })
  const [passwordLoading, setPasswordLoading] = useState(false)
  const [passwordFeedback, setPasswordFeedback] = useState({ type: '', message: '' })

  useEffect(() => {
    setProfileUser(user)
  }, [user])

  const activeUser = profileUser || user
  const [myNews, setMyNews] = useState([])
  const [myPapers, setMyPapers] = useState([])
  const [initialLoading, setInitialLoading] = useState(true)
  const [submittingNews, setSubmittingNews] = useState(false)
  const [selectedSubmission, setSelectedSubmission] = useState(null)
  const [editingNewsItem, setEditingNewsItem] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)

  const switchTab = (nextTab) => {
    setActiveTab(nextTab)
    setProfileDropdownOpen(false)
    setNotificationsOpen(false)
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
    if (mainRef.current?.scrollTo) {
      mainRef.current.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  const handleGoToWebsite = () => {
    setProfileDropdownOpen(false)
    setNotificationsOpen(false)
    if (setCurrentView) {
      setCurrentView('home')
    } else if (typeof window !== 'undefined') {
      window.location.href = '/'
    }
  }

  useEffect(() => {
    const handleOutside = (e) => {
      if (headerMenusRef.current && !headerMenusRef.current.contains(e.target)) {
        setProfileDropdownOpen(false)
        setNotificationsOpen(false)
      }
    }
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setProfileDropdownOpen(false)
        setNotificationsOpen(false)
      }
    }
    document.addEventListener('pointerdown', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('pointerdown', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [])

  // Refreshing states for individual buttons
  const [refreshingNews, setRefreshingNews] = useState(false)
  const [refreshingTicker, setRefreshingTicker] = useState(false)
  const [refreshingPapers, setRefreshingPapers] = useState(false)
  const [refreshingAll, setRefreshingAll] = useState(false)

  // Breaking Ticker State — per-reporter isolated
  const [ticker, setTicker] = useState(null)
  const [myTickerRequests, setMyTickerRequests] = useState([])
  const [pendingTickerRequest, setPendingTickerRequest] = useState(null)
  const [tickerText, setTickerText] = useState('')
  const [isEditingTicker, setIsEditingTicker] = useState(false)
  const [savingTicker, setSavingTicker] = useState(false)
  const [tickerSaved, setTickerSaved] = useState(false)
  const [tickerSuccessMsg, setTickerSuccessMsg] = useState('')

  // E-Newspaper State
  const [paperFormData, setPaperFormData] = useState({
    title: '',
    editionDate: '',
    thumbnailUrl: '',
    description: ''
  })
  const [pdfFile, setPdfFile] = useState(null)
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState(null)
  const [uploadingPdf, setUploadingPdf] = useState(false)
  const [savingPaper, setSavingPaper] = useState(false)
  const [paperSaved, setPaperSaved] = useState(false)
  const [confirmDeletePaperId, setConfirmDeletePaperId] = useState(null)
  const fileInputRef = useRef(null)

  // News form - matching Admin form exactly
  const [newsFormData, setNewsFormData] = useState(() => createEmptyNewsForm(''))

  const reporterIdDisplay = user?.id ? `REP-${String(user.id).slice(0, 4).toUpperCase()}` : 'REP-1023'

  const fetchTicker = async (isManual = false) => {
    if (isManual) setRefreshingTicker(true)
    try {
      const res = await authenticatedFetch(`/api/reporter/breaking-ticker?_t=${Date.now()}`, { cache: 'no-store' })
      const data = await res.json()
      if (res.ok) {
        setTicker(data.liveTicker || null)
        setMyTickerRequests(data.myRequests || [])
        setPendingTickerRequest(data.pendingRequest || null)
        if (!tickerText) {
          const preload = data.pendingRequest?.proposedTickerText || data.liveTicker?.text || ''
          setTickerText(preload)
        }
        if (isManual) {
          toast({ title: 'Ticker Refreshed', description: 'Latest live ticker and request status loaded.' })
        }
      } else {
        console.error('Ticker fetch error:', res.status, data)
      }
    } catch (err) {
      console.error('Failed to fetch ticker:', err)
      if (isManual) {
        toast({ title: 'Error', description: 'Failed to refresh ticker.', variant: 'destructive' })
      }
    } finally {
      if (isManual) setRefreshingTicker(false)
    }
  }

  const fetchMyNews = async (isManual = false) => {
    if (isManual) setRefreshingNews(true)
    try {
      const res = await authenticatedFetch(`/api/reporter/news?_t=${Date.now()}`, { cache: 'no-store' })
      const data = await res.json()
      if (res.ok) {
        setMyNews(data.articles || [])
        if (isManual) {
          toast({ title: 'Submissions Refreshed', description: 'Your submitted articles list is up to date.' })
        }
      } else {
        console.error('News fetch error:', res.status, data)
      }
    } catch (err) {
      console.error('Failed to fetch news:', err)
      if (isManual) {
        toast({ title: 'Error', description: 'Failed to refresh articles.', variant: 'destructive' })
      }
    } finally {
      if (isManual) setRefreshingNews(false)
    }
  }

  const fetchMyPapers = async (isManual = false) => {
    if (isManual) setRefreshingPapers(true)
    try {
      const res = await authenticatedFetch(`/api/reporter/enewspaper?_t=${Date.now()}`, { cache: 'no-store' })
      const data = await res.json()
      if (res.ok) {
        setMyPapers(data.papers || [])
        if (isManual) {
          toast({ title: 'E-Newspapers Refreshed', description: 'Your published editions are up to date.' })
        }
      } else {
        console.error('E-newspaper fetch error:', res.status, data)
      }
    } catch (err) {
      console.error('Failed to fetch e-newspapers:', err)
      if (isManual) {
        toast({ title: 'Error', description: 'Failed to refresh e-newspapers.', variant: 'destructive' })
      }
    } finally {
      if (isManual) setRefreshingPapers(false)
    }
  }

  const handleRefreshAll = async () => {
    setRefreshingAll(true)
    try {
      await Promise.all([fetchTicker(false), fetchMyNews(false), fetchMyPapers(false)])
      toast({ title: 'Data Synced', description: 'All submissions, ticker, and editions refreshed.' })
    } catch (err) {
      toast({ title: 'Sync Warning', description: 'Some data may not have refreshed fully.' })
    } finally {
      setRefreshingAll(false)
    }
  }

  useEffect(() => {
    const loadData = async () => {
      setInitialLoading(true)
      await Promise.all([fetchTicker(), fetchMyNews(), fetchMyPapers()])
      setInitialLoading(false)
    }
    loadData()
  }, [])

  // Auto populate author name if empty
  useEffect(() => {
    if (user?.name && !newsFormData.authorName) {
      setNewsFormData(prev => ({ ...prev, authorName: user.name }))
    }
  }, [user])

  const handleSaveTicker = async (e) => {
    if (e) e.preventDefault()
    if (!tickerText.trim()) {
      toast({ title: 'Headline Required', description: 'Please enter a breaking news headline.', variant: 'destructive' })
      return
    }
    if (pendingTickerRequest && typeof window !== 'undefined' && typeof window.confirm === 'function') {
      if (!window.confirm('You already have a pending submission awaiting admin approval. Submit a new one anyway?')) return
    }
    setSavingTicker(true)
    try {
      const res = await authenticatedFetch('/api/reporter/breaking-ticker', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: tickerText.trim() })
      })
      const data = await res.json()
      if (res.ok && data.success) {
        await fetchTicker()
        setIsEditingTicker(false)
        setTickerSaved(true)
        const successMsg = (user?.role === 'super_admin')
          ? 'Breaking ticker published live!'
          : 'Your headline has been submitted for Admin approval!'
        setTickerSuccessMsg(successMsg)
        toast({ title: 'Ticker Submitted', description: successMsg })
        setTimeout(() => { setTickerSaved(false); setTickerSuccessMsg('') }, 5000)
        setTickerText('')
      } else {
        toast({ title: 'Failed to submit headline', description: data.error || 'Unknown error', variant: 'destructive' })
      }
    } catch (err) {
      toast({ title: 'Failed to save ticker', description: err.message, variant: 'destructive' })
    } finally {
      setSavingTicker(false)
    }
  }

  const handleSubmitNews = async (e) => {
    e.preventDefault()
    const plainContent = (newsFormData.content || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim()
    const hasEmbeddedMedia = /<(img|figure|iframe)\b/i.test(newsFormData.content || '')
    if (!newsFormData.title.trim() || (!plainContent && !hasEmbeddedMedia) || !newsFormData.categoryId) {
      toast({ title: 'Missing required fields', description: 'Please fill in Title, Category and Article Content.', variant: 'destructive' })
      return
    }
    if (newsFormData.facebookUrl?.trim() && !normalizeFacebookVideoUrl(newsFormData.facebookUrl)) {
      toast({ title: 'Invalid Facebook Video URL', description: 'Enter a valid facebook.com (/videos/, /watch, /reel/, /share/) or fb.watch URL.', variant: 'destructive' })
      return
    }

    setSubmittingNews(true)
    try {
      const url = editingNewsItem ? `/api/reporter/news/${editingNewsItem.id}` : '/api/reporter/news'
      const method = editingNewsItem ? 'PUT' : 'POST'

      const uploadIfNeeded = async (imageStr) => {
        const trimmed = typeof imageStr === 'string' ? imageStr.trim() : ''
        if (!trimmed || !trimmed.startsWith('data:image')) return trimmed

        try {
          const sizeInBytes = (trimmed.length * 3) / 4
          if (sizeInBytes > 4.5 * 1024 * 1024) {
            throw new Error("Image too large (max 4.5MB). Please use a smaller image.")
          }

          const base64Part = trimmed.split(',')[1]
          const mimeStr = trimmed.split(',')[0].split(':')[1].split(';')[0]
          const byteChars = atob(base64Part)
          const byteNums = new Array(byteChars.length)
          for (let i = 0; i < byteChars.length; i++) byteNums[i] = byteChars.charCodeAt(i)
          const byteArray = new Uint8Array(byteNums)
          const blob = new Blob([byteArray], { type: mimeStr })

          const formData = new FormData()
          formData.append('file', blob, `image.${mimeStr.split('/')[1]}`)

          const uploadRes = await authenticatedFetch('/api/upload', {
            method: 'POST',
            body: formData
          })

          if (uploadRes.ok) {
            const uploadData = await uploadRes.json()
            return uploadData.url
          } else {
            const errData = await uploadRes.json().catch(() => ({}))
            throw new Error(errData.error || `Upload failed with status ${uploadRes.status}`)
          }
        } catch (err) {
          console.error('Image Upload Error:', err.message)
          throw err
        }
      }

      const [mainImageUrl, secondImageUrl, thumbnailUrl, localized] = await Promise.all([
        uploadIfNeeded(newsFormData.mainImage),
        uploadIfNeeded(newsFormData.secondImage),
        uploadIfNeeded(newsFormData.thumbnailUrl),
        localizeArticleFields({
          title: newsFormData.title,
          content: newsFormData.content,
          metaDescription: newsFormData.metaDescription?.trim() ? newsFormData.metaDescription : '',
          existing: editingNewsItem,
          sourceLanguage: newsFormData.sourceLanguage || 'auto',
        })
      ])

      const extraGallery = Array.isArray(editingNewsItem?.galleryImages)
        ? editingNewsItem.galleryImages.slice(1).filter(Boolean)
        : []
      const resolvedMainImage =
        mainImageUrl ||
        secondImageUrl ||
        thumbnailUrl ||
        extractInlineImageFromContent(localized.content) ||
        ''
      const resolvedYtUrl = (newsFormData.youtubeUrl || '').trim() || extractInlineYoutubeUrl(localized.content)
      const resolvedFbUrl =
        (newsFormData.facebookUrl?.trim() ? (normalizeFacebookVideoUrl(newsFormData.facebookUrl) || '') : '') ||
        extractInlineFacebookUrl(localized.content)
      const resolvedThumb = thumbnailUrl || resolvedMainImage
      const payload = {
        title: localized.title,
        content: localized.content,
        sourceLanguage: localized.sourceLanguage,
        categoryId: newsFormData.categoryId,
        category: newsFormData.categoryId,
        city: newsFormData.city,
        mainImage: resolvedMainImage,
        galleryImages: secondImageUrl ? [secondImageUrl, ...extraGallery.filter((u) => u !== secondImageUrl)] : extraGallery,
        youtubeUrl: resolvedYtUrl,
        videoUrl: resolvedYtUrl,
        facebookUrl: resolvedFbUrl,
        thumbnailUrl: resolvedThumb,
        thumbnails: (editingNewsItem?.thumbnails?.length > 1 && !thumbnailUrl) ? editingNewsItem.thumbnails : (resolvedThumb ? [resolvedThumb] : []),
        metaDescription: localized.metaDescription,
        tags: newsFormData.tags ? newsFormData.tags.split(',').map(t => t.trim()).filter(Boolean) : [],
        featured: newsFormData.featured,
        showOnHome: newsFormData.showOnHome,
        authorName: newsFormData.authorName || user?.name || 'Reporter'
      }

      const res = await authenticatedFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      })

      if (res.ok) {
        toast({
          title: editingNewsItem ? 'News updated!' : 'News submitted!',
          description: editingNewsItem ? 'Your changes were saved for editorial review.' : 'Your story has been sent for Admin approval.'
        })
        await fetchMyNews()
        setEditingNewsItem(null)
        setNewsFormData(createEmptyNewsForm(user?.name || ''))
        switchTab('my-news')
      } else {
        const errorData = await res.json().catch(() => ({}))
        toast({ title: 'Submission Failed', description: errorData.error || 'Unknown error', variant: 'destructive' })
      }
    } catch (err) {
      toast({ title: 'Submission Error', description: err.message, variant: 'destructive' })
    } finally {
      setSubmittingNews(false)
    }
  }

  const closeCropModal = () => {
    setCropModal((prev) => {
      if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl)
      return null
    })
    cropDragRef.current = null
  }

  const handleProfilePhotoUpload = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    const check = validateProfileImageFile(file)
    if (!check.valid) {
      toast({ title: 'Invalid profile photo', description: check.error, variant: 'destructive' })
      return
    }

    const objectUrl = URL.createObjectURL(file)
    setCropModal({
      file,
      objectUrl,
      naturalWidth: 0,
      naturalHeight: 0,
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
    })
  }

  const handleConfirmCroppedPhoto = async () => {
    if (!cropModal?.file) return
    const current = cropModal
    setUploadingAvatar(true)
    setAvatarSizeNote('')
    try {
      const compressed = await cropAndCompressProfileImage(current.file, {
        frameSize: 240,
        zoom: current.zoom,
        offsetX: current.offsetX,
        offsetY: current.offsetY,
      })
      const filename = (current.file.name || 'profile').replace(/\.[^.]+$/, '') + '.jpg'

      const formData = new FormData()
      formData.append('file', compressed.blob, filename)

      const uploadRes = await authenticatedFetch('/api/upload', {
        method: 'POST',
        body: formData
      })
      const uploadData = await uploadRes.json().catch(() => ({}))
      if (!uploadRes.ok || !uploadData.url) {
        throw new Error(uploadData.error || `Upload failed (${uploadRes.status})`)
      }

      const updatedProfile = await auth.updateProfile({ profileImage: uploadData.url })
      const nextUser = { ...(activeUser || {}), ...updatedProfile, profileImage: uploadData.url }
      setProfileUser(nextUser)
      onUserUpdated?.(nextUser)

      const summary = `${formatFileSize(compressed.originalSize)} → ${formatFileSize(compressed.compressedSize)}`
      setAvatarSizeNote(`Cropped & saved (${summary}, ≤ ${PROFILE_IMAGE_MAX_OUTPUT_KB}KB)`)
      toast({ title: 'Profile picture updated', description: summary })
      closeCropModal()
    } catch (err) {
      toast({ title: 'Profile photo failed', description: err.message, variant: 'destructive' })
    } finally {
      setUploadingAvatar(false)
    }
  }

  const handleRemoveProfilePhoto = async () => {
    setUploadingAvatar(true)
    try {
      const updatedProfile = await auth.updateProfile({ profileImage: '' })
      const nextUser = { ...(activeUser || {}), ...updatedProfile, profileImage: '' }
      setProfileUser(nextUser)
      onUserUpdated?.(nextUser)
      setAvatarSizeNote('')
      toast({ title: 'Profile picture removed' })
    } catch (err) {
      toast({ title: 'Failed to remove photo', description: err.message, variant: 'destructive' })
    } finally {
      setUploadingAvatar(false)
    }
  }

  const handleChangePassword = async (e) => {
    e.preventDefault()
    setPasswordFeedback({ type: '', message: '' })

    if (!passwordForm.oldPassword || !passwordForm.newPassword || !passwordForm.confirmPassword) {
      setPasswordFeedback({ type: 'error', message: 'Please fill in all password fields.' })
      return
    }
    if (passwordForm.newPassword.length < 8) {
      setPasswordFeedback({ type: 'error', message: 'New password must be at least 8 characters.' })
      return
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordFeedback({ type: 'error', message: 'New password and confirm password do not match.' })
      return
    }
    if (passwordForm.oldPassword === passwordForm.newPassword) {
      setPasswordFeedback({ type: 'error', message: 'New password must be different from your current password.' })
      return
    }

    setPasswordLoading(true)
    try {
      await auth.changePassword({
        oldPassword: passwordForm.oldPassword,
        newPassword: passwordForm.newPassword,
        confirmPassword: passwordForm.confirmPassword,
      })
      setPasswordForm({ oldPassword: '', newPassword: '', confirmPassword: '' })
      setPasswordFeedback({ type: 'success', message: 'Password changed successfully.' })
      toast({ title: 'Password Changed', description: 'Your password has been updated successfully.' })
    } catch (err) {
      const msg = err.message || 'Failed to change password.'
      setPasswordFeedback({ type: 'error', message: msg })
      toast({ title: 'Password Change Failed', description: msg, variant: 'destructive' })
    } finally {
      setPasswordLoading(false)
    }
  }

  const handlePdfFileChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.name.toLowerCase().endsWith('.pdf')) {
      toast({ title: 'Invalid File Type', description: 'Only PDF files are allowed.', variant: 'destructive' })
      return
    }

    if (file.size > 25 * 1024 * 1024) {
      toast({ title: 'File Too Large', description: 'PDF file size exceeds 25MB limit.', variant: 'destructive' })
      return
    }

    setPdfFile(file)
    const previewUrl = URL.createObjectURL(file)
    setPdfPreviewUrl(previewUrl)
  }

  const handleSubmitPaper = async (e) => {
    e.preventDefault()
    if (!paperFormData.title.trim() || !paperFormData.editionDate || !pdfFile) {
      toast({ title: 'Missing fields', description: 'Please enter Edition Title, Date, and select a PDF file.', variant: 'destructive' })
      return
    }

    setSavingPaper(true)
    try {
      setUploadingPdf(true)
      const formData = new FormData()
      formData.append('file', pdfFile)

      const uploadRes = await authenticatedFetch('/api/upload-large', {
        method: 'POST',
        body: formData
      })

      if (!uploadRes.ok) {
        const err = await uploadRes.json().catch(() => ({}))
        throw new Error(err.error || 'Upload failed')
      }

      const uploadData = await uploadRes.json()
      setUploadingPdf(false)

      const res = await authenticatedFetch('/api/reporter/enewspaper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: paperFormData.title,
          editionDate: paperFormData.editionDate,
          pdfUrl: uploadData.url,
          thumbnailUrl: paperFormData.thumbnailUrl,
          description: paperFormData.description
        })
      })

      if (res.ok) {
        await fetchMyPapers()
        setPaperFormData({ title: '', editionDate: '', thumbnailUrl: '', description: '' })
        setPdfFile(null)
        setPdfPreviewUrl(null)
        if (fileInputRef.current) fileInputRef.current.value = ''
        setPaperSaved(true)
        toast({ title: 'E-Newspaper Published', description: 'Your print edition is now available.' })
        setTimeout(() => setPaperSaved(false), 3000)
      } else {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.error || `Failed to save E-Newspaper (status ${res.status})`)
      }
    } catch (err) {
      toast({ title: 'Upload Failed', description: err.message || 'Failed to upload E-Newspaper', variant: 'destructive' })
    } finally {
      setSavingPaper(false)
      setUploadingPdf(false)
    }
  }

  const handleDeletePaper = async (id) => {
    try {
      const res = await authenticatedFetch(`/api/reporter/enewspaper/${id}`, {
        method: 'DELETE'
      })
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.error || 'Delete failed')
      }
      setConfirmDeletePaperId(null)
      toast({ title: 'Edition Deleted' })
      await fetchMyPapers()
    } catch (err) {
      console.error('Failed to delete:', err)
      toast({ title: 'Delete Failed', description: err.message || 'Failed to delete E-Newspaper', variant: 'destructive' })
    }
  }

  const handleEditNews = (article) => {
    const lang = article.sourceLanguage || null
    const title = extractReporterText(article.title, lang)
    const content = extractReporterText(article.content, lang)
    setEditingNewsItem(article)
    setNewsFormData({
      title: title || '',
      content: content || '',
      categoryId: article.categoryId || article.category || 'City News',
      city: article.city || '',
      mainImage: article.mainImage || resolveArticleThumbnail(article) || '',
      secondImage: (article.galleryImages && article.galleryImages[0]) || '',
      youtubeUrl: resolveArticleYoutubeUrl(article),
      facebookUrl: resolveArticleFacebookUrl(article),
      thumbnailUrl: article.thumbnailUrl || (article.thumbnails && article.thumbnails[0]) || '',
      metaDescription: extractReporterText(article.metaDescription, lang),
      tags: Array.isArray(article.tags) ? article.tags.join(', ') : (article.tags || ''),
      featured: article.featured || false,
      showOnHome: article.showOnHome !== false,
      authorName: article.authorName || user?.name || '',
      sourceLanguage: article.sourceLanguage || 'auto'
    })
    switchTab('submit-news')
  }

  const resetPaperForm = () => {
    setPaperFormData({ title: '', editionDate: '', thumbnailUrl: '', description: '' })
    setPdfFile(null)
    setPdfPreviewUrl(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const getArticleTitle = (article) => extractReporterText(article?.title, article?.sourceLanguage)
  const getArticleContent = (article) => extractReporterText(article?.content, article?.sourceLanguage)

  // Stats calculation
  const totalSubmissionsCount = myNews.length
  const publishedCount = myNews.filter(n => n.approvalStatus === 'approved').length
  const inReviewCount = myNews.filter(n => n.approvalStatus === 'pending' || !n.approvalStatus).length
  const rejectedCount = myNews.filter(n => n.approvalStatus === 'rejected').length

  // Filtered submissions based on search
  const filteredMyNews = myNews.filter(article => {
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    const t = getArticleTitle(article)?.toLowerCase() || ''
    const cat = (article.categoryId || article.category || '').toLowerCase()
    const city = (article.city || '').toLowerCase()
    return t.includes(q) || cat.includes(q) || city.includes(q)
  })

  if (initialLoading && myNews.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC]">
        <div className="text-center space-y-4">
          <div className="animate-spin h-10 w-10 border-4 border-red-600 border-t-transparent rounded-full mx-auto" />
          <p className="text-sm font-semibold text-gray-500">Loading Reporter Portal...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen lg:h-screen bg-[#F8FAFC] flex flex-col antialiased text-gray-900 overflow-x-hidden lg:overflow-hidden">

      {/* ─── TOP NAVBAR ─── */}
      <header className="bg-white/90 backdrop-blur-xl backdrop-saturate-150 sticky top-0 z-40 border-b border-black/[0.06] shadow-sm shrink-0">
        <div className="max-w-[1600px] mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-4">

          {/* Brand & Portal Title */}
          <button
            type="button"
            onClick={handleGoToWebsite}
            className="flex items-center gap-3 sm:gap-4 shrink-0 text-left cursor-pointer"
            title="Go to StarNews India homepage"
          >
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-red-600 flex items-center justify-center text-white shadow-sm font-black text-sm">
                ★
              </div>
              <div className="flex flex-col leading-none">
                <span className="text-[13px] font-black tracking-wider text-gray-900 uppercase">Star News</span>
                <span className="text-[9px] font-bold tracking-[0.25em] text-red-600 uppercase">India</span>
              </div>
            </div>

            <div className="hidden sm:block h-6 w-px bg-gray-200" />

            <div className="hidden sm:block">
              <h1 className="text-sm font-bold text-gray-900 leading-none">Reporter Portal</h1>
              <p className="text-[11px] text-gray-400 font-medium mt-0.5">Your Stories. A More Informed World.</p>
            </div>
          </button>

          {/* Center Search Input (Desktop) */}
          <div className="flex-1 max-w-md hidden md:block">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search submissions, news, or help..."
                className="w-full h-10 pl-10 pr-9 bg-gray-50/80 hover:bg-gray-100/60 focus:bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Right Header Items: Notifications + Reporter Pill */}
          <div ref={headerMenusRef} className="flex items-center gap-2 sm:gap-3 shrink-0">

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileDropdownOpen(false)
                  setNotificationsOpen((prev) => !prev)
                }}
                aria-expanded={notificationsOpen}
                aria-label="Notifications"
                className="w-10 h-10 rounded-xl border border-gray-200/80 bg-white hover:bg-gray-50 flex items-center justify-center text-gray-600 transition-colors relative cursor-pointer"
                title="Notifications"
              >
                <Bell className="w-4 h-4" />
                {pendingTickerRequest && (
                  <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-red-600 ring-2 ring-white" />
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-72 max-w-[calc(100vw-2rem)] bg-white rounded-2xl shadow-xl border border-gray-100 p-4 z-50 animate-in fade-in zoom-in-95">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-gray-100">
                    <span className="text-xs font-bold text-gray-800 uppercase tracking-wider">Alerts &amp; Updates</span>
                    <button type="button" onClick={() => setNotificationsOpen(false)} aria-label="Close notifications" className="text-gray-400 hover:text-gray-600 cursor-pointer p-1">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {pendingTickerRequest ? (
                    <button
                      type="button"
                      onClick={() => switchTab('breaking-ticker')}
                      className="w-full text-left p-2.5 bg-amber-50 hover:bg-amber-100/70 rounded-xl text-xs text-amber-800 flex gap-2 items-start transition-colors cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5 text-amber-600 mt-0.5 shrink-0" />
                      <div>
                        <span className="font-semibold block">Breaking Ticker Pending</span>
                        <span>Your headline proposal is waiting for editorial approval.</span>
                      </div>
                    </button>
                  ) : (
                    <p className="text-xs text-gray-400 py-3 text-center">No pending notifications</p>
                  )}
                </div>
              )}
            </div>

            {/* Reporter Profile Pill */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen(false)
                  setProfileDropdownOpen((prev) => !prev)
                }}
                aria-expanded={profileDropdownOpen}
                aria-label="Account menu"
                className="flex items-center gap-2 sm:gap-2.5 p-1 sm:pr-3 rounded-full sm:rounded-xl hover:bg-gray-50 border border-gray-200/80 bg-white transition-all text-left cursor-pointer"
              >
                {activeUser?.profileImage ? (
                  <img
                    src={proxyImageUrl(activeUser.profileImage)}
                    alt={activeUser?.name || 'Reporter'}
                    className="w-8 h-8 rounded-full object-cover shadow-sm border border-gray-200"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-slate-900 text-white font-black text-xs flex items-center justify-center shadow-sm">
                    {activeUser?.name ? activeUser.name.charAt(0).toUpperCase() : 'R'}
                  </div>
                )}
                <div className="hidden sm:flex flex-col leading-tight pr-1">
                  <span className="text-xs font-bold text-gray-900 truncate max-w-[120px]">{activeUser?.name || 'Reporter'}</span>
                  <span className="text-[10px] text-gray-400 font-mono tracking-tight">{reporterIdDisplay}</span>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-gray-400 hidden sm:block" />
              </button>

              {profileDropdownOpen && (
                <div className="absolute right-0 mt-2 w-56 max-w-[calc(100vw-2rem)] bg-white rounded-2xl shadow-xl border border-gray-100 p-2 z-50 animate-in fade-in zoom-in-95">
                  <div className="px-3 py-2 border-b border-gray-100 mb-1">
                    <p className="text-xs font-bold text-gray-900 truncate">{activeUser?.name || 'Reporter'}</p>
                    <p className="text-[11px] text-gray-400 truncate">{activeUser?.email || 'reporter@starnews.in'}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => switchTab('my-profile')}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 rounded-xl flex items-center gap-2 cursor-pointer"
                  >
                    <User className="w-3.5 h-3.5 text-gray-400" /> My Profile &amp; Photo
                  </button>
                  <button
                    type="button"
                    onClick={() => switchTab('my-profile')}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 rounded-xl flex items-center gap-2 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5 text-gray-400" /> Change Password
                  </button>
                  <button
                    type="button"
                    onClick={() => switchTab('help-support')}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 rounded-xl flex items-center gap-2 cursor-pointer"
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-gray-400" /> Help &amp; Support
                  </button>
                  <button
                    type="button"
                    onClick={handleGoToWebsite}
                    className="w-full text-left px-3 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 rounded-xl flex items-center gap-2 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-gray-400" /> View Live Site
                  </button>
                  <div className="h-px bg-gray-100 my-1" />
                  <button
                    type="button"
                    onClick={() => { setProfileDropdownOpen(false); onLogout?.() }}
                    className="w-full text-left px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-xl flex items-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Logout
                  </button>
                </div>
              )}
            </div>

          </div>
        </div>
      </header>

      {/* ─── 3-COLUMN RESPONSIVE LAYOUT (Mobile/Tablet stacked scroll | Desktop sticky 3-col) ─── */}
      <div className="max-w-[1600px] w-full mx-auto flex-1 flex flex-col lg:flex-row lg:overflow-hidden min-h-0">

        {/* ─── LEFT NAVIGATION (2-col mobile grid | 3-col tablet | Desktop vertical sidebar) ─── */}
        <aside aria-label="Reporter portal sections" className="w-full lg:w-60 xl:w-64 bg-white lg:border-r border-gray-200/80 shrink-0 flex flex-col justify-between px-3 py-3 lg:p-4 border-b lg:border-b-0 lg:sticky lg:top-16 lg:h-[calc(100vh-64px)] hide-scrollbar lg:overflow-y-auto">

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:block gap-2 lg:space-y-1">
            {/* Primary Menu */}
            <button
              type="button"
              onClick={() => switchTab('submit-news')}
              className={`min-h-[42px] lg:w-full flex items-center gap-2 sm:gap-2.5 lg:gap-3 px-3 lg:px-3.5 py-2 lg:py-2.5 rounded-xl text-xs sm:text-[13px] lg:text-sm font-semibold transition-all cursor-pointer ${activeTab === 'submit-news'
                ? 'bg-red-600 text-white shadow-md shadow-red-600/25'
                : 'bg-gray-50 lg:bg-transparent text-gray-700 hover:bg-gray-100/70 hover:text-gray-900 border border-gray-200/70 lg:border-0'
                }`}
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span className="truncate">{editingNewsItem ? 'Edit Article' : 'Submit News'}</span>
            </button>

            <button
              type="button"
              onClick={() => switchTab('my-news')}
              className={`min-h-[42px] lg:w-full flex items-center justify-between gap-1.5 px-3 lg:px-3.5 py-2 lg:py-2.5 rounded-xl text-xs sm:text-[13px] lg:text-sm font-medium transition-all cursor-pointer ${activeTab === 'my-news'
                ? 'bg-red-600 text-white shadow-md shadow-red-600/25 font-semibold'
                : 'bg-gray-50 lg:bg-transparent text-gray-700 hover:bg-gray-100/70 hover:text-gray-900 border border-gray-200/70 lg:border-0'
                }`}
            >
              <div className="flex items-center gap-2 sm:gap-2.5 lg:gap-3 min-w-0">
                <Clock className="w-4 h-4 shrink-0" />
                <span className="truncate">My Submissions</span>
              </div>
              {myNews.length > 0 && (
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${activeTab === 'my-news' ? 'bg-white/20 text-white' : 'bg-gray-200/80 lg:bg-gray-100 text-gray-700 lg:text-gray-600'
                  }`}>
                  {myNews.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => switchTab('breaking-ticker')}
              className={`min-h-[42px] lg:w-full flex items-center justify-between gap-1.5 px-3 lg:px-3.5 py-2 lg:py-2.5 rounded-xl text-xs sm:text-[13px] lg:text-sm font-medium transition-all cursor-pointer ${activeTab === 'breaking-ticker'
                ? 'bg-red-600 text-white shadow-md shadow-red-600/25 font-semibold'
                : 'bg-gray-50 lg:bg-transparent text-gray-700 hover:bg-gray-100/70 hover:text-gray-900 border border-gray-200/70 lg:border-0'
                }`}
            >
              <div className="flex items-center gap-2 sm:gap-2.5 lg:gap-3 min-w-0">
                <Radio className="w-4 h-4 shrink-0" />
                <span className="truncate">Breaking Ticker</span>
              </div>
              {pendingTickerRequest && (
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
              )}
            </button>

            <button
              type="button"
              onClick={() => switchTab('my-papers')}
              className={`min-h-[42px] lg:w-full flex items-center justify-between gap-1.5 px-3 lg:px-3.5 py-2 lg:py-2.5 rounded-xl text-xs sm:text-[13px] lg:text-sm font-medium transition-all cursor-pointer ${activeTab === 'my-papers'
                ? 'bg-red-600 text-white shadow-md shadow-red-600/25 font-semibold'
                : 'bg-gray-50 lg:bg-transparent text-gray-700 hover:bg-gray-100/70 hover:text-gray-900 border border-gray-200/70 lg:border-0'
                }`}
            >
              <div className="flex items-center gap-2 sm:gap-2.5 lg:gap-3 min-w-0">
                <Newspaper className="w-4 h-4 shrink-0" />
                <span className="truncate">E-Newspapers</span>
              </div>
              {myPapers.length > 0 && (
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full shrink-0 ${activeTab === 'my-papers' ? 'bg-white/20 text-white' : 'bg-gray-200/80 lg:bg-gray-100 text-gray-700 lg:text-gray-600'
                  }`}>
                  {myPapers.length}
                </span>
              )}
            </button>

            <div className="hidden lg:block pt-3 pb-2">
              <div className="border-t border-gray-100" />
            </div>

            <button
              type="button"
              onClick={() => switchTab('my-profile')}
              className={`min-h-[42px] lg:w-full flex items-center gap-2 sm:gap-2.5 lg:gap-3 px-3 lg:px-3.5 py-2 lg:py-2.5 rounded-xl text-xs sm:text-[13px] lg:text-sm font-medium transition-all cursor-pointer ${activeTab === 'my-profile'
                ? 'bg-red-600 text-white shadow-md shadow-red-600/25 font-semibold'
                : 'bg-gray-50 lg:bg-transparent text-gray-700 hover:bg-gray-100/70 hover:text-gray-900 border border-gray-200/70 lg:border-0'
                }`}
            >
              <User className="w-4 h-4 shrink-0" />
              <span className="truncate">My Profile</span>
            </button>

            <button
              type="button"
              onClick={() => switchTab('help-support')}
              className={`min-h-[42px] lg:w-full flex items-center gap-2 sm:gap-2.5 lg:gap-3 px-3 lg:px-3.5 py-2 lg:py-2.5 rounded-xl text-xs sm:text-[13px] lg:text-sm font-medium transition-all cursor-pointer ${activeTab === 'help-support'
                ? 'bg-red-600 text-white shadow-md shadow-red-600/25 font-semibold'
                : 'bg-gray-50 lg:bg-transparent text-gray-700 hover:bg-gray-100/70 hover:text-gray-900 border border-gray-200/70 lg:border-0'
                }`}
            >
              <HelpCircle className="w-4 h-4 shrink-0" />
              <span className="truncate">Help &amp; Support</span>
            </button>
          </div>

          {/* Sidebar Footer Quote */}
          <div className="pt-6 mt-6 border-t border-gray-100/80 hidden lg:block">
            <div className="w-6 h-1 bg-red-600 rounded-full mb-3" />
            <p className="font-serif italic text-[13px] text-gray-700 leading-snug">
              “Real people. Real stories. A more informed India.”
            </p>
            <div className="mt-4 text-[11px] text-gray-400 space-y-0.5 font-medium leading-normal">
              <p>© {new Date().getFullYear()} StarNews India</p>
              <p>Reporter Portal</p>
              <p className="text-[10px] text-gray-400">Version 1.0.0</p>
            </div>
          </div>

        </aside>

        {/* ─── CENTER CONTENT AREA ─── */}
        <main ref={mainRef} className="flex-1 p-3.5 sm:p-6 lg:p-8 min-w-0 lg:overflow-y-auto">

          {/* Top Breadcrumb & Heading */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-widest mb-1.5">
                <span className="w-4 h-1 bg-red-600 rounded-full inline-block" />
                <span>REPORTER PORTAL</span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
                {activeTab === 'submit-news' && (editingNewsItem ? 'Edit News Article' : 'Submit News Article')}
                {activeTab === 'my-news' && 'My News Submissions'}
                {activeTab === 'breaking-ticker' && 'Breaking News Ticker'}
                {activeTab === 'my-papers' && 'E-Newspapers Edition Manager'}
                {activeTab === 'my-profile' && 'Reporter Profile'}
                {activeTab === 'help-support' && 'Editorial Guidelines & Support'}
              </h2>

              <p className="text-sm text-gray-500 mt-1">
                {activeTab === 'submit-news' && "Share what's happening in your city, community or region."}
                {activeTab === 'my-news' && "Track the review and publication status of your submitted stories."}
                {activeTab === 'breaking-ticker' && "Propose instant breaking news headlines for editorial broadcast."}
                {activeTab === 'my-papers' && "Publish electronic editions and digital PDFs for your readers."}
                {activeTab === 'my-profile' && "Manage your account, credentials, and contact details."}
                {activeTab === 'help-support' && "Quick tips, editorial best practices, and support channels."}
              </p>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRefreshAll}
              disabled={refreshingAll}
              className="rounded-xl border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 h-9 px-3.5 self-start sm:self-auto cursor-pointer shadow-sm"
            >
              <RefreshCw className={`w-3.5 h-3.5 mr-2 ${refreshingAll ? 'animate-spin text-red-600' : ''}`} />
              {refreshingAll ? 'Syncing...' : 'Sync All Data'}
            </Button>
          </div>

          {/* ─── TAB CONTENT: SUBMIT NEWS ARTICLE (Exact Image 3 Layout) ─── */}
          {activeTab === 'submit-news' && (
            <div className="space-y-6 animate-in fade-in duration-300">

              {editingNewsItem && (
                <div className="p-4 bg-blue-50/80 border border-blue-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-blue-800 text-sm font-semibold">
                    <Edit className="w-4 h-4 text-blue-600" />
                    <span>Editing: <strong className="font-bold">{getArticleTitle(editingNewsItem)}</strong></span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="bg-white border-blue-200 text-blue-700 hover:bg-blue-100 rounded-xl h-8 px-3 font-semibold cursor-pointer"
                    onClick={() => {
                      setEditingNewsItem(null)
                      setNewsFormData(createEmptyNewsForm(user?.name || ''))
                    }}
                  >
                    <X className="w-3.5 h-3.5 mr-1" /> Cancel Edit
                  </Button>
                </div>
              )}

              {/* Form Card */}
              <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm p-4 sm:p-6 lg:p-8">

                {/* Section Header with Red Icon */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 mb-6 border-b border-gray-100 gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-gray-900">Article Details</h3>
                      <p className="text-xs text-gray-500">Provide accurate and complete information.</p>
                    </div>
                  </div>
                  <span className="text-xs text-gray-400 font-medium">
                    All fields marked with <span className="text-red-600 font-bold">*</span> are required
                  </span>
                </div>

                <form onSubmit={handleSubmitNews} className="space-y-6">

                  {/* Title * & Article Language */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    <div className="space-y-2 md:col-span-2">
                      <label className="text-xs font-bold text-gray-700 uppercase tracking-wider block">
                        Title <span className="text-red-600">*</span>
                      </label>
                      <input
                        type="text"
                        value={newsFormData.title}
                        onChange={(e) => setNewsFormData({ ...newsFormData, title: e.target.value })}
                        placeholder="Enter a compelling article title"
                        required
                        className="w-full h-11 px-4 bg-gray-50/40 hover:bg-gray-50 focus:bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all"
                      />
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="reporter-article-language" className="text-xs font-bold text-gray-700 uppercase tracking-wider block">
                        Article Language
                      </label>
                      <select
                        id="reporter-article-language"
                        value={newsFormData.sourceLanguage || 'auto'}
                        onChange={(e) => setNewsFormData({ ...newsFormData, sourceLanguage: e.target.value })}
                        className="w-full h-11 px-4 bg-gray-50/40 hover:bg-gray-50 focus:bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all"
                      >
                        <option value="auto">Auto-detect (HI / MR / EN)</option>
                        <option value="hi">Hindi (हिंदी)</option>
                        <option value="mr">Marathi (मराठी)</option>
                        <option value="en">English</option>
                      </select>
                    </div>
                  </div>

                  {/* Category * & City (Optional) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-gray-700 uppercase tracking-wider block">
                        Category <span className="text-red-600">*</span>
                      </label>
                      <select
                        value={newsFormData.categoryId}
                        onChange={(e) => setNewsFormData({ ...newsFormData, categoryId: e.target.value })}
                        required
                        className="w-full h-11 px-4 bg-gray-50/40 hover:bg-gray-50 focus:bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all"
                      >
                        <option value="City News">City News</option>
                        <option value="Politics">Politics</option>
                        <option value="Business">Business</option>
                        <option value="Crime">Crime</option>
                        <option value="Nation">Nation</option>
                        <option value="Education">Education</option>
                        <option value="Health">Health</option>
                        <option value="Sports">Sports</option>
                        <option value="Entertainment">Entertainment</option>
                        <option value="Technology">Technology</option>
                        <option value="Trending">Trending</option>
                        <option value="Jobs">Jobs</option>
                        <option value="General">General</option>
                      </select>
                    </div>

                    <div className="space-y-2">
                      <label className="text-xs font-bold text-gray-700 uppercase tracking-wider block">
                        City (Optional)
                      </label>
                      <select
                        value={newsFormData.city}
                        onChange={(e) => setNewsFormData({ ...newsFormData, city: e.target.value })}
                        className="w-full h-11 px-4 bg-gray-50/40 hover:bg-gray-50 focus:bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all"
                      >
                        <option value="">Select city</option>
                        {INDIAN_CITIES_SORTED.map(c => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Main Image & Second Image (Optional) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

                    {/* Main Image */}
                    <div className="space-y-2 min-w-0">
                      <label className="text-xs font-bold text-gray-700 uppercase tracking-wider block">
                        Main Image
                      </label>
                      <div className="flex gap-2 min-w-0">
                        <input
                          type="text"
                          inputMode="url"
                          value={newsFormData.mainImage}
                          onChange={(e) => setNewsFormData({ ...newsFormData, mainImage: e.target.value })}
                          placeholder="https://image-url.jpg or /api/file/..."
                          className="flex-1 min-w-0 h-11 px-3 sm:px-4 bg-gray-50/40 hover:bg-gray-50 focus:bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all"
                        />
                        <label className="cursor-pointer shrink-0 relative">
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={async (e) => {
                              const file = e.target.files?.[0]
                              e.target.value = ''
                              if (file) {
                                try {
                                  const compressed = await compressImage(file)
                                  setNewsFormData(prev => ({ ...prev, mainImage: compressed }))
                                } catch (err) {
                                  toast({ title: 'Image error', description: err.message, variant: 'destructive' })
                                }
                              }
                            }}
                          />
                          <span className="inline-flex items-center h-11 px-3.5 sm:px-4 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 rounded-xl text-xs font-semibold shadow-sm transition-colors cursor-pointer">
                            <Upload className="w-3.5 h-3.5 mr-1.5" /> Upload
                          </span>
                        </label>
                      </div>
                      <p className="text-[11px] text-gray-400">Paste URL or upload an image file</p>
                      {newsFormData.mainImage && (
                        <div className="mt-2 relative h-36 w-full rounded-xl overflow-hidden border border-gray-200">
                          <img src={proxyImageUrl(newsFormData.mainImage)} alt="Main preview" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => setNewsFormData(prev => ({ ...prev, mainImage: '' }))}
                            className="absolute top-2 right-2 bg-black/70 hover:bg-black text-white text-[11px] font-semibold px-2 py-0.5 rounded-md"
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Second Image (Optional) */}
                    <div className="space-y-2 min-w-0">
                      <label className="text-xs font-bold text-gray-700 uppercase tracking-wider block">
                        Second Image (Optional)
                      </label>
                      <div className="flex gap-2 min-w-0">
                        <input
                          type="text"
                          inputMode="url"
                          value={newsFormData.secondImage}
                          onChange={(e) => setNewsFormData({ ...newsFormData, secondImage: e.target.value })}
                          placeholder="https://image-url.jpg or /api/file/..."
                          className="flex-1 min-w-0 h-11 px-3 sm:px-4 bg-gray-50/40 hover:bg-gray-50 focus:bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all"
                        />
                        <label className="cursor-pointer shrink-0 relative">
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={async (e) => {
                              const file = e.target.files?.[0]
                              e.target.value = ''
                              if (file) {
                                try {
                                  const compressed = await compressImage(file)
                                  setNewsFormData(prev => ({ ...prev, secondImage: compressed }))
                                } catch (err) {
                                  toast({ title: 'Image error', description: err.message, variant: 'destructive' })
                                }
                              }
                            }}
                          />
                          <span className="inline-flex items-center h-11 px-3.5 sm:px-4 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 rounded-xl text-xs font-semibold shadow-sm transition-colors cursor-pointer">
                            <Upload className="w-3.5 h-3.5 mr-1.5" /> Upload
                          </span>
                        </label>
                      </div>
                      <p className="text-[11px] text-gray-400">Paste URL or upload an image file</p>
                      {newsFormData.secondImage && (
                        <div className="mt-2 relative h-36 w-full rounded-xl overflow-hidden border border-gray-200">
                          <img src={proxyImageUrl(newsFormData.secondImage)} alt="Second preview" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => setNewsFormData(prev => ({ ...prev, secondImage: '' }))}
                            className="absolute top-2 right-2 bg-black/70 hover:bg-black text-white text-[11px] font-semibold px-2 py-0.5 rounded-md"
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* YouTube & Facebook Video URLs */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

                    <div className="space-y-2 min-w-0">
                      <label htmlFor="reporter-youtube-url" className="text-xs font-bold text-gray-700 uppercase tracking-wider block">
                        YouTube Video URL (optional)
                      </label>
                      <input
                        id="reporter-youtube-url"
                        type="text"
                        inputMode="url"
                        value={newsFormData.youtubeUrl}
                        onChange={(e) => setNewsFormData({ ...newsFormData, youtubeUrl: e.target.value })}
                        placeholder="https://youtube.com/watch?v=..."
                        className="w-full h-11 px-4 bg-gray-50/40 hover:bg-gray-50 focus:bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all"
                      />
                      <p className="text-[11px] text-gray-400">Paste a YouTube URL for video embed</p>
                    </div>

                    <div className="space-y-2 min-w-0">
                      <label htmlFor="reporter-facebook-url" className="text-xs font-bold text-gray-700 uppercase tracking-wider block">
                        Facebook Video URL (optional)
                      </label>
                      <input
                        id="reporter-facebook-url"
                        type="text"
                        inputMode="url"
                        value={newsFormData.facebookUrl}
                        onChange={(e) => setNewsFormData({ ...newsFormData, facebookUrl: e.target.value })}
                        onBlur={(e) => {
                          const norm = normalizeFacebookVideoUrl(e.target.value)
                          if (norm && norm !== e.target.value) {
                            setNewsFormData((prev) => ({ ...prev, facebookUrl: norm }))
                          }
                        }}
                        placeholder="https://www.facebook.com/.../videos/... or /reel/..."
                        className="w-full h-11 px-4 bg-gray-50/40 hover:bg-gray-50 focus:bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
                      />
                      {newsFormData.facebookUrl?.trim() && !normalizeFacebookVideoUrl(newsFormData.facebookUrl) ? (
                        <p className="text-[11px] text-red-500 font-medium">Enter a valid facebook.com (/videos/, /watch, /reel/, /share/) or fb.watch URL</p>
                      ) : (
                        <p className="text-[11px] text-gray-400">Paste a Facebook Video, Reel, or fb.watch URL</p>
                      )}
                    </div>
                  </div>

                  {/* Thumbnail Image */}
                  <div className="space-y-2 min-w-0">
                    <label className="text-xs font-bold text-gray-700 uppercase tracking-wider block">
                      Card Thumbnail Image <span className="text-[11px] font-medium normal-case text-gray-400">(Optional — auto-uses Main Image)</span>
                    </label>
                    <div className="flex gap-2 min-w-0">
                      <input
                        type="text"
                        inputMode="url"
                        value={newsFormData.thumbnailUrl}
                        onChange={(e) => setNewsFormData({ ...newsFormData, thumbnailUrl: e.target.value })}
                        placeholder="https://thumbnail-url.jpg or /api/file/..."
                        className="flex-1 min-w-0 h-11 px-3 sm:px-4 bg-gray-50/40 hover:bg-gray-50 focus:bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all"
                      />
                      <label className="cursor-pointer shrink-0 relative">
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={async (e) => {
                            const file = e.target.files?.[0]
                            e.target.value = ''
                            if (file) {
                              try {
                                const compressed = await compressImage(file, 300, 800)
                                setNewsFormData(prev => ({ ...prev, thumbnailUrl: compressed }))
                              } catch (err) {
                                toast({ title: 'Image error', description: err.message, variant: 'destructive' })
                              }
                            }
                          }}
                        />
                        <span className="inline-flex items-center h-11 px-3.5 sm:px-4 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 rounded-xl text-xs font-semibold shadow-sm transition-colors cursor-pointer">
                          <Upload className="w-3.5 h-3.5 mr-1.5" /> Upload
                        </span>
                      </label>
                    </div>
                    <p className="text-[11px] text-gray-400">Leave blank to use main image</p>
                    {newsFormData.thumbnailUrl && (
                      <div className="mt-2 relative h-36 w-full rounded-xl overflow-hidden border border-gray-200">
                        <img src={proxyImageUrl(newsFormData.thumbnailUrl)} alt="Thumbnail preview" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setNewsFormData(prev => ({ ...prev, thumbnailUrl: '' }))}
                          className="absolute top-2 right-2 bg-black/70 hover:bg-black text-white text-[11px] font-semibold px-2 py-0.5 rounded-md"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Author Name & Tags */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-gray-700 uppercase tracking-wider block">
                        Author Name
                      </label>
                      <input
                        type="text"
                        value={newsFormData.authorName}
                        onChange={(e) => setNewsFormData({ ...newsFormData, authorName: e.target.value })}
                        placeholder="Enter your name"
                        className="w-full h-11 px-4 bg-gray-50/40 hover:bg-gray-50 focus:bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-xs font-bold text-gray-700 uppercase tracking-wider block">
                        Tags
                      </label>
                      <input
                        type="text"
                        value={newsFormData.tags}
                        onChange={(e) => setNewsFormData({ ...newsFormData, tags: e.target.value })}
                        placeholder="e.g. education, government, pune"
                        className="w-full h-11 px-4 bg-gray-50/40 hover:bg-gray-50 focus:bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all"
                      />
                      <p className="text-[11px] text-gray-400">Separate tags with commas</p>
                    </div>
                  </div>

                  {/* Short Description / Summary */}
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-gray-700 uppercase tracking-wider block">
                      Short Description / Summary (Optional)
                    </label>
                    <textarea
                      value={newsFormData.metaDescription}
                      onChange={(e) => setNewsFormData({ ...newsFormData, metaDescription: e.target.value })}
                      placeholder="A brief summary for previews and social snippets..."
                      rows={2}
                      className="w-full px-4 py-2.5 bg-gray-50/40 hover:bg-gray-50 focus:bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all resize-none"
                    />
                  </div>

                  {/* Full Content * */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-gray-700 uppercase tracking-wider block">
                        Article Content <span className="text-red-600">*</span>
                      </label>
                      <span className="text-[11px] text-gray-400 font-medium">
                        {(newsFormData.content || '').replace(/<[^>]*>/g, '').length} characters
                      </span>
                    </div>
                    <RichTextEditor
                      value={newsFormData.content}
                      onChange={(html) => setNewsFormData((f) => ({ ...f, content: html }))}
                      placeholder="Write the full news story here… use the toolbar for size, colour, images, YouTube & Facebook videos"
                      minHeight={260}
                    />
                  </div>

                  {/* Options: Featured & Show on Home */}
                  <div className="p-4 bg-gray-50/80 rounded-xl border border-gray-200/80 flex flex-wrap items-center gap-6">
                    <label className="flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={newsFormData.featured}
                        onChange={(e) => setNewsFormData({ ...newsFormData, featured: e.target.checked })}
                        className="w-4 h-4 rounded text-red-600 focus:ring-red-500 border-gray-300"
                      />
                      <span className="text-xs font-semibold text-gray-700">Request Featured (Top Story Section)</span>
                    </label>

                    <label className="flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={newsFormData.showOnHome}
                        onChange={(e) => setNewsFormData({ ...newsFormData, showOnHome: e.target.checked })}
                        className="w-4 h-4 rounded text-red-600 focus:ring-red-500 border-gray-300"
                      />
                      <span className="text-xs font-semibold text-gray-700">Show on Home Page</span>
                    </label>
                  </div>

                  {/* Form Action Row */}
                  <div className="pt-4 border-t border-gray-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
                    <button
                      type="submit"
                      disabled={submittingNews}
                      className="bg-red-600 hover:bg-red-700 active:scale-[0.98] disabled:opacity-60 text-white font-semibold rounded-xl px-6 py-3 text-sm flex items-center justify-center gap-2 shadow-md shadow-red-600/20 transition-all cursor-pointer"
                    >
                      {submittingNews ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
                      <span>
                        {submittingNews
                          ? (editingNewsItem ? 'Updating Article...' : 'Submitting Article...')
                          : (editingNewsItem ? 'Update News Article' : 'Submit News Article')}
                      </span>
                      {!submittingNews && <ArrowRight className="w-4 h-4 ml-1" />}
                    </button>

                    <div className="flex items-center gap-2 text-xs text-gray-500 font-medium">
                      <Lock className="w-4 h-4 text-gray-400 shrink-0" />
                      <span>Your submission will be reviewed by our editorial team.</span>
                    </div>
                  </div>

                </form>

              </div>
            </div>
          )}

          {/* ─── TAB CONTENT: MY SUBMISSIONS ─── */}
          {activeTab === 'my-news' && (
            <div className="space-y-6 animate-in fade-in duration-300">
              <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm p-4 sm:p-6">

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-gray-100">
                  <div>
                    <h3 className="text-base font-bold text-gray-900">Submission History</h3>
                    <p className="text-xs text-gray-500">Showing all {filteredMyNews.length} articles you have contributed</p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => fetchMyNews(true)}
                      disabled={refreshingNews}
                      className="rounded-xl border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 h-9 cursor-pointer"
                    >
                      <Clock className={`w-3.5 h-3.5 mr-1.5 ${refreshingNews ? 'animate-spin text-red-600' : ''}`} />
                      {refreshingNews ? 'Refreshing...' : 'Refresh'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => { setEditingNewsItem(null); switchTab('submit-news') }}
                      className="bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-semibold h-9 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 mr-1.5" /> New Story
                    </Button>
                  </div>
                </div>

                {/* Mobile Search Input (Header search is hidden on < md) */}
                <div className="mt-4 md:hidden">
                  <div className="relative">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search your submissions..."
                      className="w-full h-10 pl-10 pr-9 bg-gray-50 focus:bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear search"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {filteredMyNews.length === 0 ? (
                  <div className="text-center py-16">
                    <div className="w-14 h-14 rounded-2xl bg-gray-50 text-gray-300 flex items-center justify-center mx-auto mb-3">
                      <Newspaper className="w-7 h-7" />
                    </div>
                    <h4 className="text-sm font-bold text-gray-800">No articles found</h4>
                    <p className="text-xs text-gray-400 mt-1 max-w-sm mx-auto">
                      {searchQuery ? `No articles matching "${searchQuery}"` : "You haven't submitted any news articles yet."}
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-gray-100 mt-2">
                    {filteredMyNews.map((article) => {
                      const title = getArticleTitle(article)
                      const coverImage = resolveArticleThumbnail(article)
                      const ytUrl = resolveArticleYoutubeUrl(article)
                      const fbUrl = resolveArticleFacebookUrl(article)
                      const isApproved = article.approvalStatus === 'approved'
                      const isRejected = article.approvalStatus === 'rejected'
                      const isPending = !isApproved && !isRejected

                      return (
                        <div key={article.id} className="py-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4 group">

                          <div className="flex gap-3.5 min-w-0 flex-1 w-full">
                            {coverImage ? (
                              <img
                                src={proxyImageUrl(coverImage)}
                                alt=""
                                className="w-16 h-16 rounded-xl object-cover shrink-0 border border-gray-100"
                              />
                            ) : (
                              <div className="w-16 h-16 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center text-gray-300 shrink-0">
                                <FileText className="w-6 h-6" />
                              </div>
                            )}

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 mb-1 flex-wrap">
                                <span className="text-[10px] font-black tracking-wider uppercase text-red-600">
                                  {article.categoryId || article.category || 'City News'}
                                </span>
                                {article.city && (
                                  <>
                                    <span className="text-gray-300">•</span>
                                    <span className="text-[10px] font-semibold text-gray-500">{article.city}</span>
                                  </>
                                )}
                                <Badge className={`text-[10px] font-bold px-2 py-0.5 rounded-md border-none ml-auto sm:ml-0 ${isApproved ? 'bg-emerald-50 text-emerald-700' :
                                  isRejected ? 'bg-red-50 text-red-700' :
                                    'bg-amber-50 text-amber-700'
                                  }`}>
                                  {isPending ? 'In Review' : isApproved ? 'Published' : 'Rejected'}
                                </Badge>
                              </div>

                              <h4
                                onClick={() => setSelectedSubmission(article)}
                                className="text-sm font-bold text-gray-900 line-clamp-2 cursor-pointer group-hover:text-red-600 transition-colors"
                              >
                                {title}
                              </h4>

                              <div className="flex flex-wrap items-center gap-2 text-[11px] text-gray-400 mt-1 font-medium">
                                <span>{new Date(article.createdAt || Date.now()).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                                {article.authorName && (
                                  <>
                                    <span>•</span>
                                    <span className="inline-flex items-center gap-1">
                                      {(article.authorImage || activeUser?.profileImage) && (
                                        <img
                                          src={proxyImageUrl(article.authorImage || activeUser.profileImage)}
                                          alt={article.authorName}
                                          className="w-4 h-4 rounded-full object-cover border border-gray-200"
                                        />
                                      )}
                                      <span>By {article.authorName}</span>
                                    </span>
                                  </>
                                )}
                                {ytUrl && (
                                  <a
                                    href={ytUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-red-600 bg-red-50 px-2 py-0.5 rounded-md hover:underline font-semibold"
                                  >
                                    <Youtube className="w-3 h-3" /> YouTube
                                  </a>
                                )}
                                {fbUrl && (
                                  <a
                                    href={fbUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md hover:underline font-semibold"
                                  >
                                    Facebook Video
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-2 shrink-0 w-full sm:w-auto">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setSelectedSubmission(article)}
                              className="h-8 px-3 rounded-xl border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5 mr-1" /> View
                            </Button>

                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => handleEditNews(article)}
                              className="h-8 px-3 rounded-xl border-gray-200 text-xs font-semibold text-blue-600 hover:bg-blue-50 cursor-pointer"
                            >
                              <Edit className="w-3.5 h-3.5 mr-1" /> Edit
                            </Button>
                          </div>

                        </div>
                      )
                    })}
                  </div>
                )}

              </div>
            </div>
          )}

          {/* ─── TAB CONTENT: BREAKING TICKER ─── */}
          {activeTab === 'breaking-ticker' && (
            <div className="space-y-6 animate-in fade-in duration-300">

              {/* Live Ticker Card */}
              <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm p-4 sm:p-6 lg:p-8">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-gray-100">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                      <Radio className="w-5 h-5 animate-pulse" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-gray-900">Live Breaking Ticker</h3>
                      <p className="text-xs text-gray-500">Active broadcast ticker on StarNews India homepage</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => fetchTicker(true)}
                      disabled={refreshingTicker}
                      className="rounded-xl border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 h-8 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${refreshingTicker ? 'animate-spin text-red-600' : ''}`} />
                      {refreshingTicker ? 'Refreshing...' : 'Refresh'}
                    </Button>
                    <Badge className="bg-red-600 text-white border-none text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md">
                      LIVE
                    </Badge>
                  </div>
                </div>

                <div className="p-4 bg-gray-50/80 rounded-xl border border-gray-200/80">
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-400 mb-1">Current Active Broadcast</p>
                  <p className="text-base font-semibold text-gray-900">
                    {ticker?.text || <span className="italic text-gray-400">No headline currently broadcasting</span>}
                  </p>
                </div>
              </div>

              {/* Propose Headline Form */}
              <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm p-4 sm:p-6 lg:p-8">
                <h3 className="text-base font-bold text-gray-900 mb-1">Propose Breaking Headline</h3>
                <p className="text-xs text-gray-500 mb-5">Submissions go directly to Admin editorial desk for approval before broadcasting.</p>

                {pendingTickerRequest && (
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl mb-6 flex items-start gap-3">
                    <Clock className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-xs font-bold text-amber-900">You already have a submission pending approval:</p>
                      <p className="text-sm font-semibold text-amber-950 mt-1 italic">“{pendingTickerRequest.proposedTickerText}”</p>
                    </div>
                  </div>
                )}

                {tickerSuccessMsg && (
                  <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl mb-6 text-xs font-semibold text-emerald-800">
                    {tickerSuccessMsg}
                  </div>
                )}

                <form onSubmit={handleSaveTicker} className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                        Headline Text *
                      </label>
                      <span className="text-[11px] text-gray-400">{tickerText.length} / 500</span>
                    </div>
                    <Textarea
                      value={tickerText}
                      onChange={(e) => setTickerText(e.target.value)}
                      placeholder="e.g. BREAKING: Maharashtra Cabinet announces infrastructure boost • Search operations conclude successfully in coastal belt..."
                      rows={3}
                      maxLength={500}
                      required
                      className="w-full p-3.5 bg-gray-50/40 hover:bg-gray-50 focus:bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all resize-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <Button
                      type="submit"
                      disabled={savingTicker || !tickerText.trim()}
                      className="bg-red-600 hover:bg-red-700 text-white rounded-xl h-10 px-6 font-semibold text-xs cursor-pointer"
                    >
                      {savingTicker ? 'Submitting...' : 'Submit Headline for Approval'}
                    </Button>
                    {tickerText && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setTickerText('')}
                        className="rounded-xl h-10 px-4 border-gray-200 text-xs cursor-pointer"
                      >
                        Clear
                      </Button>
                    )}
                  </div>
                </form>
              </div>

              {/* History Table */}
              {myTickerRequests.length > 0 && (
                <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm p-4 sm:p-6 overflow-hidden">
                  <h3 className="text-base font-bold text-gray-900 mb-4">Your Proposal History</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-gray-100 text-gray-400 font-bold uppercase tracking-wider">
                          <th className="pb-3">Proposed Headline</th>
                          <th className="pb-3">Status</th>
                          <th className="pb-3">Submitted</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {myTickerRequests.map(req => (
                          <tr key={req.id} className="hover:bg-gray-50/50">
                            <td className="py-3 font-semibold text-gray-800 max-w-sm">{req.proposedTickerText}</td>
                            <td className="py-3">
                              <Badge className={`text-[10px] font-bold px-2 py-0.5 rounded-md border-none ${req.status === 'approved' ? 'bg-emerald-50 text-emerald-700' :
                                req.status === 'rejected' ? 'bg-red-50 text-red-700' :
                                  'bg-amber-50 text-amber-700'
                                }`}>
                                {req.status}
                              </Badge>
                            </td>
                            <td className="py-3 text-gray-400">
                              {new Date(req.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' })}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

            </div>
          )}

          {/* ─── TAB CONTENT: E-NEWSPAPERS ─── */}
          {activeTab === 'my-papers' && (
            <div className="space-y-6 animate-in fade-in duration-300">

              <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm p-4 sm:p-6 lg:p-8">
                <div className="flex items-center gap-3 pb-4 mb-5 border-b border-gray-100">
                  <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                    <Newspaper className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-gray-900">Upload E-Newspaper Edition</h3>
                    <p className="text-xs text-gray-500">Publish full PDF print editions directly to the digital newspaper catalog</p>
                  </div>
                </div>

                <form onSubmit={handleSubmitPaper} className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-700 uppercase tracking-wider">Edition Title *</label>
                      <input
                        type="text"
                        value={paperFormData.title}
                        onChange={(e) => setPaperFormData({ ...paperFormData, title: e.target.value })}
                        placeholder="e.g. StarNews - Pune City Morning Edition"
                        required
                        className="w-full h-11 px-4 bg-gray-50/40 border border-gray-200 rounded-xl text-sm"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-700 uppercase tracking-wider">Edition Date *</label>
                      <input
                        type="date"
                        value={paperFormData.editionDate}
                        onChange={(e) => setPaperFormData({ ...paperFormData, editionDate: e.target.value })}
                        required
                        className="w-full h-11 px-4 bg-gray-50/40 border border-gray-200 rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  {/* PDF Upload Box */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-gray-700 uppercase tracking-wider">PDF File * (Max 25MB)</label>
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="border-2 border-dashed border-gray-200 hover:border-red-400 bg-gray-50/50 hover:bg-red-50/20 rounded-2xl p-6 text-center cursor-pointer transition-all"
                    >
                      <input
                        type="file"
                        accept=".pdf"
                        ref={fileInputRef}
                        onChange={handlePdfFileChange}
                        className="hidden"
                      />
                      {pdfFile ? (
                        <div className="flex items-center justify-center gap-3 text-left">
                          <File className="w-8 h-8 text-red-600" />
                          <div>
                            <p className="text-sm font-bold text-gray-800">{pdfFile.name}</p>
                            <p className="text-xs text-gray-400">{(pdfFile.size / 1024 / 1024).toFixed(2)} MB</p>
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <Upload className="w-8 h-8 text-gray-400 mx-auto" />
                          <p className="text-xs font-bold text-gray-700">Click to select PDF document</p>
                          <p className="text-[11px] text-gray-400">Maximum file size 25MB</p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-700 uppercase tracking-wider">Thumbnail Cover URL (Optional)</label>
                      <input
                        type="url"
                        value={paperFormData.thumbnailUrl}
                        onChange={(e) => setPaperFormData({ ...paperFormData, thumbnailUrl: e.target.value })}
                        placeholder="https://image-url.jpg"
                        className="w-full h-11 px-4 bg-gray-50/40 border border-gray-200 rounded-xl text-sm"
                      />
                      {paperFormData.thumbnailUrl && (
                        <div className="mt-2 relative h-32 w-24 rounded-xl overflow-hidden border border-gray-200">
                          <img src={proxyImageUrl(paperFormData.thumbnailUrl)} alt="Paper thumbnail" className="w-full h-full object-cover" />
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-gray-700 uppercase tracking-wider">Edition Description (Optional)</label>
                      <input
                        type="text"
                        value={paperFormData.description}
                        onChange={(e) => setPaperFormData({ ...paperFormData, description: e.target.value })}
                        placeholder="Short summary of this edition..."
                        className="w-full h-11 px-4 bg-gray-50/40 border border-gray-200 rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={savingPaper || !pdfFile}
                    className="bg-red-600 hover:bg-red-700 text-white rounded-xl h-11 px-6 font-semibold text-xs cursor-pointer"
                  >
                    {uploadingPdf ? 'Uploading PDF...' : savingPaper ? 'Saving...' : paperSaved ? 'Uploaded!' : 'Publish E-Newspaper Edition'}
                  </Button>
                </form>
              </div>

              {/* Published Editions List */}
              {myPapers.length > 0 && (
                <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm p-4 sm:p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-base font-bold text-gray-900">Your Published Editions ({myPapers.length})</h3>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => fetchMyPapers(true)}
                      disabled={refreshingPapers}
                      className="rounded-xl border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 h-8 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${refreshingPapers ? 'animate-spin text-red-600' : ''}`} />
                      {refreshingPapers ? 'Refreshing...' : 'Refresh'}
                    </Button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {myPapers.map(paper => (
                      <div key={paper.id} className="p-4 rounded-xl border border-gray-100 bg-gray-50/50 flex flex-col justify-between gap-3">
                        <div>
                          <p className="font-bold text-sm text-gray-800 line-clamp-1">{paper.title}</p>
                          <p className="text-xs text-gray-400 mt-0.5">{paper.editionDate}</p>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-200/60">
                          {paper.pdfUrl && (
                            <a
                              href={paper.pdfUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs font-bold text-blue-600 hover:underline flex items-center gap-1"
                            >
                              <Eye className="w-3.5 h-3.5" /> View PDF
                            </a>
                          )}
                          {confirmDeletePaperId === paper.id ? (
                            <div className="flex items-center gap-1.5 ml-auto">
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => handleDeletePaper(paper.id)}
                                className="h-7 px-2.5 bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold rounded-lg cursor-pointer"
                              >
                                Delete
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setConfirmDeletePaperId(null)}
                                className="h-7 px-2 text-[11px] rounded-lg cursor-pointer"
                              >
                                Cancel
                              </Button>
                            </div>
                          ) : (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setConfirmDeletePaperId(paper.id)}
                              className="h-7 px-2 text-red-600 hover:bg-red-50 text-xs rounded-lg cursor-pointer ml-auto"
                              aria-label="Delete E-Newspaper"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>
          )}

          {/* ─── TAB CONTENT: MY PROFILE ─── */}
          {activeTab === 'my-profile' && (
            <div className="space-y-6 animate-in fade-in duration-300">
              <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm p-4 sm:p-6 lg:p-8">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-gray-100">
                  <div className="flex items-center gap-4">
                    <div className="relative w-20 h-20 rounded-2xl bg-slate-900 text-white font-black text-2xl flex items-center justify-center shadow-md overflow-hidden shrink-0 border border-gray-200">
                      {activeUser?.profileImage ? (
                        <img
                          src={proxyImageUrl(activeUser.profileImage)}
                          alt={activeUser?.name || 'Reporter'}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        activeUser?.name ? activeUser.name.charAt(0).toUpperCase() : 'R'
                      )}
                      {uploadingAvatar && (
                        <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                          <Loader2 className="w-5 h-5 text-white animate-spin" />
                        </div>
                      )}
                    </div>
                    <div>
                      <h3 className="text-lg font-black text-gray-900">{activeUser?.name || 'Verified Reporter'}</h3>
                      <p className="text-xs text-gray-400 font-mono mt-0.5">{reporterIdDisplay} • Accredited Journalist</p>
                      <Badge className="bg-emerald-50 text-emerald-700 border-none text-[10px] font-bold uppercase mt-2">
                        Active Contributor
                      </Badge>
                    </div>
                  </div>

                  <div className="flex flex-col sm:items-end gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="cursor-pointer relative">
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploadingAvatar}
                          onChange={handleProfilePhotoUpload}
                          className="sr-only"
                        />
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-sm transition-colors">
                          <Camera className="w-3.5 h-3.5" />
                          {uploadingAvatar ? 'Compressing & Uploading...' : (activeUser?.profileImage ? 'Change Photo' : 'Upload Profile Photo')}
                        </span>
                      </label>
                      {activeUser?.profileImage && (
                        <button
                          type="button"
                          disabled={uploadingAvatar}
                          onClick={handleRemoveProfilePhoto}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Remove
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-gray-500 font-medium">
                      Min 2MB upload limit supported (up to {PROFILE_IMAGE_MAX_UPLOAD_MB}MB) • Face crop & auto-compressed to ≤ {PROFILE_IMAGE_MAX_OUTPUT_KB}KB
                    </p>
                    {avatarSizeNote && (
                      <p className="text-[11px] text-emerald-600 font-semibold">{avatarSizeNote}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
                  <div className="p-4 rounded-xl bg-gray-50/60 border border-gray-100 space-y-1">
                    <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Email Address</span>
                    <p className="text-sm font-semibold text-gray-800">{activeUser?.email || 'reporter@starnews.in'}</p>
                  </div>

                  <div className="p-4 rounded-xl bg-gray-50/60 border border-gray-100 space-y-1">
                    <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Platform Role</span>
                    <p className="text-sm font-semibold text-gray-800 capitalize">{activeUser?.role || 'Reporter'}</p>
                  </div>

                  <div className="p-4 rounded-xl bg-gray-50/60 border border-gray-100 space-y-1">
                    <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Editorial Desk</span>
                    <p className="text-sm font-semibold text-gray-800">Maharashtra Regional Bureau</p>
                  </div>

                  <div className="p-4 rounded-xl bg-gray-50/60 border border-gray-100 space-y-1">
                    <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Account Status</span>
                    <p className="text-sm font-semibold text-emerald-600 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4" /> Verified & Cleared for Direct Submission
                    </p>
                  </div>
                </div>
              </div>

              {/* Change Password Card */}
              <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm p-4 sm:p-6 lg:p-8">
                <div className="flex items-center gap-3 pb-4 border-b border-gray-100 mb-6">
                  <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                    <Lock className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-base font-black text-gray-900">Change Password</h4>
                    <p className="text-xs text-gray-500">Update your reporter account login password (minimum 8 characters)</p>
                  </div>
                </div>

                {passwordFeedback.message && (
                  <div className={`mb-5 p-3.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${passwordFeedback.type === 'success'
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-red-50 text-red-700 border border-red-200'
                    }`}>
                    {passwordFeedback.type === 'success' ? <Check className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                    <span>{passwordFeedback.message}</span>
                  </div>
                )}

                <form onSubmit={handleChangePassword} className="space-y-4 max-w-lg">
                  <div>
                    <label htmlFor="reporter-current-password" className="text-xs font-bold text-gray-700 uppercase tracking-wider block mb-1.5">
                      Current Password
                    </label>
                    <div className="relative">
                      <input
                        id="reporter-current-password"
                        type={showPasswords.old ? 'text' : 'password'}
                        value={passwordForm.oldPassword}
                        onChange={(e) => setPasswordForm({ ...passwordForm, oldPassword: e.target.value })}
                        placeholder="Enter current password"
                        required
                        className="w-full h-11 px-4 pr-11 bg-gray-50/40 hover:bg-gray-50 focus:bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPasswords((s) => ({ ...s, old: !s.old }))}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                        aria-label="Toggle current password visibility"
                      >
                        {showPasswords.old ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="reporter-new-password" className="text-xs font-bold text-gray-700 uppercase tracking-wider block mb-1.5">
                      New Password
                    </label>
                    <div className="relative">
                      <input
                        id="reporter-new-password"
                        type={showPasswords.next ? 'text' : 'password'}
                        value={passwordForm.newPassword}
                        onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                        placeholder="Minimum 8 characters"
                        required
                        minLength={8}
                        className="w-full h-11 px-4 pr-11 bg-gray-50/40 hover:bg-gray-50 focus:bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPasswords((s) => ({ ...s, next: !s.next }))}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                        aria-label="Toggle new password visibility"
                      >
                        {showPasswords.next ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="reporter-confirm-password" className="text-xs font-bold text-gray-700 uppercase tracking-wider block mb-1.5">
                      Confirm New Password
                    </label>
                    <div className="relative">
                      <input
                        id="reporter-confirm-password"
                        type={showPasswords.confirm ? 'text' : 'password'}
                        value={passwordForm.confirmPassword}
                        onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                        placeholder="Re-enter new password"
                        required
                        minLength={8}
                        className="w-full h-11 px-4 pr-11 bg-gray-50/40 hover:bg-gray-50 focus:bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPasswords((s) => ({ ...s, confirm: !s.confirm }))}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
                        aria-label="Toggle confirm password visibility"
                      >
                        {showPasswords.confirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={passwordLoading}
                    className="bg-slate-900 hover:bg-slate-800 text-white rounded-xl h-11 px-6 text-xs font-semibold shadow-sm cursor-pointer"
                  >
                    {passwordLoading ? 'Updating Password...' : 'Update Password'}
                  </Button>
                </form>
              </div>
            </div>
          )}

          {/* ─── TAB CONTENT: HELP & SUPPORT ─── */}
          {activeTab === 'help-support' && (
            <div className="space-y-6 animate-in fade-in duration-300">
              <div className="bg-white rounded-2xl border border-gray-200/80 shadow-sm p-4 sm:p-6 lg:p-8">
                <h3 className="text-lg font-black text-gray-900 mb-2">Editorial Guidelines & Help Center</h3>
                <p className="text-xs text-gray-500 mb-6">Standards and tips for submitting high quality news stories</p>

                <div className="space-y-4">
                  <div className="p-4 rounded-xl border border-gray-100 bg-gray-50/50">
                    <h4 className="font-bold text-sm text-gray-900 mb-1">1. Fact-Checking & Accuracy</h4>
                    <p className="text-xs text-gray-600 leading-relaxed">
                      Always double-check names, dates, city names, and official statements. Never post unverified rumors or unconfirmed claims.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-gray-100 bg-gray-50/50">
                    <h4 className="font-bold text-sm text-gray-900 mb-1">2. Image Quality & Attribution</h4>
                    <p className="text-xs text-gray-600 leading-relaxed">
                      Use clear, high-resolution horizontal images (16:9 or 4:3). Our portal automatically compresses images for lightning-fast loading across mobile networks.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-gray-100 bg-gray-50/50">
                    <h4 className="font-bold text-sm text-gray-900 mb-1">3. Approval Workflow</h4>
                    <p className="text-xs text-gray-600 leading-relaxed">
                      All submitted stories are forwarded to the Admin editorial queue. Once reviewed and approved, the article is published across StarNews India immediately.
                    </p>
                  </div>

                  <div className="p-4 rounded-xl border border-red-100 bg-red-50/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-sm text-red-900">Need Immediate Assistance?</p>
                      <p className="text-xs text-red-700 mt-0.5">Contact the central newsdesk for urgent breaking updates.</p>
                    </div>
                    <Button
                      type="button"
                      onClick={() => toast({ title: 'Editorial Desk Contact', description: 'Email editorial@starnews.in for urgent desk updates.' })}
                      className="bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-semibold h-9 w-full sm:w-auto cursor-pointer"
                    >
                      Contact Newsdesk
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}

        </main>

        {/* ─── RIGHT SIDEBAR (Below content on mobile/tablet | 3rd sticky col on desktop) ─── */}
        <aside className="w-full lg:w-72 xl:w-80 shrink-0 p-3.5 sm:p-6 lg:p-8 lg:pl-0 space-y-5 lg:overflow-y-auto border-t lg:border-t-0 border-gray-200/70">

          {/* Card 1: Every story matters (With thick red left accent) */}
          <div className="bg-white rounded-2xl border border-gray-200/80 border-l-4 border-l-red-600 p-5 shadow-sm">
            <h4 className="text-sm font-bold text-red-600">Every story matters.</h4>
            <p className="text-xs text-gray-500 mt-1 leading-relaxed">
              Help us bring the truth to people, faster.
            </p>
          </div>

          {/* Card 2: Your Contributions / AT A GLANCE (4 Metrics) */}
          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-sm">
            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-7 h-7 rounded-lg bg-red-50 text-red-600 flex items-center justify-center shrink-0">
                <BarChart2 className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-gray-900 leading-tight">Your Contributions</h4>
                <p className="text-[9px] font-bold text-gray-400 uppercase tracking-wider">AT A GLANCE</p>
              </div>
            </div>

            {/* 4 Stat Boxes (4-column grid) */}
            <div className="grid grid-cols-4 gap-1.5 sm:gap-2 pt-1">

              <div className="text-center p-2 rounded-xl bg-gray-50/80 border border-gray-100">
                <span className="text-lg font-black text-gray-900 block leading-tight">{totalSubmissionsCount}</span>
                <span className="text-[9px] sm:text-[10px] font-semibold text-gray-400 block mt-0.5 leading-tight">Total</span>
              </div>

              <div className="text-center p-2 rounded-xl bg-emerald-50/60 border border-emerald-100">
                <span className="text-lg font-black text-emerald-700 block leading-tight">{publishedCount}</span>
                <span className="text-[9px] sm:text-[10px] font-semibold text-emerald-600 block mt-0.5 leading-tight">Published</span>
              </div>

              <div className="text-center p-2 rounded-xl bg-amber-50/60 border border-amber-100">
                <span className="text-lg font-black text-amber-700 block leading-tight">{inReviewCount}</span>
                <span className="text-[9px] sm:text-[10px] font-semibold text-amber-600 block mt-0.5 leading-tight">In Review</span>
              </div>

              <div className="text-center p-2 rounded-xl bg-red-50/60 border border-red-100">
                <span className="text-lg font-black text-red-700 block leading-tight">{rejectedCount}</span>
                <span className="text-[9px] sm:text-[10px] font-semibold text-red-600 block mt-0.5 leading-tight">Rejected</span>
              </div>

            </div>
          </div>

          {/* Card 3: Quick Actions */}
          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-3">
              <Zap className="w-4 h-4 text-red-600" />
              <h4 className="text-xs font-bold text-gray-900 uppercase tracking-wider">Quick Actions</h4>
            </div>

            <div className="space-y-1">

              <button
                type="button"
                onClick={() => { setEditingNewsItem(null); switchTab('submit-news') }}
                className="w-full text-left p-2.5 rounded-xl hover:bg-gray-50 transition-colors flex items-center justify-between group cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <FileText className="w-4 h-4 text-gray-400 group-hover:text-red-600 transition-colors" />
                  <div>
                    <p className="text-xs font-bold text-gray-800 group-hover:text-red-600 transition-colors">Submit News Article</p>
                    <p className="text-[10px] text-gray-400">Share a new story</p>
                  </div>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-gray-300 group-hover:text-red-600 transition-colors" />
              </button>

              <button
                type="button"
                onClick={() => switchTab('my-news')}
                className="w-full text-left p-2.5 rounded-xl hover:bg-gray-50 transition-colors flex items-center justify-between group cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Clock className="w-4 h-4 text-gray-400 group-hover:text-red-600 transition-colors" />
                  <div>
                    <p className="text-xs font-bold text-gray-800 group-hover:text-red-600 transition-colors">View My Submissions</p>
                    <p className="text-[10px] text-gray-400">Track your submitted news</p>
                  </div>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-gray-300 group-hover:text-red-600 transition-colors" />
              </button>

              <button
                type="button"
                onClick={() => switchTab('breaking-ticker')}
                className="w-full text-left p-2.5 rounded-xl hover:bg-gray-50 transition-colors flex items-center justify-between group cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Radio className="w-4 h-4 text-gray-400 group-hover:text-red-600 transition-colors" />
                  <div>
                    <p className="text-xs font-bold text-gray-800 group-hover:text-red-600 transition-colors">Breaking Ticker</p>
                    <p className="text-[10px] text-gray-400">Check active breaking news</p>
                  </div>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-gray-300 group-hover:text-red-600 transition-colors" />
              </button>

              <button
                type="button"
                onClick={() => switchTab('my-papers')}
                className="w-full text-left p-2.5 rounded-xl hover:bg-gray-50 transition-colors flex items-center justify-between group cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Newspaper className="w-4 h-4 text-gray-400 group-hover:text-red-600 transition-colors" />
                  <div>
                    <p className="text-xs font-bold text-gray-800 group-hover:text-red-600 transition-colors">E-Newspapers</p>
                    <p className="text-[10px] text-gray-400">View latest editions</p>
                  </div>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-gray-300 group-hover:text-red-600 transition-colors" />
              </button>

            </div>
          </div>

          {/* Card 4: Need Help? */}
          <div className="bg-white rounded-2xl border border-gray-200/80 p-5 shadow-sm text-center">
            <div className="w-8 h-8 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-2 font-bold text-sm">
              ?
            </div>
            <h4 className="text-xs font-bold text-gray-900">Need Help?</h4>
            <p className="text-[11px] text-gray-400 mt-0.5">We&apos;re here for you.</p>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => switchTab('help-support')}
              className="mt-3 w-full rounded-xl border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50 flex items-center justify-center gap-1.5 h-9 cursor-pointer"
            >
              <span>Visit Help Center</span>
              <ExternalLink className="w-3 h-3" />
            </Button>
          </div>

        </aside>

      </div>

      {/* ─── SUBMISSION DETAIL MODAL ─── */}
      {selectedSubmission && (
        <div
          className="fixed inset-0 bg-gray-900/40 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-6"
          onClick={() => setSelectedSubmission(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-hidden shadow-2xl flex flex-col animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 sm:p-5 border-b border-gray-100 bg-gray-50/80">
              <div className="flex items-center gap-2.5">
                <Badge className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border-none ${selectedSubmission.approvalStatus === 'approved'
                  ? 'bg-emerald-50 text-emerald-700'
                  : selectedSubmission.approvalStatus === 'rejected'
                    ? 'bg-red-50 text-red-700'
                    : 'bg-amber-50 text-amber-700'
                  }`}>
                  {selectedSubmission.approvalStatus || 'pending'}
                </Badge>
                <span className="text-xs font-semibold text-gray-500">
                  {selectedSubmission.categoryId || selectedSubmission.category || 'City News'}
                </span>
              </div>
              <button
                type="button"
                aria-label="Close submission preview"
                className="h-8 w-8 rounded-full hover:bg-gray-200 flex items-center justify-center text-gray-400 hover:text-gray-600 cursor-pointer"
                onClick={() => setSelectedSubmission(null)}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Scroll Area */}
            <div className="p-4 sm:p-6 overflow-y-auto custom-scrollbar flex-1 space-y-4">
              <h3 className="text-xl font-bold text-gray-900 leading-snug">
                {getArticleTitle(selectedSubmission)}
              </h3>

              {(() => {
                const modalCover = resolveArticleThumbnail(selectedSubmission)
                const modalYt = resolveArticleYoutubeUrl(selectedSubmission)
                const modalFb = resolveArticleFacebookUrl(selectedSubmission)
                return (
                  <>
                    {modalCover && (
                      <div className="rounded-xl overflow-hidden border border-gray-100">
                        <img
                          src={proxyImageUrl(modalCover)}
                          className="w-full max-h-[300px] object-cover"
                          alt=""
                        />
                      </div>
                    )}
                    {(modalYt || modalFb) && (
                      <div className="flex flex-wrap gap-2">
                        {modalYt && (
                          <a
                            href={modalYt}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 px-3 py-1.5 rounded-lg hover:bg-red-100 break-all"
                          >
                            <Youtube className="w-4 h-4 shrink-0" />
                            <span>{modalYt}</span>
                          </a>
                        )}
                        {modalFb && (
                          <a
                            href={modalFb}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-lg hover:bg-blue-100 break-all"
                          >
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            <span>{modalFb}</span>
                          </a>
                        )}
                      </div>
                    )}
                  </>
                )
              })()}

              <div
                className="article-prose-content text-sm text-gray-700 leading-relaxed"
                dangerouslySetInnerHTML={{
                  __html: hydrateInlineMediaLinks(
                    DOMPurify.sanitize(formatArticleHtml(getArticleContent(selectedSubmission) || ''), {
                      ALLOWED_TAGS: ['p', 'br', 'b', 'i', 'em', 'strong', 'u', 's', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'a', 'blockquote', 'span', 'div', 'img', 'figure', 'figcaption', 'font', 'mark'],
                      ALLOWED_ATTR: ['href', 'target', 'rel', 'src', 'alt', 'class', 'style', 'title', 'size', 'color'],
                    }),
                    { interactiveVideo: true, proxyImage: proxyImageUrl }
                  ),
                }}
              />
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-gray-100 bg-gray-50/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-xs text-gray-400 font-medium">
                Submitted on {new Date(selectedSubmission.createdAt || Date.now()).toLocaleDateString()}
              </span>
              <div className="flex items-center justify-end gap-2 w-full sm:w-auto">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-xl border-gray-200 text-xs font-semibold h-9 cursor-pointer"
                  onClick={() => setSelectedSubmission(null)}
                >
                  Close
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold h-9 cursor-pointer"
                  onClick={() => { handleEditNews(selectedSubmission); setSelectedSubmission(null) }}
                >
                  <Edit className="w-3.5 h-3.5 mr-1.5" /> Edit Story
                </Button>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* ─── PROFILE PHOTO FACE-CROP MODAL ─── */}
      {cropModal && (() => {
        const frameSize = 240
        const rect = cropModal.naturalWidth > 0
          ? computeProfileCropRect({
              naturalWidth: cropModal.naturalWidth,
              naturalHeight: cropModal.naturalHeight,
              frameSize,
              zoom: cropModal.zoom,
              offsetX: cropModal.offsetX,
              offsetY: cropModal.offsetY,
            })
          : null

        return (
          <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4 animate-in fade-in">
            <div className="bg-white rounded-2xl max-w-md w-full max-h-[92vh] flex flex-col shadow-2xl border border-gray-200 overflow-hidden">
              <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-gray-100 flex items-center justify-between shrink-0">
                <div>
                  <h3 className="font-bold text-gray-900 text-sm">Crop Profile Photo</h3>
                  <p className="text-[11px] text-gray-500">Drag photo &amp; zoom to center your face inside the circle</p>
                </div>
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={closeCropModal}
                  className="p-1.5 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg cursor-pointer"
                  aria-label="Close crop modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-5 flex-1 overflow-y-auto flex flex-col items-center gap-4">
                <div
                  className="relative rounded-2xl overflow-hidden bg-slate-900 border border-gray-200 touch-none select-none cursor-grab active:cursor-grabbing"
                  style={{ width: `${frameSize}px`, height: `${frameSize}px` }}
                  onPointerDown={(e) => {
                    if (!rect || uploadingAvatar) return
                    e.currentTarget.setPointerCapture?.(e.pointerId)
                    cropDragRef.current = {
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: rect.clampedX,
                      origY: rect.clampedY,
                    }
                  }}
                  onPointerMove={(e) => {
                    if (!cropDragRef.current || !cropModal.naturalWidth) return
                    const dx = e.clientX - cropDragRef.current.startX
                    const dy = e.clientY - cropDragRef.current.startY
                    const next = computeProfileCropRect({
                      naturalWidth: cropModal.naturalWidth,
                      naturalHeight: cropModal.naturalHeight,
                      frameSize,
                      zoom: cropModal.zoom,
                      offsetX: cropDragRef.current.origX + dx,
                      offsetY: cropDragRef.current.origY + dy,
                    })
                    setCropModal((prev) => prev ? { ...prev, offsetX: next.clampedX, offsetY: next.clampedY } : prev)
                  }}
                  onPointerUp={() => { cropDragRef.current = null }}
                  onPointerCancel={() => { cropDragRef.current = null }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cropModal.objectUrl}
                    alt="Crop preview"
                    draggable={false}
                    onLoad={(e) => {
                      const imgEl = e.currentTarget
                      setCropModal((prev) => prev ? {
                        ...prev,
                        naturalWidth: imgEl.naturalWidth || frameSize,
                        naturalHeight: imgEl.naturalHeight || frameSize,
                      } : prev)
                    }}
                    style={rect ? {
                      position: 'absolute',
                      left: `${rect.imgLeft}px`,
                      top: `${rect.imgTop}px`,
                      width: `${rect.dispW}px`,
                      height: `${rect.dispH}px`,
                      maxWidth: 'none',
                      pointerEvents: 'none',
                    } : { width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none' }}
                  />
                  {/* Circular face-guide mask */}
                  <div
                    className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-white/90"
                    style={{ boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.55)' }}
                  />
                </div>

                {/* Zoom & Reset Controls */}
                <div className="w-full space-y-2">
                  <div className="flex items-center justify-between text-xs text-gray-600 font-semibold">
                    <span>Zoom ({cropModal.zoom.toFixed(1)}×)</span>
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={() => setCropModal((prev) => prev ? { ...prev, zoom: 1, offsetX: 0, offsetY: 0 } : prev)}
                      className="text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                    >
                      Reset Position
                    </button>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={() => setCropModal((prev) => prev ? { ...prev, zoom: Math.max(1, +(prev.zoom - 0.2).toFixed(2)) } : prev)}
                      className="w-8 h-8 rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 font-bold text-sm cursor-pointer"
                      aria-label="Zoom out"
                    >
                      −
                    </button>
                    <input
                      type="range"
                      min="1"
                      max="3.5"
                      step="0.05"
                      value={cropModal.zoom}
                      disabled={uploadingAvatar}
                      onChange={(e) => {
                        const nextZoom = parseFloat(e.target.value) || 1
                        setCropModal((prev) => {
                          if (!prev) return prev
                          const next = prev.naturalWidth
                            ? computeProfileCropRect({
                                naturalWidth: prev.naturalWidth,
                                naturalHeight: prev.naturalHeight,
                                frameSize,
                                zoom: nextZoom,
                                offsetX: prev.offsetX,
                                offsetY: prev.offsetY,
                              })
                            : { clampedX: 0, clampedY: 0 }
                          return { ...prev, zoom: nextZoom, offsetX: next.clampedX, offsetY: next.clampedY }
                        })
                      }}
                      className="flex-1 accent-red-600 cursor-pointer"
                    />
                    <button
                      type="button"
                      disabled={uploadingAvatar}
                      onClick={() => setCropModal((prev) => prev ? { ...prev, zoom: Math.min(3.5, +(prev.zoom + 0.2).toFixed(2)) } : prev)}
                      className="w-8 h-8 rounded-lg border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 font-bold text-sm cursor-pointer"
                      aria-label="Zoom in"
                    >
                      +
                    </button>
                  </div>
                  <p className="text-[11px] text-center text-gray-500">
                    Selected file: {formatFileSize(cropModal.file.size)} • Will save cropped under {PROFILE_IMAGE_MAX_OUTPUT_KB}KB
                  </p>
                </div>
              </div>

              <div className="px-5 py-3.5 border-t border-gray-100 bg-gray-50/80 flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={uploadingAvatar}
                  onClick={closeCropModal}
                  className="rounded-xl text-xs font-semibold h-9 cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={uploadingAvatar || !cropModal.naturalWidth}
                  onClick={handleConfirmCroppedPhoto}
                  className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold h-9 px-4 cursor-pointer"
                >
                  {uploadingAvatar ? (
                    <span className="flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving...</span>
                  ) : (
                    'Crop & Save Photo'
                  )}
                </Button>
              </div>
            </div>
          </div>
        )
      })()}

    </div>
  )
}

export default ReporterDashboard
