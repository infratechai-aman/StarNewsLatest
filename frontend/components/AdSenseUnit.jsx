'use client'

import { useEffect, useRef, useState } from 'react'
import {
  isAdSenseDisallowedPath,
  isAdSenseSlotActive,
  normalizeAdSenseClientId,
  normalizeAdSenseSlotId,
} from '@/lib/adsense'
import { fetchAdSenseSettings, getAdSenseSettings } from '@/lib/contentStore'

let sharedAdSenseState = null
let pendingFetch = null
const listeners = new Set()

const notifyListeners = (next) => {
  sharedAdSenseState = next
  for (const fn of listeners) {
    try { fn(next) } catch {}
  }
}

/**
 * Shared React hook backed by cached `/api/ads/adsense` state and live admin updates.
 */
export function useAdSenseSettings() {
  const [settings, setSettings] = useState(() => sharedAdSenseState || getAdSenseSettings())

  useEffect(() => {
    let mounted = true
    const syncLocal = (next) => {
      if (mounted && next) setSettings(next)
    }
    listeners.add(syncLocal)

    if (!sharedAdSenseState) {
      sharedAdSenseState = getAdSenseSettings()
    }
    const disallowed = isAdSenseDisallowedPath(window.location.pathname)
    if (!disallowed && !pendingFetch) {
      pendingFetch = fetchAdSenseSettings()
        .then((res) => {
          notifyListeners(res)
          return res
        })
        .catch(() => sharedAdSenseState)
        .finally(() => {
          pendingFetch = null
        })
    }

    // Sync from localStorage without making network calls so multi-tab `storage`
    // events never cascade into `/api/ads/adsense` storms.
    const handleLocalSync = (e) => {
      if (e?.type === 'storage' && e.key && e.key !== 'starnews_content_settings') return
      notifyListeners(getAdSenseSettings())
    }

    window.addEventListener('adSettingsChanged', handleLocalSync)
    window.addEventListener('storage', handleLocalSync)
    return () => {
      mounted = false
      listeners.delete(syncLocal)
      window.removeEventListener('adSettingsChanged', handleLocalSync)
      window.removeEventListener('storage', handleLocalSync)
    }
  }, [])

  return settings
}

/**
 * Renders a responsive, In-Article, In-Feed, or Multiplex Google AdSense unit
 * for the given slot key, safely initializing `(window.adsbygoogle).push({})` once.
 */
export default function AdSenseUnit({
  slotKey,
  className = '',
  style = {},
  showLabel = true,
  label = 'Advertisement',
  settings: overrideSettings = null,
}) {
  const hookSettings = useAdSenseSettings()
  const settings = overrideSettings || hookSettings
  const insRef = useRef(null)
  const pushedKeyRef = useRef('')

  const pathname = typeof window !== 'undefined' ? window.location.pathname : ''
  const allowedPath = !isAdSenseDisallowedPath(pathname)
  const slotActive = allowedPath && isAdSenseSlotActive(settings, slotKey)

  const clientId = normalizeAdSenseClientId(settings?.clientId || '')
  const slot = settings?.slots?.[slotKey] || {}
  const slotId = normalizeAdSenseSlotId(slot.slotId || '')
  const format = slot.format || 'auto'
  const layout = slot.layout || ''
  const layoutKey = slot.layoutKey || ''
  const fullWidthResponsive = slot.fullWidthResponsive !== false
  const testMode = Boolean(settings?.testMode)

  const renderKey = `${slotKey}|${clientId}|${slotId}|${format}|${layout}|${layoutKey}|${testMode ? '1' : '0'}`

  useEffect(() => {
    if (!slotActive || typeof window === 'undefined') return

    // Ensure AdSense script is injected if admin enabled AdSense dynamically
    if (clientId && !document.querySelector('script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]')) {
      const s = document.createElement('script')
      s.id = 'starnews-adsense-script'
      s.async = true
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${clientId}`
      s.crossOrigin = 'anonymous'
      document.head.appendChild(s)
    }

    const el = insRef.current
    if (!el || el.dataset.adsbygoogleStatus) return
    if (pushedKeyRef.current === renderKey) return

    pushedKeyRef.current = renderKey
    try {
      ;(window.adsbygoogle = window.adsbygoogle || []).push({})
    } catch {
      // Ignore duplicate / blocker errors silently
    }
  }, [slotActive, clientId, renderKey])

  if (!slotActive) return null

  const insStyle = {
    display: 'block',
    width: '100%',
    ...(format === 'fluid' && layout === 'in-article' ? { textAlign: 'center' } : {}),
    ...style,
  }

  return (
    <div
      className={`adsense-slot adsense-slot-${slotKey} w-full overflow-hidden rounded-xl border border-gray-200/70 bg-gray-50/70 p-2 ${className}`}
      data-adsense-slot={slotKey}
    >
      {showLabel && (
        <div className="mb-1 flex items-center justify-between px-1">
          <span className="text-[9px] font-bold uppercase tracking-widest text-gray-400">
            {label}
          </span>
        </div>
      )}
      <ins
        key={renderKey}
        ref={insRef}
        className="adsbygoogle"
        style={insStyle}
        data-ad-client={clientId}
        data-ad-slot={slotId}
        data-ad-format={format}
        {...(format === 'fluid' && layout ? { 'data-ad-layout': layout } : {})}
        {...(format === 'fluid' && layout === 'in-feed' && layoutKey ? { 'data-ad-layout-key': layoutKey } : {})}
        {...(format !== 'fluid' && format !== 'autorelaxed'
          ? { 'data-full-width-responsive': fullWidthResponsive ? 'true' : 'false' }
          : {})}
        {...(testMode ? { 'data-adtest': 'on' } : {})}
      />
    </div>
  )
}
