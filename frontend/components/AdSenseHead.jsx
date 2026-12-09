'use client'

import { useEffect } from 'react'
import { isAdSenseDisallowedPath, normalizeAdSenseClientId } from '@/lib/adsense'
import { fetchAdSenseSettings, getAdSenseSettings } from '@/lib/contentStore'

function ensureAdSenseHeadTags(settings) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return
  if (isAdSenseDisallowedPath(window.location.pathname)) return

  const clientId = normalizeAdSenseClientId(settings?.clientId || '')
  if (!clientId) return

  // Verification meta tag (only requires Publisher ID when verifyMetaEnabled is on)
  if (settings?.verifyMetaEnabled !== false || settings?.enabled) {
    let meta = document.querySelector('meta[name="google-adsense-account"]')
    if (!meta) {
      meta = document.createElement('meta')
      meta.setAttribute('name', 'google-adsense-account')
      document.head.appendChild(meta)
    }
    if (meta.getAttribute('content') !== clientId) {
      meta.setAttribute('content', clientId)
    }
  }

  // AdSense script tag powers both Auto Ads and manual <ins class="adsbygoogle"> units
  if (settings?.enabled) {
    const scriptId = 'starnews-adsense-script'
    const desiredSrc = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${clientId}`
    const existing =
      document.getElementById(scriptId) ||
      document.querySelector('script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]')
    if (!existing) {
      const s = document.createElement('script')
      s.id = scriptId
      s.async = true
      s.src = desiredSrc
      s.crossOrigin = 'anonymous'
      document.head.appendChild(s)
    }
  }
}

export default function AdSenseHead({ initialSettings = null }) {
  useEffect(() => {
    const apply = (st) => ensureAdSenseHeadTags(st || getAdSenseSettings())

    if (initialSettings) {
      apply(initialSettings)
    } else {
      apply(getAdSenseSettings())
    }

    fetchAdSenseSettings().then((st) => apply(st)).catch(() => {})

    const onSettingsChange = () => {
      fetchAdSenseSettings().then((st) => apply(st)).catch(() => apply(getAdSenseSettings()))
    }
    window.addEventListener('adSettingsChanged', onSettingsChange)
    window.addEventListener('storage', onSettingsChange)
    return () => {
      window.removeEventListener('adSettingsChanged', onSettingsChange)
      window.removeEventListener('storage', onSettingsChange)
    }
  }, [initialSettings])

  return null
}
