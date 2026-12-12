// Content Store - localStorage-based admin content settings
// Allows admin to control what appears on frontend without backend changes
import { getFreshToken } from '@/lib/api'
import { getDefaultAdSenseSettings, sanitizeAdSenseSettings } from '@/lib/adsense'

const STORAGE_KEY = 'starnews_content_settings'
const AD_FETCH_CACHE_TTL_MS = 10 * 1000
const AD_FETCH_CACHE = new Map()
const IN_FLIGHT_AD_FETCHES = new Map()

export const invalidateAdFetchCache = (key = null) => {
    if (!key) {
        AD_FETCH_CACHE.clear()
        return
    }
    AD_FETCH_CACHE.delete(key)
}

const cachedAdFetch = async (cacheKey, fetcher, force = false) => {
    const cached = !force ? AD_FETCH_CACHE.get(cacheKey) : null
    if (cached && Date.now() - cached.ts < AD_FETCH_CACHE_TTL_MS) {
        return cached.value
    }
    if (!force && IN_FLIGHT_AD_FETCHES.has(cacheKey)) {
        return IN_FLIGHT_AD_FETCHES.get(cacheKey)
    }
    const promise = (async () => {
        const value = await fetcher()
        AD_FETCH_CACHE.set(cacheKey, { value, ts: Date.now() })
        return value
    })()
    IN_FLIGHT_AD_FETCHES.set(cacheKey, promise)
    try {
        return await promise
    } finally {
        IN_FLIGHT_AD_FETCHES.delete(cacheKey)
    }
}

// Default settings
const defaultSettings = {
    // Premium Ad Banner (Top)
    premiumAd: {
        enabled: true,
        imageUrl: 'https://picsum.photos/seed/ad1/1200/200',
        linkUrl: '#',
        title: 'Premium Advertisement Space',
        altText: 'Advertisement'
    },

    // Sidebar Ad - Each item has its own image and destination URL
    sidebarAd: {
        enabled: true,
        items: [
            { imageUrl: 'https://picsum.photos/seed/ad2/600/600', destinationUrl: '#' },
            { imageUrl: 'https://picsum.photos/seed/ad3/600/600', destinationUrl: '#' },
            { imageUrl: 'https://picsum.photos/seed/ad4/600/600', destinationUrl: '#' },
            { imageUrl: 'https://picsum.photos/seed/ad8/600/600', destinationUrl: '#' }
        ]
    },

    // Article Page Sidebar Ads (News Detail Page)
    articleAd: {
        // Article Ad Banner (Pink/Purple gradient - "Advertise Your Business")
        banner: {
            enabled: true,
            imageUrl: 'https://picsum.photos/seed/ad5/1200/200',
            linkUrl: '#',
            title: 'Advertise Your Business'
        },
        // Article Sticky Ad (Bottom sticky - "Premium Ad Space")
        sticky: {
            enabled: true,
            imageUrl: 'https://picsum.photos/seed/ad6/400/400',
            linkUrl: '#',
            title: 'Premium Ad Space'
        }
    },

    // Trending Section
    trending: {
        enabled: true,
        newsIds: [], // Array of news IDs marked as trending
        maxItems: 6
    },

    // Business Sidebar Ad (Homepage - BUSINESS Advertisement)
    businessAd: {
        enabled: false,
        imageUrl: '',
        linkUrl: '#',
        title: 'BUSINESS',
        subtitle: 'Advertisement',
        buttonText: 'POST YOUR AD'
    },

    // News Settings
    news: {
        approvedIds: [], // IDs of approved news
        rejectedIds: [], // IDs of rejected news
        trendingIds: []  // IDs marked as trending
    },

    // Google AdSense settings
    adsense: getDefaultAdSenseSettings(process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID || ''),

    // Last updated timestamp
    lastUpdated: null
}

// Get all content settings
export const getContentSettings = () => {
    if (typeof window === 'undefined') return defaultSettings

    try {
        const stored = localStorage.getItem(STORAGE_KEY)
        if (stored) {
            return { ...defaultSettings, ...JSON.parse(stored) }
        }
    } catch (error) {
        console.error('Error reading content settings:', error)
    }

    return defaultSettings
}

