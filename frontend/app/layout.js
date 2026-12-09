import './globals.css'
import { Noto_Sans_Devanagari, Plus_Jakarta_Sans } from 'next/font/google'
import { Toaster } from '@/components/ui/toaster'
import InteractionGuard from '@/components/InteractionGuard'
import AdSenseHead from '@/components/AdSenseHead'
import { getServerAdSenseSettings } from '@/lib/adsenseServer'
import { normalizeAdSenseClientId } from '@/lib/adsense'

const notoDevanagari = Noto_Sans_Devanagari({
  subsets: ['devanagari', 'latin'],
  weight: ['400', '500', '600', '700', '800', '900'],
  variable: '--font-devanagari',
  display: 'swap',
})

const jakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
  display: 'swap',
})

export const metadata = {
  title: 'StarNews India - Breaking News 24x7',
  description: 'Your trusted source for breaking news, local updates, and business directory',
  icons: {
    icon: [
      { url: '/starnews-favicon.png', type: 'image/png', sizes: '256x256' },
      { url: '/favicon.ico', sizes: 'any' },
    ],
    shortcut: '/starnews-favicon.png',
    apple: '/apple-touch-icon.png',
  },
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
}

export default async function RootLayout({ children }) {
  const adsenseSettings = await getServerAdSenseSettings().catch(() => null)
  const adsenseClientId = normalizeAdSenseClientId(adsenseSettings?.clientId || '')
  const showAdSenseMeta = Boolean(adsenseClientId && (adsenseSettings?.verifyMetaEnabled !== false || adsenseSettings?.enabled))
  const loadAdSenseScript = Boolean(adsenseClientId && adsenseSettings?.enabled)

  return (
    <html lang="hi" className={`${notoDevanagari.variable} ${jakartaSans.variable} overflow-x-hidden supports-[overflow:clip]:overflow-x-clip max-w-full`} suppressHydrationWarning>
      <head>
        <meta name="referrer" content="strict-origin-when-cross-origin" />
        <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=5" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://firestore.googleapis.com" />
        <link rel="dns-prefetch" href="https://firebasestorage.googleapis.com" />
        {showAdSenseMeta && (
          <meta name="google-adsense-account" content={adsenseClientId} />
        )}
        {loadAdSenseScript && (
          <script
            id="starnews-adsense-script"
            async
            src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsenseClientId}`}
            crossOrigin="anonymous"
          />
        )}
      </head>
      <body className="font-sans antialiased overflow-x-hidden supports-[overflow:clip]:overflow-x-clip max-w-full min-h-screen" suppressHydrationWarning>
        <AdSenseHead initialSettings={adsenseSettings} />
        <InteractionGuard />
        {children}
        <Toaster />
      </body>
    </html>
  )
}
