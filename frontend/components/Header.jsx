'use client'

import { useState, useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Menu, X, Home, Newspaper, Building2, FileText, Tag, Shield, LogOut, LogIn, Search, ChevronDown, Briefcase, UserPlus, Globe, MapPin, Zap, Loader2, Upload, IndianRupee, Sparkles, CheckCircle, ExternalLink } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import VideoLogo from '@/components/VideoLogo'
import { useLanguage } from '@/contexts/LanguageContext'
import { useToast } from '@/hooks/use-toast'
import { getLocalizedText } from '@/lib/newsData'
import { compressImageFile, formatFileSize } from '@/lib/imageCompress'

const CLASSIFIED_CATEGORIES = [
  'IT Jobs', 'Real Estate', 'Vehicles', 'Electronics', 'Furniture', 'Fashion', 'Services', 'Other'
]

const BUSINESS_CATEGORIES = [
  'Restaurant', 'Cafe', 'Electronics', 'Fashion', 'Healthcare', 'Education',
  'Fitness', 'Beauty & Spa', 'Real Estate', 'Automotive', 'Services', 'Other'
]

const ROLES = { REPORTER: 'reporter', SUPER_ADMIN: 'super_admin', ADVERTISER: 'advertiser' }
const ADMIN_EMAILS = [
  'riyaz@starnews.com',
  'admin@starnews.local',
  'talukdaraman24@gmail.com',
  'arthomepune@gmail.com'
]

// Social Media Icons
const FacebookIcon = () => (
  <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" /></svg>
)

const WhatsAppIcon = () => (
  <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" /></svg>
)

const InstagramIcon = () => (
  <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z" /></svg>
)

const YouTubeIcon = () => (
  <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24"><path d="M23.498 6.186a3.016 3.016 0 00-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 00.502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 002.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 002.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" /></svg>
)

const TwitterIcon = () => (
  <svg className="h-5 w-5" fill="currentColor" viewBox="0 0 24 24"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>
)

// Star News Social Media Links
const SOCIAL_LINKS = {
  facebook: 'https://www.facebook.com/share/1Fd1BR94tW/',
  whatsapp: 'https://wa.me/917020873300',
  instagram: 'https://www.instagram.com/star_news__india?igsh=YWE2Z2FkeGV6cXA3',
  youtube: 'https://youtube.com/@starnewsindialive?si=RT7VECpD5H4HiyP2',
  twitter: ''
}

// Numbered section header for the Post Your Ad forms; turns green when the
// section's required fields are filled (visual guide only, validation unchanged).
const FormStep = ({ n, done, label }) => (
  <div className="flex items-center gap-2.5 pt-2 first:pt-0">
    <span className={`w-6 h-6 rounded-full text-[11px] font-black flex items-center justify-center transition-colors duration-200 ${done ? 'bg-emerald-500 text-white' : 'bg-gray-100 text-gray-500'}`}>
      {done ? '✓' : n}
    </span>
    <span className="text-[13px] font-bold text-gray-900">{label}</span>
    <span className="flex-1 h-px bg-gray-100" />
  </div>
)