// Save all content settings
export const saveContentSettings = (settings) => {
    if (typeof window === 'undefined') return false

    try {
        const updatedSettings = {
            ...settings,
            lastUpdated: new Date().toISOString()
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedSettings))
        return true
    } catch (error) {
        console.error('Error saving content settings:', error)
        return false
    }
}

// Persist a single server-synced slice only when its data actually changed, without
// bumping `lastUpdated`, so idle multi-tab browsers never bounce `storage` events.
const syncContentSettingSlice = (key, nextValue) => {
    if (typeof window === 'undefined') return false

    try {
        const current = getContentSettings()
        if (JSON.stringify(current[key] ?? null) === JSON.stringify(nextValue ?? null)) {
            return false
        }
        const updatedSettings = { ...current, [key]: nextValue }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updatedSettings))
        return true
    } catch (error) {
        console.error('Error syncing content setting:', error)
        return false
    }
}

// Premium Ad helpers
export const getPremiumAdSettings = async ({ force = false } = {}) => {
    return cachedAdFetch('premium', async () => {
        try {
            const res = await fetch('/api/ads/premium')
            const data = await res.json()
            if (data.enabled === false) {
                const disabled = { enabled: false, imageUrl: '', linkUrl: '', title: '' }
                syncContentSettingSlice('premiumAd', disabled)
                return disabled
            }
            if (data.enabled && (data.imageUrl || data.desktopImageUrl)) {
                syncContentSettingSlice('premiumAd', data)
                return data
            }
            return { ...defaultSettings.premiumAd, enabled: false }
        } catch (error) {
            console.error('Error fetching premium ad settings:', error)
            return { ...defaultSettings.premiumAd, enabled: false }
        }
    }, force)
}

export const savePremiumAdSettings = async (adSettings) => {
    invalidateAdFetchCache('premium')
    try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('token') : ''
        const res = await fetch('/api/ads/premium', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(adSettings)
        })
        const settings = getContentSettings()
        settings.premiumAd = { ...settings.premiumAd, ...adSettings }
        saveContentSettings(settings)
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event('adSettingsChanged'))
        }
        return res.ok
    } catch (error) {
        console.error('Error saving premium ad settings:', error)
        return false
    }
}

export const getSidebarAdSettings = async ({ force = false } = {}) => {
    return cachedAdFetch('sidebar', async () => {
        try {
            const res = await fetch('/api/ads/sidebar')
            const data = await res.json()
            if (data.enabled === false) {
                const settings = getContentSettings()
                syncContentSettingSlice('sidebarAd', { ...(settings.sidebarAd || {}), ...data, enabled: false })
                return { enabled: false, items: [] }
            }
            if (data.enabled && data.items && data.items.length > 0) {
                syncContentSettingSlice('sidebarAd', data)
                return data
            }
            return { enabled: false, items: [] }
        } catch (error) {
            console.error('Error fetching sidebar ad settings:', error)
            const settings = getContentSettings()
            if (settings.sidebarAd && settings.sidebarAd.enabled === false) {
                return { enabled: false, items: [] }
            }
            if (settings.sidebarAd?.items && settings.sidebarAd.items.length > 0) {
                return settings.sidebarAd
            }
            return { enabled: false, items: [] }
        }
    }, force)
}

export const saveSidebarAdSettings = async (adSettings) => {
    invalidateAdFetchCache('sidebar')
    try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('token') : ''
        const res = await fetch('/api/ads/sidebar', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify(adSettings)
        })
        const settings = getContentSettings()
        settings.sidebarAd = { ...settings.sidebarAd, ...adSettings }
        saveContentSettings(settings)
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new Event('adSettingsChanged'))
        }
        return res.ok
    } catch (error) {
        console.error('Error saving sidebar ad settings:', error)
        return false
    }
}

// Article Page Sidebar Ad helpers
export const getArticleAdSettings = () => {
    const settings = getContentSettings()
    const adSettings = settings.articleAd || {};
    const banner = adSettings.banner || {};
    const sticky = adSettings.sticky || {};

    return {
        banner: {
            enabled: banner.enabled === false ? false : Boolean(banner.imageUrl),
            imageUrl: banner.imageUrl || '',
            linkUrl: banner.linkUrl || '',
            title: banner.title || defaultSettings.articleAd.banner.title
        },
        sticky: {
            enabled: sticky.enabled === false ? false : Boolean(sticky.imageUrl),
            imageUrl: sticky.imageUrl || '',
            linkUrl: sticky.linkUrl || '',
            title: sticky.title || defaultSettings.articleAd.sticky.title
        }
    };
}

