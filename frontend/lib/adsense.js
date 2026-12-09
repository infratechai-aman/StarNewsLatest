export const ADSENSE_SELLER_DOMAIN = 'google.com'
export const ADSENSE_RELATIONSHIP = 'DIRECT'
export const ADSENSE_CERT_AUTHORITY_ID = 'f08c47fec0942fa0'

export const ADSENSE_FORMAT_OPTIONS = [
  { value: 'auto', label: 'Responsive Auto' },
  { value: 'horizontal', label: 'Horizontal Leaderboard' },
  { value: 'vertical', label: 'Vertical Skyscraper / Sticky' },
  { value: 'rectangle', label: 'Rectangle (300x250 / 336x280)' },
  { value: 'fluid', label: 'Native Fluid (In-Article / In-Feed)' },
  { value: 'autorelaxed', label: 'Multiplex / Matched Grid' },
]

export const ADSENSE_SLOT_DEFINITIONS = [
  {
    key: 'homeTop',
    title: 'Homepage Top Leaderboard',
    placement: 'Top of homepage above featured news (replaces or sits on Header Ad slot)',
    defaultFormat: 'horizontal',
    defaultLayout: '',
    recommended: '728x90 / Responsive Horizontal',
  },
  {
    key: 'homeSidebar',
    title: 'Homepage Right Sidebar (Desktop & Mobile Card)',
    placement: 'Top-right homepage sidebar & mobile featured ad block',
    defaultFormat: 'auto',
    defaultLayout: '',
    recommended: '300x600 / 300x250 / Auto',
  },
  {
    key: 'homeMidFeed',
    title: 'Homepage Mid-Feed / Business Slot',
    placement: 'Between Latest/Crime sections on mobile & above Sports on desktop',
    defaultFormat: 'fluid',
    defaultLayout: 'in-feed',
    recommended: 'In-Feed Fluid or Responsive Banner',
  },
  {
    key: 'articleTop',
    title: 'Article Top Banner (Above Story)',
    placement: 'Inside article view just above the hero media / body',
    defaultFormat: 'horizontal',
    defaultLayout: '',
    recommended: 'Responsive Horizontal',
  },
  {
    key: 'articleInArticle',
    title: 'Inside Article Body (In-Article Native)',
    placement: 'Automatically placed inside news articles after opening paragraphs',
    defaultFormat: 'fluid',
    defaultLayout: 'in-article',
    recommended: 'In-Article Native Fluid',
  },
  {
    key: 'articleBottom',
    title: 'Article Bottom Banner (Below Story)',
    placement: 'After the article body before author box',
    defaultFormat: 'auto',
    defaultLayout: '',
    recommended: 'Responsive Auto / Rectangle',
  },
  {
    key: 'articleSidebarSticky',
    title: 'Article Sticky Right Sidebar',
    placement: 'Sticky right rail while scrolling an article',
    defaultFormat: 'vertical',
    defaultLayout: '',
    recommended: '300x600 / 160x600 Vertical',
  },
  {
    key: 'multiplexMatched',
    title: 'Article End Multiplex Grid',
    placement: 'Below Author Box on article detail page',
    defaultFormat: 'autorelaxed',
    defaultLayout: '',
    recommended: 'Multiplex (autorelaxed)',
  },
  {
    key: 'directoryFeed',
    title: 'News / Businesses / Classifieds Feed',
    placement: 'Category news archive, Business Directory, and Classifieds pages',
    defaultFormat: 'auto',
    defaultLayout: '',
    recommended: 'Responsive Auto Banner',
  },
]

const VALID_FORMATS = new Set(['auto', 'horizontal', 'vertical', 'rectangle', 'fluid', 'autorelaxed'])
const VALID_LAYOUTS = new Set(['', 'in-article', 'in-feed'])

/**
 * Normalizes a Google AdSense Publisher ID (e.g. pub-1234..., ca-pub-1234..., or 16 digits)
 * into canonical ca-pub-XXXXXXXXXXXXXXXX form, or '' if invalid.
 */
export function normalizeAdSenseClientId(value) {
  if (typeof value !== 'string') return ''
  const clean = value.trim().toLowerCase()
  if (!clean) return ''
  const match = clean.match(/^(?:ca-)?pub-(\d{16})$/) || clean.match(/^(\d{16})$/)
  return match?.[1] ? `ca-pub-${match[1]}` : ''
}

/**
 * Returns the pub-XXXXXXXXXXXXXXXX seller account ID for ads.txt from a Publisher ID.
 */
export function extractAdSensePublisherNumber(clientId) {
  const normalized = normalizeAdSenseClientId(clientId)
  return normalized ? normalized.replace(/^ca-/, '') : ''
}

/**
 * Normalizes a numeric Google AdSense ad unit slot ID (6-20 digits).
 */
export function normalizeAdSenseSlotId(value) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    value = String(Math.trunc(value))
  }
  if (typeof value !== 'string') return ''
  const digits = value.trim().replace(/\D/g, '')
  return digits.length >= 6 && digits.length <= 20 ? digits : ''
}

