import { NextResponse } from 'next/server'

// Hardcoded external YouTube channel feeds were removed so Live TV renders only
// Admin-configured streams from /api/live-tv.
export const dynamic = 'force-dynamic'

export async function GET() {
  return NextResponse.json(
    { videos: [], channels: [], updatedAt: new Date().toISOString() },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } },
  )
}