export const saveArticleAdSettings = (adSettings) => {
    invalidateAdFetchCache('article')
    const settings = getContentSettings()
    settings.articleAd = { ...settings.articleAd, ...adSettings }
    const res = saveContentSettings(settings)
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('adSettingsChanged'))
    }
    return res
}

// Business Sidebar Ad helpers (Homepage - "BUSINESS Advertisement")
export const getBusinessAdSettings = () => {
    const settings = getContentSettings()
    const bAd = settings.businessAd || {}
    if (bAd.enabled === false) {
        return { ...defaultSettings.businessAd, ...bAd, enabled: false }
    }
    if (bAd.imageUrl) {
        return { ...defaultSettings.businessAd, ...bAd, enabled: true }
    }
    return { ...defaultSettings.businessAd, enabled: false }
}

export const saveBusinessAdSettings = (adSettings) => {
    invalidateAdFetchCache('business')
    const settings = getContentSettings()
    settings.businessAd = { ...settings.businessAd, ...adSettings }
    const res = saveContentSettings(settings)
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('adSettingsChanged'))
    }
    return res
}

// Trending section helpers
export const getTrendingSettings = () => {
    const settings = getContentSettings()
    return settings.trending
}

export const saveTrendingSettings = (trendingSettings) => {
    const settings = getContentSettings()
    settings.trending = { ...settings.trending, ...trendingSettings }
    return saveContentSettings(settings)
}

// News management helpers
export const getNewsSettings = () => {
    const settings = getContentSettings()
    return settings.news
}

export const markNewsAsTrending = (newsId, isTrending = true) => {
    const settings = getContentSettings()
    const trendingIds = new Set(settings.news.trendingIds || [])

    if (isTrending) {
        trendingIds.add(newsId)
    } else {
        trendingIds.delete(newsId)
    }

    settings.news.trendingIds = Array.from(trendingIds)
    settings.trending.newsIds = Array.from(trendingIds)
    return saveContentSettings(settings)
}

export const isNewsTrending = (newsId) => {
    const settings = getContentSettings()
    return (settings.news.trendingIds || []).includes(newsId)
}

export const getTrendingNewsIds = () => {
    const settings = getContentSettings()
    return settings.news.trendingIds || []
}

// Check if section should be visible
export const isPremiumAdVisible = async () => {
    const settings = await getPremiumAdSettings()
    return settings.enabled
}

export const isSidebarAdVisible = async () => {
    const settings = await getSidebarAdSettings()
    return settings.enabled
}

export const isTrendingSectionVisible = () => {
    const settings = getTrendingSettings()
    return settings.enabled
}

// Reset to defaults
export const resetContentSettings = () => {
    invalidateAdFetchCache()
    if (typeof window === 'undefined') return false

    try {
        localStorage.removeItem(STORAGE_KEY)
        return true
    } catch (error) {
        console.error('Error resetting content settings:', error)
        return false
    }
}

export default {
    getContentSettings,
    saveContentSettings,
    getPremiumAdSettings,
    savePremiumAdSettings,
    getSidebarAdSettings,
    saveSidebarAdSettings,
    getTrendingSettings,
    saveTrendingSettings,
    getNewsSettings,
    markNewsAsTrending,
    isNewsTrending,
    getTrendingNewsIds,
    isPremiumAdVisible,
    isSidebarAdVisible,
    isTrendingSectionVisible,
    resetContentSettings
}

