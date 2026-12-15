import { getDb } from '@/lib/firebaseAdmin';
import { NextResponse } from 'next/server';
import { getCache, setCache } from '@/lib/cache';
import { extractYouTubeId, youtubeIdFromThumbnail } from '@/lib/youtube';
import { buildPublicLiveTvConfig } from '@/lib/liveTv';
import { withDeadline } from '@/lib/deadline';

export const dynamic = 'force-dynamic';

const THUMB_TTL = 6 * 60 * 60 * 1000;

async function isThumbAlive(id) {
  const key = `yt_thumb_${id}`;
  const cached = getCache(key);
  if (cached !== null && cached !== undefined) return cached;
  let alive = true;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch(`https://i.ytimg.com/vi/${id}/mqdefault.jpg`, { method: 'HEAD', signal: ctrl.signal });
    clearTimeout(t);
    if (res.status === 404) alive = false;
  } catch { /* keep alive = true */ }
  setCache(key, alive, THUMB_TTL);
  return alive;
}

async function annotateThumbnails(streams) {
  return Promise.all(streams.map(async (s) => {
    const storedYtId = youtubeIdFromThumbnail(s.thumbnail);
    if (s.thumbnail && !storedYtId) return s;
    const id = storedYtId || extractYouTubeId(s.url);
    if (!id) return { ...s, thumbAvailable: false };
    const alive = await isThumbAlive(id);
    return {
      ...s,
      thumbAvailable: alive,
      thumbnail: alive ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : null,
    };
  }));
}

// GET: Public Live TV config — serves ONLY Admin-configured & active streams (zero hardcoded defaults)
export async function GET() {
  const CACHE_KEY = 'api_live_tv_config_v2';
  const cachedData = getCache(CACHE_KEY);
  if (cachedData) {
    return NextResponse.json(cachedData, {
      headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
    });
  }

  const db = getDb();
  try {
    if (!db) {
      return NextResponse.json(
        { enabled: false, streams: [], primaryStreamId: null },
        { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
      );
    }

    const doc = await withDeadline(db.collection('settings').doc('live_tv_config').get(), 4000);
    const rawConfig = doc.exists ? doc.data() : null;
    const basePayload = buildPublicLiveTvConfig(rawConfig);

    const annotatedStreams = basePayload.enabled && basePayload.streams.length > 0
      ? await annotateThumbnails(basePayload.streams)
      : [];

    const responseData = {
      enabled: basePayload.enabled,
      streams: annotatedStreams,
      primaryStreamId: basePayload.primaryStreamId,
    };

    setCache(CACHE_KEY, responseData, 3 * 60 * 1000);
    return NextResponse.json(responseData, {
      headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' },
    });
  } catch (error) {
    console.error('Error fetching live TV config:', error);
    return NextResponse.json(
      { enabled: false, streams: [], primaryStreamId: null },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  }
}
