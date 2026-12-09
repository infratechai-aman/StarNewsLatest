import { buildAdsTxtContent } from '@/lib/adsense'
import { getServerAdSenseSettings } from '@/lib/adsenseServer'

export const dynamic = 'force-dynamic'

export async function GET() {
  const envClient =
    process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID || process.env.ADSENSE_PUBLISHER_ID || ''
  const settings = await getServerAdSenseSettings({ bypassCache: true, timeoutMs: 2500 })
  const body = buildAdsTxtContent(settings, envClient)
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=300',
    },
  })
}