// ── Server-backed article/business ads (visible to every visitor on every device) ──
const postAdSlot = async (slot, body) => {
    try {
        const fresh = typeof window !== 'undefined' ? await getFreshToken().catch(() => null) : null
        const token = fresh || (typeof window !== 'undefined' ? localStorage.getItem('token') : '')
        const res = await fetch(`/api/ads/${slot}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
            body: JSON.stringify(body),
        })
        return res.ok
    } catch {
        return false
    }
}

const pullAdSlot = async (slot, localKey, force = false) => {
    return cachedAdFetch(slot, async () => {
        try {
            const res = await fetch(`/api/ads/${slot}?_t=${Date.now()}`, { cache: 'no-store' })
            const data = await res.json()
            if (data && data.settings) {
                const current = getContentSettings()
                const merged = { ...(current[localKey] || {}), ...data.settings }
                syncContentSettingSlice(localKey, merged)
                return merged
            }
        } catch { /* offline: use the cached copy */ }
        return null
    }, force)
}

export const fetchArticleAdSettings = async ({ force = false } = {}) => { await pullAdSlot('article', 'articleAd', force); return getArticleAdSettings() }
export const fetchBusinessAdSettings = async ({ force = false } = {}) => { await pullAdSlot('business', 'businessAd', force); return getBusinessAdSettings() }

// Admin saves: keep the old local behaviour and also store on the server.
export const saveArticleAdSettingsRemote = async (adSettings) => {
    const localOk = saveArticleAdSettings(adSettings)
    const remoteOk = await postAdSlot('article', getContentSettings().articleAd || adSettings)
    return { localOk, remoteOk }
}
export const saveBusinessAdSettingsRemote = async (adSettings) => {
    const localOk = saveBusinessAdSettings(adSettings)
    const remoteOk = await postAdSlot('business', getContentSettings().businessAd || adSettings)
    return { localOk, remoteOk }
}

// Google AdSense settings (persisted in site_settings/adsense + localStorage cache)
export const getAdSenseSettings = () => {
    const envClient = typeof process !== 'undefined' ? (process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID || '') : ''
    const settings = getContentSettings()
    return sanitizeAdSenseSettings(settings.adsense, envClient)
}

export const saveAdSenseSettings = (adsenseSettings) => {
    invalidateAdFetchCache('adsense')
    const envClient = typeof process !== 'undefined' ? (process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID || '') : ''
    const sanitized = sanitizeAdSenseSettings(adsenseSettings, envClient)
    const settings = getContentSettings()
    settings.adsense = sanitized
    const res = saveContentSettings(settings)
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('adSettingsChanged'))
    }
    return res
}

export const fetchAdSenseSettings = async ({ force = false } = {}) => {
    const envClient = typeof process !== 'undefined' ? (process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID || '') : ''
    return cachedAdFetch('adsense', async () => {
        try {
            const res = await fetch(`/api/ads/adsense?_t=${Date.now()}`, { cache: 'no-store' })
            const data = await res.json()
            if (data && data.settings) {
                const sanitized = sanitizeAdSenseSettings(data.settings, envClient)
                syncContentSettingSlice('adsense', sanitized)
                return sanitized
            }
        } catch { /* offline: fall back to cached copy */ }
        return getAdSenseSettings()
    }, force)
}

export const saveAdSenseSettingsRemote = async (adsenseSettings) => {
    const localOk = saveAdSenseSettings(adsenseSettings)
    try {
        const fresh = typeof window !== 'undefined' ? await getFreshToken().catch(() => null) : null
        const token = fresh || (typeof window !== 'undefined' ? localStorage.getItem('token') : '')
        const res = await fetch('/api/ads/adsense', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
            body: JSON.stringify({ settings: getAdSenseSettings() }),
        })
        if (res.ok) {
            const data = await res.json().catch(() => null)
            if (data?.settings) saveAdSenseSettings(data.settings)
        }
        return { localOk, remoteOk: res.ok }
    } catch {
        return { localOk, remoteOk: false }
    }
}

// One-time migration: ads that were saved only in this admin browser get copied to
// the server (if the server has none yet), so every visitor starts seeing them.
export const migrateLocalAdsToServer = async () => {
    for (const [slot, key] of [['article', 'articleAd'], ['business', 'businessAd']]) {
        try {
            const res = await fetch(`/api/ads/${slot}`)
            const data = await res.json()
            const local = getContentSettings()[key]
            const hasLocalImage = slot === 'article'
                ? Boolean(local?.banner?.imageUrl || local?.sticky?.imageUrl)
                : Boolean(local?.imageUrl)
            if (!data?.settings && hasLocalImage) await postAdSlot(slot, local)
        } catch { /* try again next time */ }
    }
}