const Header = ({ user, currentView, setCurrentView, handleLogout, setSelectedArticle }) => {
  const [mounted, setMounted] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [allNewsOpen, setAllNewsOpen] = useState(false)
  const [promoteDialogOpen, setPromoteDialogOpen] = useState(false)

  // Search state
  const [searchModalOpen, setSearchModalOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)
  const searchInputRef = useRef(null)

  // Post Your Ad / Promote Business State
  const [postAdTab, setPostAdTab] = useState('classified')
  const [businessOnlyMode, setBusinessOnlyMode] = useState(false)

  const [classifiedForm, setClassifiedForm] = useState({
    title: '',
    category: 'Other',
    price: '',
    phone: '',
    location: '',
    description: '',
    images: []
  })
  const [classifiedPreviews, setClassifiedPreviews] = useState([])
  const [submittingClassified, setSubmittingClassified] = useState(false)
  const classifiedFileInputRef = useRef(null)

  const [businessForm, setBusinessForm] = useState({
    businessName: '',
    ownerName: '',
    category: 'Services',
    phone: '',
    whatsapp: '',
    email: '',
    address: '',
    description: '',
    coverImage: '',
    images: []
  })
  const [uploadingBusinessImages, setUploadingBusinessImages] = useState(false)
  const businessGalleryInputRef = useRef(null)
  const [businessCoverPreview, setBusinessCoverPreview] = useState('')
  const [submittingBusiness, setSubmittingBusiness] = useState(false)
  const businessCoverInputRef = useRef(null)

  const [reporterForm, setReporterForm] = useState({
    name: '',
    phone: '',
    email: '',
    experience: '',
    portfolio: '',
    message: ''
  })
  const [reporterDialogOpen, setReporterDialogOpen] = useState(false)
  const [submittingReporter, setSubmittingReporter] = useState(false)
  const [reporterSubmitted, setReporterSubmitted] = useState(false)
  const REPORTER_GOOGLE_FORM_URL = (process.env.NEXT_PUBLIC_REPORTER_GOOGLE_FORM_URL || 'https://forms.gle/MRDCbZL3mVqJACxa8').trim()

  // Use language context
  const { language, changeLanguage, t, languageOptions } = useLanguage()
  const { toast } = useToast()

  const userRoleLower = String(user?.role || '').toLowerCase().trim()
  const userEmailLower = String(user?.email || '').toLowerCase().trim()
  const isAdminUser = !!user && (
    userRoleLower === 'super_admin' ||
    userRoleLower === 'admin' ||
    userRoleLower === 'superadmin' ||
    ADMIN_EMAILS.includes(userEmailLower)
  )

  useEffect(() => {
    setMounted(true)
  }, [])

  // Live search debounce
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([])
      setSearching(false)
      setHasSearched(false)
      return
    }

    setSearching(true)
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/news?search=${encodeURIComponent(searchQuery.trim())}&limit=20`)
        const data = await res.json()
        const articles = Array.isArray(data) ? data : (data.articles || data.news || [])
        setSearchResults(articles.filter(a => a && (a.status === 'approved' || !a.status)))
      } catch (err) {
        console.error('Search error:', err)
        setSearchResults([])
      } finally {
        setSearching(false)
        setHasSearched(true)
      }
    }, 300)

    return () => clearTimeout(timer)
  }, [searchQuery])

  // Global Ctrl+K / Cmd+K listener
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setSearchModalOpen(prev => !prev)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  // Focus input when opened
  useEffect(() => {
    if (searchModalOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus()
      }, 100)
    } else {
      setSearchQuery('')
      setSearchResults([])
      setHasSearched(false)
    }
  }, [searchModalOpen])

  const handleSelectArticle = (article) => {
    setSearchModalOpen(false)
    if (setSelectedArticle) {
      setSelectedArticle(article)
    }
    if (typeof window !== 'undefined') {
      window.history.pushState({ view: 'news-detail', article }, '', `/news/${article.id}`)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
    setCurrentView('news-detail')
  }

  const handleViewAllInNews = () => {
    setSearchModalOpen(false)
    if (searchQuery.trim()) {
      localStorage.setItem('searchQuery', searchQuery.trim())
      window.dispatchEvent(new CustomEvent('searchQueryChange', { detail: searchQuery.trim() }))
    }
    setCurrentView('news')
  }

  const handleCategoryClick = (category) => {
    setCurrentView('news')
    localStorage.setItem('selectedCategory', category)
    window.dispatchEvent(new Event('categoryChange'))
    setAllNewsOpen(false)
  }

  // Global listener to open Post Your Ad dialog from any button on site
  useEffect(() => {
    const handleOpen = (e) => {
      if (e?.detail?.tab) {
        setPostAdTab(e.detail.tab)
      }
      setBusinessOnlyMode(Boolean(e?.detail?.businessOnly))
      setPromoteDialogOpen(true)
    }
    window.addEventListener('openPostAdModal', handleOpen)
    return () => window.removeEventListener('openPostAdModal', handleOpen)
  }, [])

  // Shared public image uploader: compresses large files, uploads, returns the hosted URL
  const uploadPublicImage = async (file) => {
    let fileToUpload = file
    if (file.size > 300 * 1024) {
      const result = await compressImageFile(file, { maxSizeKB: 300 })
      fileToUpload = new File([result.blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' })
    }
    const formDataUpload = new FormData()
    formDataUpload.append('file', fileToUpload)
    const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null
    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formDataUpload
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.url) throw new Error(data.error || 'Failed to upload image')
    return data.url
  }

  // Classified Ad Image Upload
  const handleClassifiedImageUpload = async (e) => {
    const files = Array.from(e.target.files || []).filter(f => f.type.startsWith('image/'))
    e.target.value = ''
    if (files.length === 0) return

    if (classifiedForm.images.length + files.length > 8) {
      alert('Maximum 8 images allowed')
      return
    }

    for (const file of files) {
      try {
        const url = await uploadPublicImage(file)
        // Keep previews and uploaded URLs in lockstep so removal by index stays correct
        setClassifiedForm(prev => ({ ...prev, images: [...prev.images, url] }))
        setClassifiedPreviews(prev => [...prev, url])
      } catch (err) {
        console.error('Image upload failed:', err)
        alert(err.message || 'Failed to upload image')
      }
    }
  }

  const removeClassifiedImage = (idx) => {
    setClassifiedForm(prev => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== idx)
    }))
    setClassifiedPreviews(prev => prev.filter((_, i) => i !== idx))
  }

  // Business Cover Image Upload
  const handleBusinessCoverUpload = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !file.type.startsWith('image/')) return

    setUploadingBusinessImages(true)
    try {
      const url = await uploadPublicImage(file)
      setBusinessCoverPreview(url)
      setBusinessForm(prev => ({ ...prev, coverImage: url }))
    } catch (err) {
      console.error('Cover upload failed:', err)
      alert(err.message || 'Failed to upload cover image')
    } finally {
      setUploadingBusinessImages(false)
    }
  }

  // Business Gallery (additional images) Upload
  const MAX_BUSINESS_GALLERY = 6
  const handleBusinessGalleryUpload = async (e) => {
    const files = Array.from(e.target.files || []).filter(f => f.type.startsWith('image/'))
    e.target.value = ''
    if (files.length === 0) return

    if ((businessForm.images?.length || 0) + files.length > MAX_BUSINESS_GALLERY) {
      alert(`Maximum ${MAX_BUSINESS_GALLERY} additional images allowed`)
      return
    }

    setUploadingBusinessImages(true)
    try {
      for (const file of files) {
        try {
          const url = await uploadPublicImage(file)
          setBusinessForm(prev => ({ ...prev, images: [...(prev.images || []), url] }))
        } catch (err) {
          console.error('Gallery upload failed:', err)
          alert(err.message || 'Failed to upload image')
        }
      }
    } finally {
      setUploadingBusinessImages(false)
    }
  }

  const removeBusinessGalleryImage = (idx) => {
    setBusinessForm(prev => ({ ...prev, images: (prev.images || []).filter((_, i) => i !== idx) }))
  }

  // Handle Classified Submit
  const handleClassifiedSubmit = async (e) => {
    e.preventDefault()
    if (!classifiedForm.title?.trim() || !classifiedForm.price?.trim() || !classifiedForm.phone?.trim() || !classifiedForm.location?.trim()) {
      alert('Please fill in all required fields: Title, Category, Price, Phone, and Location.')
      return
    }

    setSubmittingClassified(true)
    try {
      const res = await fetch('/api/classifieds/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(classifiedForm)
      })
      const data = await res.json()
      if (res.ok) {
        alert('Success! Your classified ad has been submitted and is sent to the Admin Dashboard for approval.')
        setPromoteDialogOpen(false)
        setClassifiedForm({
          title: '',
          category: 'Other',
          price: '',
          phone: '',
          location: '',
          description: '',
          images: []
        })
        setClassifiedPreviews([])
      } else {
        alert(data.error || 'Failed to submit classified ad. Please try again.')
      }
    } catch (err) {
      console.error('Classified submission error:', err)
      alert('Something went wrong. Please try again later.')
    } finally {
      setSubmittingClassified(false)
    }
  }

  // Handle Business Submit
  const handleBusinessSubmit = async (e) => {
    e.preventDefault()
    if (!businessForm.businessName?.trim() || !businessForm.phone?.trim() || !businessForm.address?.trim()) {
      alert('Please fill in required fields: Business Name, Phone, and Address.')
      return
    }

    if (uploadingBusinessImages) {
      alert('Please wait for images to finish uploading.')
      return
    }

    setSubmittingBusiness(true)
    try {
      const res = await fetch('/api/businesses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(businessForm)
      })
      const data = await res.json()
      if (res.ok) {
        alert(`Success! Your business "${businessForm.businessName}" has been submitted and sent to the Admin pending business queue for approval.`)
        setPromoteDialogOpen(false)
        setBusinessForm({
          businessName: '',
          ownerName: '',
          category: 'Services',
          phone: '',
          whatsapp: '',
          email: '',
          address: '',
          description: '',
          coverImage: '',
          images: []
        })
        setBusinessCoverPreview('')
      } else {
        alert(data.error || 'Failed to submit business listing. Please try again.')
      }
    } catch (err) {
      console.error('Business promotion error:', err)
      alert('Something went wrong. Please try again later.')
    } finally {
      setSubmittingBusiness(false)
    }
  }

  const handleReporterSubmit = async (e) => {
    e.preventDefault()
    if (!reporterForm.name || !reporterForm.phone || !reporterForm.email) {
      alert('Please fill in all required fields.')
      return
    }
    setSubmittingReporter(true)
    try {
      const res = await fetch('/api/reporter-applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: reporterForm.name,
          phone: reporterForm.phone,
          email: reporterForm.email,
          experience: reporterForm.experience,
          portfolio: reporterForm.portfolio,
          reason: reporterForm.message
        })
      })
      const data = await res.json()
      if (res.ok) {
        setReporterSubmitted(true)
        setReporterForm({ name: '', phone: '', email: '', experience: '', portfolio: '', message: '' })
      } else {
        alert(data.error || 'Failed to submit application. Please try again.')
      }
    } catch (err) {
      console.error('Reporter application error:', err)
      alert('Something went wrong. Please try again later.')
    } finally {
      setSubmittingReporter(false)
    }
  }

  const handleReporterDialogChange = (open) => {
    setReporterDialogOpen(open)
    if (!open) {
      setReporterSubmitted(false)
    }
  }

  return (
    <>
      {/* --- ULTRA PREMIUM DESKTOP HEADER --- */}
      <div className="hidden lg:block relative">
        {/* Thin red accent line at the very top */}
        <div className="h-[3px] bg-gradient-to-r from-[#E53935] via-[#FF5252] to-[#E53935]" />

        {/* Clean top banner with subtle gradient */}
        <div style={{ background: 'linear-gradient(180deg, #ffffff 0%, #f9fafb 100%)' }}>
          <div className="container mx-auto px-6">
            <div className="flex items-center justify-between py-1.5">
              {/* LEFT: Logo + Date */}
              <div className="flex items-center gap-5">
                <div className="flex items-center cursor-pointer group" onClick={() => setCurrentView('home')}>
                  <div className="flex-shrink-0 h-[52px] w-[150px] p-0 group cursor-pointer relative overflow-hidden flex items-center justify-center">
                    <VideoLogo className="h-full w-full transition-transform duration-300 group-hover:scale-105" />
                  </div>
                </div>
                {/* Date display */}
                <div className="hidden xl:flex flex-col pl-5 border-l border-gray-200 min-w-[140px]" suppressHydrationWarning>
                  {mounted ? (
                    <>
                      <span className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider" suppressHydrationWarning>
                        {new Date().toLocaleDateString(language === 'hi' ? 'hi-IN' : language === 'mr' ? 'mr-IN' : 'en-US', { weekday: 'long' })}
                      </span>
                      <span className="text-[13px] font-bold text-gray-700 tracking-tight" suppressHydrationWarning>
                        {new Date().toLocaleDateString(language === 'hi' ? 'hi-IN' : language === 'mr' ? 'mr-IN' : 'en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
                      </span>
                    </>
                  ) : (
                    <div className="h-8 w-28 bg-gray-50/50 rounded" />
                  )}
                </div>
              </div>

              {/* RIGHT: Search, Social Media & Profile — clean & refined */}
              <div className="flex items-center gap-4">


                {/* Social icons in a subtle pill container */}
                <div className="flex items-center gap-2 bg-gray-50 border border-gray-100 rounded-full px-3 py-1.5">
                  <a href={SOCIAL_LINKS.facebook} target="_blank" rel="noopener noreferrer" className="w-8 h-8 flex items-center justify-center rounded-full text-gray-400 hover:text-white hover:bg-[#1877F2] transition-all duration-200"><FacebookIcon /></a>
                  <a href={SOCIAL_LINKS.whatsapp} target="_blank" rel="noopener noreferrer" className="w-8 h-8 flex items-center justify-center rounded-full text-gray-400 hover:text-white hover:bg-[#25D366] transition-all duration-200"><WhatsAppIcon /></a>
                  <a href={SOCIAL_LINKS.instagram} target="_blank" rel="noopener noreferrer" className="w-8 h-8 flex items-center justify-center rounded-full text-gray-400 hover:text-white hover:bg-[#E4405F] transition-all duration-200"><InstagramIcon /></a>
                  <a href={SOCIAL_LINKS.youtube} target="_blank" rel="noopener noreferrer" className="w-8 h-8 flex items-center justify-center rounded-full text-gray-400 hover:text-white hover:bg-[#FF0000] transition-all duration-200"><YouTubeIcon /></a>
                </div>

                <div className="w-px h-8 bg-gray-200" />

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" className="font-semibold tracking-tight text-gray-600 hover:bg-gray-50 rounded-full px-3">
                      <Globe className="h-4 w-4 mr-1.5 text-gray-400" />
                      {languageOptions.find(l => l.code === language)?.label || 'हिं'}
                      <ChevronDown className="h-3 w-3 ml-1 opacity-40" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48 rounded-xl shadow-xl border-gray-100">
                    {languageOptions.map((lang) => (
                      <DropdownMenuItem
                        key={lang.code}
                        onClick={() => changeLanguage(lang.code)}
                        className={`flex items-center justify-between rounded-lg ${language === lang.code ? 'bg-red-50 font-bold text-red-600' : ''}`}
                      >
                        <span>{lang.fullName}</span>
                        {language === lang.code && <div className="w-1.5 h-1.5 rounded-full bg-red-600" />}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>

                {user ? (
                  <>
                    <div className="w-px h-8 bg-gray-200" />
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button className="flex items-center gap-2.5 hover:opacity-80 transition-opacity">
                          <Avatar className="h-9 w-9 ring-2 ring-gray-100"><AvatarImage src={user.profileImage} /><AvatarFallback className="bg-red-600 text-white text-xs font-bold">{user.name?.[0]}</AvatarFallback></Avatar>
                          <span className="text-sm font-semibold text-gray-700">{user.name}</span>
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-56 rounded-xl shadow-xl border-gray-100">
                        <DropdownMenuLabel className="flex flex-col">
                          <span className="text-sm font-bold">{user.name}</span>
                          <span className="text-xs text-gray-500">{user.email}</span>
                        </DropdownMenuLabel>
                        <DropdownMenuSeparator />
                        {isAdminUser && (
                          <DropdownMenuItem onClick={() => setCurrentView('admin-dashboard')} className="rounded-lg font-semibold text-slate-800">
                            <Shield className="mr-2 h-4 w-4 text-red-600" />Admin Dashboard
                          </DropdownMenuItem>
                        )}
                        {user.role === ROLES.REPORTER && <DropdownMenuItem onClick={() => setCurrentView('reporter-dashboard')} className="rounded-lg"><Newspaper className="mr-2 h-4 w-4" />{t('reporterDashboard')}</DropdownMenuItem>}
                        {user.role === ROLES.ADVERTISER && <DropdownMenuItem onClick={() => setCurrentView('advertiser-dashboard')} className="rounded-lg"><Briefcase className="mr-2 h-4 w-4" />Advertiser Dashboard</DropdownMenuItem>}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={handleLogout} className="text-red-600 focus:text-red-600 rounded-lg"><LogOut className="mr-2 h-4 w-4" />{t('logout')}</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </>
                ) : (
                  <>
                    <div className="w-px h-8 bg-gray-200" />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentView('login')}
                      className="border-gray-200 text-gray-700 hover:text-red-600 hover:border-red-200 hover:bg-red-50 rounded-full font-semibold px-4 h-9 shadow-sm"
                    >
                      <LogIn className="h-4 w-4 mr-1.5 text-red-600" /> {t('login') || 'Login'}
                    </Button>
                  </>
                )}
              </div>
            </div>
          </div>
          {/* Bottom border separator before nav */}
          <div className="h-px bg-gradient-to-r from-transparent via-gray-200 to-transparent" />
        </div>
      </div>

      <header className="hidden lg:block bg-[#E53935]/95 backdrop-blur-xl backdrop-saturate-150 sticky top-0 z-50">
        <div className="container mx-auto px-6">
          <nav className="flex items-center justify-between h-11">
            {/* Left: Navigation Links with subtle dividers */}
            <div className="flex items-center h-full">
              <button
                onClick={() => setCurrentView('home')}
                className={`relative text-[13px] font-semibold tracking-wide px-4 h-full flex items-center text-white/95 hover:text-white transition-all duration-200 ${currentView === 'home' ? 'after:absolute after:bottom-0 after:left-2 after:right-2 after:h-[2px] after:bg-white after:rounded-full' : 'hover:after:absolute hover:after:bottom-0 hover:after:left-2 hover:after:right-2 hover:after:h-[2px] hover:after:bg-white/40 hover:after:rounded-full'}`}
              >
                {t('home')}
              </button>
              <div className="w-px h-4 bg-white/20" />
              <DropdownMenu open={allNewsOpen} onOpenChange={setAllNewsOpen}>
                <DropdownMenuTrigger asChild>
                  <button
                    className={`relative text-[13px] font-semibold tracking-wide px-4 h-full flex items-center gap-1 text-white/95 hover:text-white transition-all duration-200 ${currentView === 'news' ? 'after:absolute after:bottom-0 after:left-2 after:right-2 after:h-[2px] after:bg-white after:rounded-full' : ''}`}
                  >
                    {t('news')}<ChevronDown className="h-3 w-3 opacity-60" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="w-48 rounded-xl shadow-xl border-gray-100 mt-1">
                  <DropdownMenuItem onClick={() => { setCurrentView('news'); localStorage.removeItem('selectedCategory'); setAllNewsOpen(false) }} className="rounded-lg">{t('allNews')}</DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => handleCategoryClick('crime')} className="rounded-lg">{t('crime')}</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleCategoryClick('politics')} className="rounded-lg">{t('politics')}</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleCategoryClick('education')} className="rounded-lg">{t('education')}</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleCategoryClick('sports')} className="rounded-lg">{t('sports')}</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleCategoryClick('entertainment')} className="rounded-lg">{t('entertainment')}</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleCategoryClick('trending')} className="rounded-lg">{t('trending')}</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <div className="w-px h-4 bg-white/20" />
              <button
                onClick={() => setCurrentView('enewspaper')}
                className={`relative text-[13px] font-semibold tracking-wide px-4 h-full flex items-center text-white/95 hover:text-white transition-all duration-200 ${currentView === 'enewspaper' ? 'after:absolute after:bottom-0 after:left-2 after:right-2 after:h-[2px] after:bg-white after:rounded-full' : ''}`}
              >
                {t('eNewspaper')}
              </button>
              <div className="w-px h-4 bg-white/20" />
              <button
                onClick={() => setCurrentView('city')}
                className={`relative text-[13px] font-semibold tracking-wide px-4 h-full flex items-center text-white/95 hover:text-white transition-all duration-200 ${currentView === 'city' ? 'after:absolute after:bottom-0 after:left-2 after:right-2 after:h-[2px] after:bg-white after:rounded-full' : ''}`}
              >
                {t('cityNews')}
              </button>
              <div className="w-px h-4 bg-white/20" />
              <button
                onClick={() => setCurrentView('shorts')}
                className={`relative text-[13px] font-semibold tracking-wide px-4 h-full flex items-center text-white/95 hover:text-white transition-all duration-200 ${currentView === 'shorts' ? 'after:absolute after:bottom-0 after:left-2 after:right-2 after:h-[2px] after:bg-white after:rounded-full' : ''}`}
              >
                {t('shorts') || 'Shorts'}
              </button>
              <div className="w-px h-4 bg-white/20" />
              <button
                onClick={() => setCurrentView('classifieds')}
                className={`relative text-[13px] font-semibold tracking-wide px-4 h-full flex items-center text-white/95 hover:text-white transition-all duration-200 ${currentView === 'classifieds' ? 'after:absolute after:bottom-0 after:left-2 after:right-2 after:h-[2px] after:bg-white after:rounded-full' : ''}`}
              >
                {t('classified')}
              </button>
              <div className="w-px h-4 bg-white/20" />
              <button
                onClick={() => setCurrentView('businesses')}
                className={`relative text-[13px] font-semibold tracking-wide px-4 h-full flex items-center text-white/95 hover:text-white transition-all duration-200 ${currentView === 'businesses' ? 'after:absolute after:bottom-0 after:left-2 after:right-2 after:h-[2px] after:bg-white after:rounded-full' : ''}`}
              >
                {t('businessDirectory')}
              </button>
              <div className="w-px h-4 bg-white/20" />
              <button
                onClick={() => setCurrentView('live-tv')}
                className={`relative text-[13px] font-semibold tracking-wide px-4 h-full flex items-center gap-2 text-white/95 hover:text-white transition-all duration-200 ${currentView === 'live-tv' ? 'after:absolute after:bottom-0 after:left-2 after:right-2 after:h-[2px] after:bg-white after:rounded-full' : ''}`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
                {t('liveTv') || 'Live TV'}
              </button>
            </div>

            {/* Right: Action Buttons — clean white pills */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => setSearchModalOpen(true)}
                className="flex items-center gap-1.5 bg-white/15 hover:bg-white/25 text-white font-bold text-[12px] px-3.5 py-1.5 rounded-full backdrop-blur-sm border border-white/20 transition-all duration-200 shadow-sm cursor-pointer"
                title="Search published articles"
              >
                <Search className="h-3.5 w-3.5 text-white" />
                <span>{t('search') || 'Search'}</span>
              </button>

              <Dialog
                open={promoteDialogOpen}
                onOpenChange={(open) => {
                  setPromoteDialogOpen(open)
                  if (!open) setBusinessOnlyMode(false)
                }}
              >
                <DialogTrigger asChild>
                  <button
                    onClick={() => {
                      setBusinessOnlyMode(false)
                      setPostAdTab('business')
                    }}
                    className="flex items-center gap-1.5 bg-white/95 hover:bg-white text-[#E53935] font-bold text-[12px] px-3.5 py-1.5 rounded-full shadow-sm transition-all duration-200 hover:shadow-md"
                  >
                    <Briefcase className="h-3.5 w-3.5" />{t('promoteYourBusiness')}
                  </button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[560px] max-h-[92dvh] sm:max-h-[90vh] overflow-y-auto rounded-2xl p-6 pb-0 max-sm:top-auto max-sm:bottom-0 max-sm:translate-y-0 max-sm:rounded-b-none max-sm:rounded-t-3xl max-sm:border-x-0 max-sm:border-b-0">
                  <DialogHeader className="mb-2">
                    <DialogTitle className="text-xl font-bold flex items-center gap-2 text-gray-900">
                      {businessOnlyMode ? (
                        <>
                          <Briefcase className="h-5 w-5 text-blue-600" />
                          {t('promoteYourBusinessTitle') || (language === 'mr' ? 'तुमचा व्यवसाय प्रचारित करा' : language === 'hi' ? 'अपना व्यवसाय प्रचारित करें' : 'Promote Your Business')}
                        </>
                      ) : (
                        <>
                          <Tag className="h-5 w-5 text-[#E53935]" />
                          {t('postYourAd') || (language === 'mr' ? 'तुमची जाहिरात पोस्ट करा' : language === 'hi' ? 'अपना विज्ञापन पोस्ट करें' : 'Post Your Ad')}
                        </>
                      )}
                    </DialogTitle>
                    <DialogDescription>
                      {businessOnlyMode
                        ? (t('promoteYourBusinessDesc') || (language === 'mr' ? 'तुमच्या व्यवसायाची यादी StarNews वर प्रचारित करण्यासाठी खालील तपशील भरा.' : language === 'hi' ? 'StarNews बिजनेस डायरेक्टरी में अपना व्यवसाय जोड़ने के लिए विवरण भरें।' : 'Fill in your details and photos to promote your business on StarNews Directory.'))
                        : (language === 'mr' ? 'वर्गीकृत जाहिरात सबमिट करा किंवा तुमच्या व्यवसायाची यादी प्रचारित करा.' : language === 'hi' ? 'वर्गीकृत विज्ञापन सबमिट करें या अपनी व्यावसायिक लिस्टिंग का प्रचार करें।' : 'Submit a classified ad or promote your business directory listing.')}
                    </DialogDescription>
                  </DialogHeader>

                  <Tabs value={businessOnlyMode ? 'business' : postAdTab} onValueChange={setPostAdTab} className="w-full">
                    {!businessOnlyMode && (
                      <TabsList className="grid grid-cols-2 mb-4 h-11 bg-gray-100 p-1 rounded-xl">
                        <TabsTrigger value="classified" className="rounded-lg font-bold data-[state=active]:bg-white data-[state=active]:text-red-600 data-[state=active]:shadow-sm">
                          {language === 'mr' ? 'वर्गीकृत जाहिरात' : language === 'hi' ? 'वर्गीकृत विज्ञापन' : 'Classified Ad'}
                        </TabsTrigger>
                        <TabsTrigger value="business" className="rounded-lg font-bold data-[state=active]:bg-white data-[state=active]:text-blue-600 data-[state=active]:shadow-sm">
                          {language === 'mr' ? 'व्यवसाय प्रचार' : language === 'hi' ? 'व्यापार प्रचार' : 'Promote Business'}
                        </TabsTrigger>
                      </TabsList>
                    )}

                    {/* TAB 1: CLASSIFIED AD */}
                    <TabsContent value="classified">
                      <form onSubmit={handleClassifiedSubmit} className="space-y-4">
                        <FormStep n={1} done={!!(classifiedForm.title && classifiedForm.category && classifiedForm.price)} label={language === 'mr' ? 'तुम्ही काय पोस्ट करत आहात?' : language === 'hi' ? 'आप क्या पोस्ट कर रहे हैं?' : 'What are you posting?'} />
                        <div className="space-y-1.5">
                          <Label htmlFor="cTitle" className="text-sm font-semibold text-gray-700">Ad Title *</Label>
                          <Input
                            id="cTitle"
                            placeholder="e.g., MacBook Pro M2 or 2BHK Flat for Rent"
                            value={classifiedForm.title}
                            onChange={(e) => setClassifiedForm({ ...classifiedForm, title: e.target.value })}
                            required
                            className="h-10 rounded-lg"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <Label className="text-sm font-semibold text-gray-700">Category *</Label>
                            <Select
                              value={classifiedForm.category}
                              onValueChange={(val) => setClassifiedForm({ ...classifiedForm, category: val })}
                            >
                              <SelectTrigger className="h-10 rounded-lg">
                                <SelectValue placeholder="Select Category" />
                              </SelectTrigger>
                              <SelectContent>
                                {CLASSIFIED_CATEGORIES.map(cat => (
                                  <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="cPrice" className="text-sm font-semibold text-gray-700">Price *</Label>
                            <Input
                              id="cPrice"
                              placeholder="e.g., ₹25,000"
                              value={classifiedForm.price}
                              onChange={(e) => setClassifiedForm({ ...classifiedForm, price: e.target.value })}
                              required
                              className="h-10 rounded-lg"
                            />
                          </div>
                        </div>

                        <FormStep n={2} done={!!(classifiedForm.phone && classifiedForm.location)} label={language === 'mr' ? 'संपर्क आणि तपशील' : language === 'hi' ? 'संपर्क और विवरण' : 'Contact & details'} />
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <Label htmlFor="cPhone" className="text-sm font-semibold text-gray-700">Phone Number *</Label>
                            <Input
                              id="cPhone"
                              type="tel"
                              placeholder="+91 98765 43210"
                              value={classifiedForm.phone}
                              onChange={(e) => setClassifiedForm({ ...classifiedForm, phone: e.target.value })}
                              required
                              className="h-10 rounded-lg"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="cLocation" className="text-sm font-semibold text-gray-700">Location (City/Area) *</Label>
                            <Input
                              id="cLocation"
                              placeholder="e.g., Pune / Hinjewadi"
                              value={classifiedForm.location}
                              onChange={(e) => setClassifiedForm({ ...classifiedForm, location: e.target.value })}
                              required
                              className="h-10 rounded-lg"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="cDesc" className="text-sm font-semibold text-gray-700">Description</Label>
                          <Textarea
                            id="cDesc"
                            placeholder="Provide details about your classified ad..."
                            rows={3}
                            value={classifiedForm.description}
                            onChange={(e) => setClassifiedForm({ ...classifiedForm, description: e.target.value })}
                            className="rounded-lg resize-none"
                          />
                        </div>

                        <FormStep n={3} done={classifiedForm.images.length > 0} label={language === 'mr' ? 'फोटो (ऐच्छिक)' : language === 'hi' ? 'फ़ोटो (वैकल्पिक)' : 'Photos (optional)'} />
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <Label className="text-sm font-semibold text-gray-700">Upload Images</Label>
                            <span className="text-xs text-emerald-500 font-medium">(Auto-compressed, max 8)</span>
                          </div>
                          <div className="flex flex-wrap gap-2 items-center">
                            {classifiedPreviews.map((preview, idx) => (
                              <div key={idx} className="relative w-16 h-16 rounded-lg overflow-hidden border border-gray-200">
                                <img src={preview} alt="" className="w-full h-full object-cover" />
                                <button
                                  type="button"
                                  onClick={() => removeClassifiedImage(idx)}
                                  className="absolute top-0.5 right-0.5 bg-red-600 text-white rounded-full p-0.5 hover:bg-red-700"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                            ))}
                            {classifiedForm.images.length < 8 && (
                              <button
                                type="button"
                                onClick={() => classifiedFileInputRef.current?.click()}
                                className="w-16 h-16 rounded-lg border-2 border-dashed border-gray-300 flex flex-col items-center justify-center hover:border-red-500 hover:bg-red-50/50 transition-colors cursor-pointer"
                              >
                                <Upload className="h-4 w-4 text-gray-400" />
                                <span className="text-[9px] text-gray-500 mt-1 font-medium">+ Add</span>
                              </button>
                            )}
                          </div>
                          <input
                            ref={classifiedFileInputRef}
                            type="file"
                            accept="image/*"
                            multiple
                            onChange={handleClassifiedImageUpload}
                            className="hidden"
                          />
                        </div>

                        <DialogFooter className="sticky bottom-0 -mx-6 px-6 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] sm:pb-3 bg-white/95 backdrop-blur border-t border-gray-100 flex-row gap-2 [&>button]:flex-1 sm:[&>button]:flex-none">
                          <Button type="button" variant="outline" onClick={() => setPromoteDialogOpen(false)} disabled={submittingClassified}>
                            {t('cancel')}
                          </Button>
                          <Button type="submit" className="bg-[#E53935] hover:bg-red-700 text-white font-bold" disabled={submittingClassified}>
                            {submittingClassified ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Submitting...</> : 'Submit Ad'}
                          </Button>
                        </DialogFooter>
                      </form>
                    </TabsContent>

                    {/* TAB 2: PROMOTE BUSINESS */}
                    <TabsContent value="business">
                      <form onSubmit={handleBusinessSubmit} className="space-y-4">
                        <FormStep n={1} done={!!(businessForm.businessName && businessForm.category)} label={language === 'mr' ? 'तुमचा व्यवसाय' : language === 'hi' ? 'आपका व्यवसाय' : 'Your business'} />
                        <div className="space-y-1.5">
                          <Label htmlFor="bName" className="text-sm font-semibold text-gray-700">Business Name *</Label>
                          <Input
                            id="bName"
                            placeholder="e.g., Royal Spices Restaurant"
                            value={businessForm.businessName}
                            onChange={(e) => setBusinessForm({ ...businessForm, businessName: e.target.value })}
                            required
                            className="h-10 rounded-lg"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <Label className="text-sm font-semibold text-gray-700">Category *</Label>
                            <Select
                              value={businessForm.category}
                              onValueChange={(val) => setBusinessForm({ ...businessForm, category: val })}
                            >
                              <SelectTrigger className="h-10 rounded-lg">
                                <SelectValue placeholder="Select Category" />
                              </SelectTrigger>
                              <SelectContent>
                                {BUSINESS_CATEGORIES.map(cat => (
                                  <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="bOwner" className="text-sm font-semibold text-gray-700">Owner Name</Label>
                            <Input
                              id="bOwner"
                              placeholder="e.g., Rajesh Sharma"
                              value={businessForm.ownerName}
                              onChange={(e) => setBusinessForm({ ...businessForm, ownerName: e.target.value })}
                              className="h-10 rounded-lg"
                            />
                          </div>
                        </div>

                        <FormStep n={2} done={!!(businessForm.phone && businessForm.address)} label={language === 'mr' ? 'संपर्क आणि पत्ता' : language === 'hi' ? 'संपर्क और पता' : 'Contact & address'} />
                        <div className="grid grid-cols-2 gap-3">
                          <div className="space-y-1.5">
                            <Label htmlFor="bPhone" className="text-sm font-semibold text-gray-700">Phone *</Label>
                            <Input
                              id="bPhone"
                              type="tel"
                              placeholder="+91 98765 43210"
                              value={businessForm.phone}
                              onChange={(e) => setBusinessForm({ ...businessForm, phone: e.target.value })}
                              required
                              className="h-10 rounded-lg"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="bWhatsapp" className="text-sm font-semibold text-gray-700">WhatsApp Number</Label>
                            <Input
                              id="bWhatsapp"
                              type="tel"
                              placeholder="+91 98765 43210"
                              value={businessForm.whatsapp}
                              onChange={(e) => setBusinessForm({ ...businessForm, whatsapp: e.target.value })}
                              className="h-10 rounded-lg"
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="bAddress" className="text-sm font-semibold text-gray-700">Full Address *</Label>
                          <Input
                            id="bAddress"
                            placeholder="Shop 12, MG Road, Pune, Maharashtra"
                            value={businessForm.address}
                            onChange={(e) => setBusinessForm({ ...businessForm, address: e.target.value })}
                            required
                            className="h-10 rounded-lg"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="bDesc" className="text-sm font-semibold text-gray-700">About Business</Label>
                          <Textarea
                            id="bDesc"
                            placeholder="Tell customers about your products or services..."
                            rows={3}
                            value={businessForm.description}
                            onChange={(e) => setBusinessForm({ ...businessForm, description: e.target.value })}
                            className="rounded-lg resize-none"
                          />
                        </div>

                        <FormStep n={3} done={!!(businessForm.coverImage || businessForm.images?.length)} label={language === 'mr' ? 'फोटो' : language === 'hi' ? 'फ़ोटो' : 'Photos'} />
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <Label className="text-sm font-semibold text-gray-700">Cover Image / Logo</Label>
                            <span className="text-xs text-emerald-500 font-medium">(Auto-compressed)</span>
                          </div>
                          <div className="flex items-center gap-3">
                            {businessCoverPreview ? (
                              <div className="relative w-20 h-16 rounded-lg overflow-hidden border border-gray-200">
                                <img src={businessCoverPreview} alt="" className="w-full h-full object-cover" />
                                <button
                                  type="button"
                                  onClick={() => { setBusinessCoverPreview(''); setBusinessForm(prev => ({ ...prev, coverImage: '' })) }}
                                  className="absolute top-0.5 right-0.5 bg-red-600 text-white rounded-full p-0.5 hover:bg-red-700"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => businessCoverInputRef.current?.click()}
                                className="h-16 px-4 rounded-lg border-2 border-dashed border-gray-300 flex items-center gap-2 hover:border-blue-500 hover:bg-blue-50/50 transition-colors cursor-pointer text-xs text-gray-600 font-medium"
                              >
                                <Upload className="h-4 w-4 text-gray-400" />
                                Upload Image
                              </button>
                            )}
                          </div>
                          <input
                            ref={businessCoverInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleBusinessCoverUpload}
                            className="hidden"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <Label className="text-sm font-semibold text-gray-700">More Images</Label>
                            <span className="text-xs text-emerald-500 font-medium">(Auto-compressed, max {MAX_BUSINESS_GALLERY})</span>
                          </div>
                          <div className="flex flex-wrap gap-2 items-center">
                            {(businessForm.images || []).map((img, idx) => (
                              <div key={img + idx} className="relative w-16 h-16 rounded-lg overflow-hidden border border-gray-200">
                                <img src={img} alt={`Business image ${idx + 1}`} className="w-full h-full object-cover" />
                                <button
                                  type="button"
                                  aria-label="Remove image"
                                  onClick={() => removeBusinessGalleryImage(idx)}
                                  className="absolute top-0.5 right-0.5 bg-red-600 text-white rounded-full p-0.5 hover:bg-red-700"
                                >
                                  <X className="h-3 w-3" />
                                </button>
                              </div>
                            ))}
                            {(businessForm.images?.length || 0) < MAX_BUSINESS_GALLERY && (
                              <button
                                type="button"
                                disabled={uploadingBusinessImages}
                                onClick={() => businessGalleryInputRef.current?.click()}
                                className="w-16 h-16 rounded-lg border-2 border-dashed border-gray-300 flex flex-col items-center justify-center hover:border-blue-500 hover:bg-blue-50/50 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait"
                              >
                                {uploadingBusinessImages ? <Loader2 className="h-4 w-4 text-gray-400 animate-spin" /> : <Upload className="h-4 w-4 text-gray-400" />}
                                <span className="text-[9px] text-gray-500 mt-1 font-medium">+ Add</span>
                              </button>
                            )}
                          </div>
                          <p className="text-[11px] text-gray-500">Show your shop, products or menu. These appear in your listing&apos;s photo gallery.</p>
                          <input
                            ref={businessGalleryInputRef}
                            type="file"
                            accept="image/*"
                            multiple
                            onChange={handleBusinessGalleryUpload}
                            className="hidden"
                          />
                        </div>

                        <DialogFooter className="sticky bottom-0 -mx-6 px-6 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] sm:pb-3 bg-white/95 backdrop-blur border-t border-gray-100 flex-row gap-2 [&>button]:flex-1 sm:[&>button]:flex-none">
                          <Button type="button" variant="outline" onClick={() => setPromoteDialogOpen(false)} disabled={submittingBusiness}>
                            {t('cancel')}
                          </Button>
                          <Button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white font-bold" disabled={submittingBusiness || uploadingBusinessImages}>
                            {submittingBusiness ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Submitting...</> : 'Submit Business'}
                          </Button>
                        </DialogFooter>
                      </form>
                    </TabsContent>
                  </Tabs>

                  {/* Contact CTA — for custom / premium ads */}
                  <div className="mt-4 rounded-xl bg-gradient-to-r from-red-50 to-orange-50 border border-red-100 p-3.5 flex items-center gap-3">
                    <div className="flex-shrink-0 w-9 h-9 rounded-full bg-red-600 flex items-center justify-center shadow-sm">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 text-white" viewBox="0 0 24 24" fill="currentColor"><path d="M6.62 10.79a15.053 15.053 0 006.59 6.59l2.2-2.2a1 1 0 011.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 011 1V20a1 1 0 01-1 1C10.61 21 3 13.39 3 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.46.57 3.58a1 1 0 01-.25 1.01l-2.2 2.2z" /></svg>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[11px] font-semibold text-red-700 uppercase tracking-wide">Want a Custom / Premium Ad?</p>
                      <p className="text-[12px] text-gray-600 mt-0.5">Contact us directly for better placement &amp; reach</p>
                    </div>
                    <a
                      href="tel:7028033763"
                      className="flex-shrink-0 bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold px-3 py-1.5 rounded-lg shadow-sm transition-colors whitespace-nowrap"
                    >
                      📞 70280 33763
                    </a>
                  </div>
                </DialogContent>
              </Dialog>

              {/* Join as Reporter Dialog (Desktop — original clean white UI + Step 2 Google Form) */}
              <Dialog open={reporterDialogOpen} onOpenChange={handleReporterDialogChange}>
                <DialogTrigger asChild>
                  <button className="flex items-center gap-1.5 bg-white/95 hover:bg-white text-[#E53935] font-bold text-[12px] px-3.5 py-1.5 rounded-full shadow-sm transition-all duration-200 hover:shadow-md">
                    <UserPlus className="h-3.5 w-3.5" />{t('joinAsReporter')}
                  </button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[500px]">
                  <DialogHeader>
                    <DialogTitle className="text-xl font-bold">{t('joinAsReporter')}</DialogTitle>
                    <DialogDescription>{t('reportJoinDesc')}</DialogDescription>
                  </DialogHeader>
                  {reporterSubmitted ? (
                    <div className="py-5 text-center space-y-4">
                      <div className="mx-auto w-14 h-14 rounded-full bg-green-100 flex items-center justify-center">
                        <CheckCircle className="h-8 w-8 text-green-600" />
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-lg font-bold text-gray-900">Application Received!</h3>
                        <p className="text-sm text-gray-600">
                          Thank you! Your details have been submitted to our editorial desk.
                        </p>
                      </div>
                      <div className="rounded-xl border border-red-100 bg-red-50/70 p-4 text-left space-y-2.5">
                        <p className="text-xs font-bold uppercase tracking-wider text-red-600">
                          Step 2: Complete Verification Form
                        </p>
                        <p className="text-xs text-gray-600">
                          Complete your Reporter KYC &amp; ID verification Google Form to speed up your Press ID approval.
                        </p>
                        {REPORTER_GOOGLE_FORM_URL ? (
                          <a
                            href={REPORTER_GOOGLE_FORM_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full py-2.5 px-4 bg-[#E53935] hover:bg-red-700 text-white font-bold text-xs rounded-lg flex items-center justify-center gap-2 transition-colors"
                          >
                            <span>Open Verification Google Form</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        ) : (
                          <a
                            href="https://wa.me/917020873300?text=Hi%20StarNews%20Team%2C%20I%20just%20submitted%20my%20Reporter%20Application%20and%20want%20to%20complete%20verification."
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full py-2.5 px-4 bg-green-600 hover:bg-green-700 text-white font-bold text-xs rounded-lg flex items-center justify-center gap-2 transition-colors"
                          >
                            <span>Complete Verification on WhatsApp</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                      <div className="flex gap-2 pt-1">
                        <Button type="button" variant="outline" onClick={() => handleReporterDialogChange(false)} className="flex-1">
                          {t('close') || 'Close'}
                        </Button>
                        <Button
                          type="button"
                          onClick={() => {
                            handleReporterDialogChange(false)
                            toast({
                              title: 'Application Submitted!',
                              description: 'Our team will contact you soon.',
                            })
                          }}
                          className="flex-1 bg-green-600 hover:bg-green-700 text-white font-bold"
                        >
                          Done ✓
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleReporterSubmit}>
                      <div className="grid gap-4 py-4">
                        <div className="grid gap-2"><Label htmlFor="reporterName">{language === 'mr' ? 'पूर्ण नाव *' : language === 'hi' ? 'पूरा नाम *' : 'Full Name *'}</Label><Input id="reporterName" value={reporterForm.name} onChange={(e) => setReporterForm({ ...reporterForm, name: e.target.value })} placeholder={language === 'mr' ? 'तुमचे पूर्ण नाव प्रविष्ट करा' : language === 'hi' ? 'अपना पूरा नाम दर्ज करें' : 'Enter your full name'} required /></div>
                        <div className="grid grid-cols-2 gap-4">
                          <div className="grid gap-2"><Label htmlFor="reporterPhone">{language === 'mr' ? 'फोन *' : language === 'hi' ? 'फ़ोन *' : 'Phone *'}</Label><Input id="reporterPhone" type="tel" value={reporterForm.phone} onChange={(e) => setReporterForm({ ...reporterForm, phone: e.target.value })} placeholder="+91 XXXXX" required /></div>
                          <div className="grid gap-2"><Label htmlFor="reporterEmail">{language === 'mr' ? 'ईमेल *' : language === 'hi' ? 'ईमेल *' : 'Email *'}</Label><Input id="reporterEmail" type="email" value={reporterForm.email} onChange={(e) => setReporterForm({ ...reporterForm, email: e.target.value })} placeholder="email@example.com" required /></div>
                        </div>
                        <div className="grid gap-2"><Label htmlFor="experience">{language === 'mr' ? 'अनुभव (वर्षे)' : language === 'hi' ? 'अनुभव (वर्ष)' : 'Experience (Years)'}</Label><Input id="experience" value={reporterForm.experience} onChange={(e) => setReporterForm({ ...reporterForm, experience: e.target.value })} placeholder={language === 'mr' ? 'उदा., पत्रकारितेत २ वर्षे' : language === 'hi' ? 'उदा., पत्रकारिता में 2 वर्ष' : 'e.g., 2 years in journalism'} /></div>
                        <div className="grid gap-2"><Label htmlFor="portfolio">{language === 'mr' ? 'पोर्टफोलिओ/सोशल मीडिया लिंक' : language === 'hi' ? 'पोर्टफोलियो/सोशल मीडिया लिंक' : 'Portfolio/Social Media Link'}</Label><Input id="portfolio" value={reporterForm.portfolio} onChange={(e) => setReporterForm({ ...reporterForm, portfolio: e.target.value })} placeholder="https://your-portfolio.com" /></div>
                        <div className="grid gap-2"><Label htmlFor="reporterMessage">{language === 'mr' ? 'तुम्हाला सामील का व्हायचे आहे?' : language === 'hi' ? 'आप क्यों जुड़ना चाहते हैं?' : 'Why do you want to join?'}</Label><Textarea id="reporterMessage" value={reporterForm.message} onChange={(e) => setReporterForm({ ...reporterForm, message: e.target.value })} placeholder={language === 'mr' ? 'तुमच्याबद्दल थोडी माहिती द्या...' : language === 'hi' ? 'अपने बारे में बताएं...' : 'Tell us about yourself...'} rows={3} /></div>
                      </div>
                      <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => handleReporterDialogChange(false)} disabled={submittingReporter}>{t('cancel') || 'Cancel'}</Button>
                        <Button type="submit" className="bg-[#E53935] hover:bg-red-700" disabled={submittingReporter}>
                          {submittingReporter ? t('pleaseWait') : t('submitApplication')}
                        </Button>
                      </DialogFooter>
                    </form>
                  )}
                </DialogContent>
              </Dialog>
            </div>
          </nav>
        </div>
      </header>

      {/* --- PREMIUM MOBILE HEADER (Small Screens) --- */}
      <div className="lg:hidden w-full max-w-full overflow-hidden">
        {/* Top Red Bar: Main Navigation */}
        <div className="text-white flex items-center justify-between px-4 h-16 sticky top-0 z-50 relative overflow-hidden w-full max-w-full shadow-[0_2px_12px_rgba(183,28,28,0.35)]" style={{ background: 'linear-gradient(180deg, #EF3B36 0%, #D32F2F 55%, #B71C1C 100%)' }}>
          {/* Soft spotlight behind the logo badge + fine diagonal texture */}
          <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(120px 60px at 50% 50%, rgba(255,255,255,0.28), transparent 70%)' }} />
          <div className="absolute inset-0 pointer-events-none opacity-[0.06]" style={{ backgroundImage: 'repeating-linear-gradient(135deg, #fff 0 1px, transparent 1px 9px)' }} />
          {/* Thin light line along the bottom edge */}
          <div className="absolute inset-x-0 bottom-0 h-px bg-white/25 pointer-events-none" />

          {/* Left: Hamburger Menu */}
          <button onClick={() => setMobileMenuOpen(!mobileMenuOpen)} className="p-2 -ml-2 hover:bg-white/10 rounded-full transition-colors active:scale-95 relative z-10">
            <Menu className="h-6 w-6 text-white" />
          </button>

          {/* Center: Sleek Logo without white border or clipping */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-pointer z-10" onClick={() => setCurrentView('home')}>
            <div className="flex-shrink-0 bg-white rounded-[13px] p-1 shadow-[0_6px_18px_rgba(0,0,0,0.25),inset_0_0_0_1px_rgba(0,0,0,0.04)] ring-2 ring-white/40 active:scale-95 transition-transform duration-150">
              <VideoLogo tight className="w-[80px] h-[47px] rounded-[9px]" />
            </div>
          </div>

          {/* Right: Search & Language */}
          <div className="flex items-center gap-1 relative z-10">
            <button
              onClick={() => setSearchModalOpen(true)}
              className="p-2 hover:bg-white/10 rounded-full transition-colors active:scale-95 cursor-pointer"
              title="Search news"
            >
              <Search className="h-5 w-5 text-white" />
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="text-[10px] font-black w-8 h-8 flex items-center justify-center rounded-full bg-white text-red-700 ml-1 shadow-sm">
                  {language.toUpperCase()}
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {languageOptions.map((lang) => (
                  <DropdownMenuItem key={lang.code} onClick={() => changeLanguage(lang.code)}>
                    {lang.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Scrolling Category Bar */}
        <div className="bg-white/85 backdrop-blur-xl backdrop-saturate-150 border-b border-black/[0.05] overflow-x-auto scrollbar-hide py-0.5 sticky top-16 z-40 w-full max-w-full">
          <div className="flex items-center px-4 space-x-6 whitespace-nowrap">
            <button onClick={() => setCurrentView('home')} className={`text-[13px] font-extrabold pb-2.5 pt-2 border-b-2 transition-all ${currentView === 'home' ? 'text-red-600 border-red-600' : 'text-gray-500 border-transparent'}`}>{t('home')}</button>
            <button onClick={() => setCurrentView('news')} className={`text-[13px] font-extrabold pb-2.5 pt-2 border-b-2 transition-all ${currentView === 'news' ? 'text-red-600 border-red-600' : 'text-gray-500 border-transparent'}`}>{t('news')}</button>
            <button onClick={() => setCurrentView('enewspaper')} className={`text-[13px] font-extrabold pb-2.5 pt-2 border-b-2 transition-all ${currentView === 'enewspaper' ? 'text-red-600 border-red-600' : 'text-gray-500 border-transparent'}`}>{t('eNewspaper')}</button>
            <button onClick={() => setCurrentView('city')} className={`text-[13px] font-extrabold pb-2.5 pt-2 border-b-2 transition-all ${currentView === 'city' ? 'text-red-600 border-red-600' : 'text-gray-500 border-transparent'}`}>{t('cityNews')}</button>
            <button onClick={() => setCurrentView('shorts')} className={`text-[13px] font-extrabold pb-2.5 pt-2 border-b-2 transition-all ${currentView === 'shorts' ? 'text-red-600 border-red-600' : 'text-gray-500 border-transparent'}`}>{t('shorts') || 'Shorts'}</button>
            <button onClick={() => setCurrentView('classifieds')} className={`text-[13px] font-extrabold pb-2.5 pt-2 border-b-2 transition-all ${currentView === 'classifieds' ? 'text-red-600 border-red-600' : 'text-gray-500 border-transparent'}`}>{t('classified')}</button>
            <button onClick={() => setCurrentView('businesses')} className={`text-[13px] font-extrabold pb-2.5 pt-2 border-b-2 transition-all ${currentView === 'businesses' ? 'text-red-600 border-red-600' : 'text-gray-500 border-transparent'}`}>{t('businessDirectory')}</button>
            <button onClick={() => setCurrentView('live-tv')} className={`text-[13px] font-extrabold pb-2.5 pt-2 border-b-2 transition-all flex items-center gap-1.5 ${currentView === 'live-tv' ? 'text-red-600 border-red-600' : 'text-gray-500 border-transparent'}`}>
              <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-pulse" />{t('liveTv') || 'Live TV'}
            </button>
          </div>
        </div>

        {/* Mobile Sidebar Menu (Drawer) */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-[60] flex">
            <div className="fixed inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMobileMenuOpen(false)}></div>
            <div className="relative bg-white w-[280px] h-full shadow-2xl overflow-y-auto animate-in slide-in-from-left duration-300">
              <div className="p-5 border-b flex justify-between items-center bg-gray-50">
                <div className="w-[120px] h-10 relative overflow-hidden flex items-center justify-center">
                  <VideoLogo className="w-full h-full" />
                </div>
                <span className="font-bold text-lg text-gray-900 absolute left-1/2 -translate-x-1/2">{t('menu') || (language === 'mr' ? 'मेनू' : language === 'hi' ? 'मेनू' : 'Menu')}</span>
                <button onClick={() => setMobileMenuOpen(false)} className="p-1 rounded-full hover:bg-gray-200 transition-colors"><X className="h-5 w-5 text-gray-600" /></button>
              </div>

              <div className="flex flex-col p-2">
                <div className="px-3 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wider">{language === 'mr' ? 'मुख्य' : language === 'hi' ? 'मुख्य' : 'Main'}</div>
                <Button variant="ghost" className="justify-start text-base font-semibold h-12 hover:bg-red-50 hover:text-red-600 text-red-600" onClick={() => { setMobileMenuOpen(false); setSearchModalOpen(true) }}>
                  <Search className="mr-3 h-5 w-5 text-red-600" />{t('searchNews') || (language === 'mr' ? 'बातम्या शोधा' : language === 'hi' ? 'समाचार खोजें' : 'Search News')}
                </Button>
                <Button variant="ghost" className="justify-start text-base font-medium h-12 hover:bg-red-50 hover:text-red-600" onClick={() => { setCurrentView('home'); setMobileMenuOpen(false) }}><Home className="mr-3 h-5 w-5" />{t('home')}</Button>
                <Button variant="ghost" className="justify-start text-base font-medium h-12 hover:bg-red-50 hover:text-red-600" onClick={() => { setCurrentView('news'); setMobileMenuOpen(false) }}><Newspaper className="mr-3 h-5 w-5" />{t('news')}</Button>
                <Button variant="ghost" className="justify-start text-base font-medium h-12 hover:bg-red-50 hover:text-red-600" onClick={() => { setCurrentView('enewspaper'); setMobileMenuOpen(false) }}><FileText className="mr-3 h-5 w-5" />{t('eNewspaper')}</Button>
                <Button variant="ghost" className="justify-start text-base font-medium h-12 hover:bg-red-50 hover:text-red-600" onClick={() => { setCurrentView('city'); setMobileMenuOpen(false) }}><MapPin className="mr-3 h-5 w-5" />{t('cityNews')}</Button>
                <Button variant="ghost" className="w-full justify-start text-base font-medium h-12 hover:bg-red-50 hover:text-red-600" onClick={() => { setCurrentView('shorts'); setMobileMenuOpen(false) }}>
                  <Zap className="mr-3 h-5 w-5" />{t('shorts') || 'Shorts'}
                </Button>

                <div className="my-2 border-t border-gray-100"></div>
                <div className="px-3 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wider">{language === 'mr' ? 'सेवा' : language === 'hi' ? 'सेवाएं' : 'Services'}</div>

                <Button variant="ghost" className="justify-start text-base font-medium h-12 hover:bg-red-50 hover:text-red-600" onClick={() => { setCurrentView('classifieds'); setMobileMenuOpen(false) }}><Tag className="mr-3 h-5 w-5" />{t('classified')}</Button>
                <Button variant="ghost" className="justify-start text-base font-medium h-12 hover:bg-red-50 hover:text-red-600" onClick={() => { setCurrentView('businesses'); setMobileMenuOpen(false) }}><Building2 className="mr-3 h-5 w-5" />{t('businessDirectory')}</Button>
                <Button variant="ghost" className="justify-start text-base font-medium h-12 hover:bg-red-50 hover:text-red-600" onClick={() => { setCurrentView('live-tv'); setMobileMenuOpen(false) }}>
                  <span className="mr-3 flex items-center justify-center h-5 w-5"><span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse" /></span>{t('liveTv') || 'Live TV'}
                </Button>

                <div className="my-2"></div>
                <Button className="w-full bg-blue-600 hover:bg-blue-700 text-white justify-center" onClick={() => { setBusinessOnlyMode(false); setPostAdTab('business'); setPromoteDialogOpen(true); setMobileMenuOpen(false) }}>
                  <Briefcase className="mr-2 h-4 w-4" />{t('promoteYourBusiness')}
                </Button>
                <Button className="w-full bg-green-600 hover:bg-green-700 text-white justify-center mt-2" onClick={() => { setReporterDialogOpen(true); setMobileMenuOpen(false) }}>
                  <UserPlus className="mr-2 h-4 w-4" />{t('joinAsReporter')}
                </Button>

                <div className="my-2 border-t border-gray-100"></div>

                {user ? (
                  <div className="px-2 py-2 bg-gray-50 rounded-lg mx-2">
                    <div className="flex items-center gap-3 mb-3">
                      <Avatar className="h-10 w-10"><AvatarImage src={user.profileImage} /><AvatarFallback className="bg-red-100 text-red-600">{user.name?.[0]?.toUpperCase()}</AvatarFallback></Avatar>
                      <div>
                        <p className="font-semibold text-sm text-gray-900">{user.name}</p>
                        <p className="text-xs text-gray-500 truncate max-w-[140px]">{user.email}</p>
                      </div>
                    </div>
                    {isAdminUser && (
                      <Button
                        variant="default"
                        size="sm"
                        className="w-full justify-center bg-slate-900 hover:bg-slate-800 text-white mb-2"
                        onClick={() => { setCurrentView('admin-dashboard'); setMobileMenuOpen(false); }}
                      >
                        <Shield className="mr-2 h-4 w-4 text-red-500" /> Admin Dashboard
                      </Button>
                    )}
                    {user.role === ROLES.REPORTER && (
                      <Button
                        variant="default"
                        size="sm"
                        className="w-full justify-center bg-red-600 hover:bg-red-700 text-white mb-2"
                        onClick={() => { setCurrentView('reporter-dashboard'); setMobileMenuOpen(false); }}
                      >
                        <Newspaper className="mr-2 h-4 w-4" /> {t('reporterDashboard') || 'Reporter Dashboard'}
                      </Button>
                    )}
                    {user.role === ROLES.ADVERTISER && (
                      <Button
                        variant="default"
                        size="sm"
                        className="w-full justify-center bg-emerald-600 hover:bg-emerald-700 text-white mb-2"
                        onClick={() => { setCurrentView('advertiser-dashboard'); setMobileMenuOpen(false); }}
                      >
                        <Briefcase className="mr-2 h-4 w-4" /> Advertiser Dashboard
                      </Button>
                    )}
                    <Button variant="outline" size="sm" className="w-full justify-center text-red-600 border-red-200 hover:bg-red-50" onClick={handleLogout}>
                      <LogOut className="mr-2 h-4 w-4" />{t('logout')}
                    </Button>
                  </div>
                ) : (
                  <div className="px-2 mx-2">
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full justify-center border-red-200 text-red-600 hover:bg-red-50 font-bold h-10 rounded-xl"
                      onClick={() => { setCurrentView('login'); setMobileMenuOpen(false); }}
                    >
                      <LogIn className="mr-2 h-4 w-4" /> {language === 'mr' ? 'लॉगिन / रिपोर्टर लॉगिन' : language === 'hi' ? 'लॉगिन / रिपोर्टर लॉगिन' : 'Login / Reporter Login'}
                    </Button>
                  </div>
                )}

                <div className="my-4 px-2">
                  <p className="text-xs text-center text-gray-400 mb-2">{t('language')}</p>
                  <div className="flex justify-center gap-2">
                    {languageOptions.map((lang) => (
                      <button
                        key={lang.code}
                        onClick={() => changeLanguage(lang.code)}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold border ${language === lang.code ? 'bg-gray-900 border-gray-900 text-white' : 'bg-white border-gray-300 text-gray-600'}`}
                      >
                        {lang.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Global Search Dialog Modal (Desktop + Mobile) */}
      <Dialog open={searchModalOpen} onOpenChange={setSearchModalOpen}>
        <DialogContent className="sm:max-w-[650px] p-0 overflow-hidden rounded-2xl border border-gray-100 shadow-2xl bg-white">
          <div className="p-4 border-b border-gray-100 bg-gray-50/70 flex items-center gap-3">
            <Search className="h-5 w-5 text-red-600 shrink-0" />
            <Input
              ref={searchInputRef}
              type="text"
              placeholder={t('searchPublishedNewsPlaceholder') || (language === 'mr' ? 'बातम्या, विषय, कीवर्ड शोधा...' : language === 'hi' ? 'समाचार, विषय, कीवर्ड खोजें...' : 'Search published news, topics, keywords...')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0 text-base font-medium placeholder:text-gray-400 h-10 px-0 shadow-none"
            />
            {searching && <Loader2 className="h-5 w-5 text-gray-400 animate-spin shrink-0" />}
            {searchQuery && !searching && (
              <button
                onClick={() => setSearchQuery('')}
                className="p-1 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-200 transition-colors"
                title={language === 'mr' ? 'साफ करा' : language === 'hi' ? 'साफ़ करें' : 'Clear'}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="max-h-[60vh] overflow-y-auto p-4 divide-y divide-gray-100">
            {/* Quick Topic Chips when empty */}
            {!searchQuery.trim() && (
              <div className="py-3 px-2">
                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-3">
                  {language === 'mr' ? 'लोकप्रिय विषय' : language === 'hi' ? 'लोकप्रिय विषय' : 'Popular Topics'}
                </p>
                <div className="flex flex-wrap gap-2">
                  {(language === 'mr'
                    ? ['राजकारण', 'गुन्हे', 'महाराष्ट्र', 'खेळ', 'मनोरंजन', 'व्यापार', 'तंत्रज्ञान', 'लाइव्ह टीव्ही']
                    : language === 'hi'
                      ? ['राजनीति', 'अपराध', 'महाराष्ट्र', 'खेल', 'मनोरंजन', 'व्यापार', 'तकनीक', 'लाइव टीवी']
                      : ['Politics', 'Crime', 'Maharashtra', 'Sports', 'Entertainment', 'Business', 'Technology', 'Live TV']
                  ).map((topic) => (
                    <button
                      key={topic}
                      onClick={() => setSearchQuery(topic)}
                      className="px-3 py-1.5 rounded-full bg-gray-100 hover:bg-red-50 hover:text-red-600 text-xs font-semibold text-gray-700 transition-colors flex items-center gap-1.5 cursor-pointer"
                    >
                      <Tag className="h-3 w-3 opacity-60" />
                      {topic}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Loading skeleton */}
            {searching && searchResults.length === 0 && (
              <div className="py-8 text-center text-gray-400 space-y-2">
                <Loader2 className="h-6 w-6 animate-spin mx-auto text-red-600" />
                <p className="text-sm">
                  {language === 'mr' ? 'प्रकाशित बातम्या शोधत आहे...' : language === 'hi' ? 'प्रकाशित समाचार लेख खोजे जा रहे हैं...' : 'Searching published news articles...'}
                </p>
              </div>
            )}

            {/* Results list */}
            {searchResults.length > 0 && (
              <div className="space-y-2 pt-2">
                <div className="flex items-center justify-between px-2 pb-1 text-xs font-semibold text-gray-400">
                  <span>
                    {language === 'mr' ? `${searchResults.length} प्रकाशित बातम्या सापडल्या` : language === 'hi' ? `${searchResults.length} प्रकाशित समाचार मिले` : `Found ${searchResults.length} published article${searchResults.length === 1 ? '' : 's'}`}
                  </span>
                  <span className="text-[11px] text-gray-400">
                    {language === 'mr' ? 'उघडण्यासाठी क्लिक करा' : language === 'hi' ? 'खोलने के लिए क्लिक करें' : 'Click to open'}
                  </span>
                </div>
                {searchResults.map((article) => {
                  const title = getLocalizedText(article.title, language) || article.title || 'Untitled Article'
                  const desc = getLocalizedText(article.shortDescription || article.metaDescription, language) || ''
                  const image = article.mainImage || article.images?.[0] || article.thumbnails?.[0] || '/placeholder-news.svg'
                  const cat = typeof article.category === 'string' ? article.category : (article.category?.en || 'News')
                  const dateStr = article.publishedAt || article.createdAt ? new Date(article.publishedAt || article.createdAt).toLocaleDateString() : ''

                  return (
                    <div
                      key={article.id}
                      onClick={() => handleSelectArticle(article)}
                      className="flex gap-3.5 p-2.5 rounded-xl hover:bg-red-50/60 cursor-pointer transition-colors group items-start"
                    >
                      <div className="relative w-20 h-16 rounded-lg overflow-hidden shrink-0 bg-gray-100 border border-gray-200/60">
                        <img
                          src={image}
                          alt=""
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          onError={(e) => { e.target.src = '/placeholder-news.svg' }}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-[10px] font-bold text-red-600 bg-red-50 border border-red-200/50 px-2 py-0.5 rounded-full uppercase">
                            {cat}
                          </span>
                          {dateStr && <span className="text-[10px] text-gray-400">{dateStr}</span>}
                        </div>
                        <h4 className="font-bold text-sm text-gray-900 group-hover:text-red-600 transition-colors line-clamp-2 leading-snug">
                          {title}
                        </h4>
                        {desc && (
                          <p className="text-xs text-gray-500 line-clamp-1 mt-0.5">
                            {desc}
                          </p>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {/* No results */}
            {hasSearched && !searching && searchResults.length === 0 && (
              <div className="py-12 text-center text-gray-500">
                <Search className="h-8 w-8 mx-auto text-gray-300 mb-2" />
                <p className="font-bold text-gray-700">
                  {language === 'mr' ? 'कोणतेही लेख सापडले नाहीत' : language === 'hi' ? 'कोई लेख नहीं मिला' : 'No articles found'}
                </p>
                <p className="text-xs text-gray-400 mt-1">
                  {language === 'mr' ? `"${searchQuery}" साठी काहीही सापडले नाही. दुसरा कीवर्ड वापरून पहा.` : language === 'hi' ? `"${searchQuery}" के लिए कुछ नहीं मिला। भिन्न कीवर्ड आज़माएं।` : `We couldn't find anything for "${searchQuery}". Try a different keyword or topic.`}
                </p>
              </div>
            )}
          </div>

          <div className="p-3 bg-gray-50 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
            <span className="hidden sm:inline">{language === 'mr' ? 'बंद करण्यासाठी ESC दाबा' : language === 'hi' ? 'बंद करने के लिए ESC दबाएं' : 'Press ESC to close'}</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleViewAllInNews}
              className="ml-auto text-red-600 hover:text-red-700 hover:bg-red-50 font-bold text-xs"
            >
              {language === 'mr' ? 'सर्व बातम्या पहा →' : language === 'hi' ? 'समाचार में सभी लेख देखें →' : 'Browse all articles in News →'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}

export default Header