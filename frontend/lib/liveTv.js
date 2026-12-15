import crypto from 'node:crypto';
import { extractYouTubeId } from './youtube.js';

export const MAX_LIVE_TV_STREAMS = 100;
export const ALLOWED_LIVE_TV_CATEGORIES = new Set([
    'news',
    'kids',
    'business',
    'devotional',
    'music',
    'sports',
]);

/**
 * Validates and normalizes an Admin Live TV payload before saving to Firestore.
 * Accepts any YouTube URL format supported by extractYouTubeId (watch, live, shorts, youtu.be, m.youtube.com, 11-char ID).
 */
export function validateAdminLiveTvPayload(body) {
    if (!body || typeof body !== 'object') {
        return { error: 'Invalid request body' };
    }

    const rawStreams = Array.isArray(body.streams) ? body.streams : [];
    if (rawStreams.length > MAX_LIVE_TV_STREAMS) {
        return { error: `Maximum ${MAX_LIVE_TV_STREAMS} streams allowed` };
    }

    const normalizedStreams = [];
    const seenIds = new Set();

    for (let i = 0; i < rawStreams.length; i++) {
        const s = rawStreams[i] || {};
        const title = String(s.title || '').trim();
        const url = String(s.url || '').trim();

        if (!title) {
            return { error: `Stream #${i + 1}: Title is required` };
        }
        if (title.length > 150) {
            return { error: 'Stream title must be under 150 characters' };
        }
        if (!url || !extractYouTubeId(url)) {
            return {
                error: `Invalid YouTube URL or ID: "${url}". Please enter a valid YouTube link or 11-character video ID.`,
            };
        }

        const rawCategory = String(s.category || 'news').toLowerCase().trim();
        const category = ALLOWED_LIVE_TV_CATEGORIES.has(rawCategory) ? rawCategory : 'news';
        const id = s.id ? String(s.id).trim() : crypto.randomUUID();
        if (seenIds.has(id)) continue;
        seenIds.add(id);

        normalizedStreams.push({
            id,
            title,
            channelName: String(s.channelName || title).trim() || 'Live Channel',
            category,
            url,
            isLive: s.isLive !== false,
            isActive: s.isActive !== false,
            viewers: String(s.viewers || '10K').trim() || '10K',
            description: String(s.description || '').trim(),
            order: typeof s.order === 'number' && Number.isFinite(s.order) ? s.order : i + 1,
            addedAt: s.addedAt || new Date().toISOString(),
        });
    }

    const activeOrAny = normalizedStreams.find((s) => s.id === body.primaryStreamId);
    const primaryStreamId = activeOrAny
        ? activeOrAny.id
        : (normalizedStreams[0]?.id || null);

    return {
        config: {
            enabled: body.enabled !== false,
            streams: normalizedStreams,
            primaryStreamId,
            updatedAt: new Date().toISOString(),
        },
    };
}

/**
 * Produces the public Live TV payload strictly from Admin-configured streams.
 * No hardcoded fallback channels are ever injected.
 */
export function buildPublicLiveTvConfig(configData) {
    if (!configData || typeof configData !== 'object' || configData.enabled !== true) {
        return {
            enabled: false,
            streams: [],
            primaryStreamId: null,
        };
    }

    const rawStreams = Array.isArray(configData.streams) ? configData.streams : [];
    const activeStreams = rawStreams
        .map((s, index) => ({ stream: s, index }))
        .filter(({ stream }) => stream && stream.isActive !== false && Boolean(extractYouTubeId(stream.url)))
        .sort((a, b) => {
            const ao = typeof a.stream.order === 'number' ? a.stream.order : a.index;
            const bo = typeof b.stream.order === 'number' ? b.stream.order : b.index;
            return ao - bo;
        })
        .map(({ stream }) => ({
            id: String(stream.id || ''),
            title: String(stream.title || 'Live Stream'),
            channelName: String(stream.channelName || stream.title || 'Live Channel'),
            category: String(stream.category || 'news'),
            url: String(stream.url || ''),
            thumbnail: stream.thumbnail || null,
            isLive: stream.isLive !== false,
            isActive: true,
            viewers: String(stream.viewers || '10K'),
            description: String(stream.description || ''),
        }));

    if (activeStreams.length === 0) {
        return {
            enabled: true,
            streams: [],
            primaryStreamId: null,
        };
    }

    const requestedPrimary = configData.primaryStreamId;
    const primaryStreamId = activeStreams.some((s) => s.id === requestedPrimary)
        ? requestedPrimary
        : activeStreams[0].id;

    return {
        enabled: true,
        streams: activeStreams,
        primaryStreamId,
    };
}