const buildDefaultSlots = () => {
  const slots = {}
  for (const def of ADSENSE_SLOT_DEFINITIONS) {
    slots[def.key] = {
      enabled: false,
      slotId: '',
      format: def.defaultFormat,
      layout: def.defaultLayout,
      layoutKey: '',
      fullWidthResponsive: true,
    }
  }
  return slots
}

/**
 * Builds default AdSense configuration, optionally seeded by environment Publisher ID.
 */
export function getDefaultAdSenseSettings(envClientId = '') {
  const clientId = normalizeAdSenseClientId(envClientId)
  return {
    enabled: false,
    clientId,
    autoAdsEnabled: true,
    verifyMetaEnabled: true,
    testMode: false,
    adsTxtCustom: '',
    slots: buildDefaultSlots(),
  }
}

/**
 * Sanitizes incoming AdSense settings payload while preserving defaults for missing keys.
 */
export function sanitizeAdSenseSettings(input, envClientId = '') {
  const defaults = getDefaultAdSenseSettings(envClientId)
  if (!input || typeof input !== 'object') return defaults

  const normalizedClientId =
    normalizeAdSenseClientId(input.clientId) || defaults.clientId

  const rawCustomLines = typeof input.adsTxtCustom === 'string'
    ? input.adsTxtCustom
        .split(/\r?\n/)
        .map((line) => line.replace(/[\x00-\x1f\x7f]/g, '').trim())
        .filter((line) => line && !line.toLowerCase().includes('script'))
        .slice(0, 30)
        .join('\n')
    : ''

  const rawSlots = input.slots && typeof input.slots === 'object' ? input.slots : {}
  const slots = {}

  for (const def of ADSENSE_SLOT_DEFINITIONS) {
    const incoming = rawSlots[def.key] && typeof rawSlots[def.key] === 'object' ? rawSlots[def.key] : {}
    const format = VALID_FORMATS.has(incoming.format) ? incoming.format : def.defaultFormat
    const layout = VALID_LAYOUTS.has(incoming.layout) ? incoming.layout : def.defaultLayout
    const layoutKey = typeof incoming.layoutKey === 'string'
      ? incoming.layoutKey.trim().replace(/[^A-Za-z0-9_+-]/g, '').slice(0, 64)
      : ''

    slots[def.key] = {
      enabled: Boolean(incoming.enabled),
      slotId: normalizeAdSenseSlotId(incoming.slotId),
      format,
      layout,
      layoutKey,
      fullWidthResponsive: incoming.fullWidthResponsive !== false,
    }
  }

  return {
    enabled: Boolean(input.enabled),
    clientId: normalizedClientId,
    autoAdsEnabled: input.autoAdsEnabled !== false,
    verifyMetaEnabled: input.verifyMetaEnabled !== false,
    testMode: Boolean(input.testMode),
    adsTxtCustom: rawCustomLines.slice(0, 2000),
    slots,
  }
}

/**
 * Builds standard IAB ads.txt response body for StarNews India.
 */
export function buildAdsTxtContent(settings, envClientId = '') {
  const pubId = extractAdSensePublisherNumber(settings?.clientId || envClientId)
  const lines = []
  if (pubId) {
    lines.push(`${ADSENSE_SELLER_DOMAIN}, ${pubId}, ${ADSENSE_RELATIONSHIP}, ${ADSENSE_CERT_AUTHORITY_ID}`)
  } else {
    lines.push('# StarNews India ads.txt')
    lines.push('# Set your Google AdSense Publisher ID (ca-pub-XXXXXXXXXXXXXXXX) in Admin Dashboard -> Content & Ads -> Google AdSense')
  }
  if (typeof settings?.adsTxtCustom === 'string' && settings.adsTxtCustom.trim()) {
    for (const extra of settings.adsTxtCustom.split(/\r?\n/)) {
      const clean = extra.trim()
      if (clean && !lines.includes(clean)) lines.push(clean)
    }
  }
  return `${lines.join('\n')}\n`
}

/**
 * Returns true when AdSense is globally enabled with a valid Publisher ID.
 */
export function isAdSenseActive(settings) {
  return Boolean(settings?.enabled && normalizeAdSenseClientId(settings?.clientId))
}

/**
 * Returns true when a specific AdSense placement slot is active with a valid Slot ID.
 */
export function isAdSenseSlotActive(settings, slotKey) {
  if (!isAdSenseActive(settings)) return false
  const slot = settings?.slots?.[slotKey]
  return Boolean(slot?.enabled && normalizeAdSenseSlotId(slot?.slotId))
}

/**
 * Policy guard: prevents AdSense scripts/units on internal dashboards and auth routes.
 */
export function isAdSenseDisallowedPath(pathname = '') {
  const path = String(pathname || '').toLowerCase()
  return (
    path.startsWith('/admin') ||
    path.startsWith('/reporter') ||
    path.startsWith('/login') ||
    path.startsWith('/register')
  )
}
