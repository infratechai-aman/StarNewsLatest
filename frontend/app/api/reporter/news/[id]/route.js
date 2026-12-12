import { getDb } from '@/lib/firebaseAdmin';
import { requireReporterOrAdmin, isSuperAdmin } from '@/lib/auth';
import { NextResponse } from 'next/server';
import { purgeCache } from '@/lib/cache';
import { localizeArticleFields } from '@/lib/translation';
import { resolveFacebookShareUrl } from '@/lib/facebook';
import { extractInlineImageFromContent, extractInlineYoutubeUrl, extractInlineFacebookUrl } from '@/lib/articleMedia';

const purgeNewsCaches = () => { ['news_', 'admin_news_list_', 'admin_pending', 'admin_stats', 'admin_reporters_with_stats'].forEach(k => purgeCache(k)); };


// Whitelist of allowed fields for reporter news updates
const ALLOWED_UPDATE_FIELDS = [
    'title', 'content', 'sourceLanguage', 'categoryId', 'category', 'city',
    'mainImage', 'galleryImages', 'videoUrl', 'youtubeUrl', 'facebookUrl',
    'tags', 'metaDescription', 'authorName', 'thumbnailUrl', 'thumbnails',
    'featured', 'showOnHome'
];

export async function DELETE(request, { params }) {
    const authResult = await requireReporterOrAdmin(request);
    if (authResult.error) {
        return NextResponse.json({ error: authResult.error }, { status: authResult.status });
    }

    const { id } = params;
    const db = getDb();
    if (!db) return NextResponse.json({ error: 'Service Unavailable' }, { status: 503 });

    try {
        const docRef = db.collection('news_articles').doc(id);
        const doc = await docRef.get();

        if (!doc.exists) return NextResponse.json({ error: 'Not found' }, { status: 404 });

        const docData = doc.data();
        const isAdmin = isSuperAdmin(authResult.user);
        const isOwner = docData.authorId === authResult.user.userId || (docData.authorEmail && docData.authorEmail === authResult.user.email);

        // Ensure owner or admin
        if (!isOwner && !isAdmin) {
            return NextResponse.json({ error: 'Forbidden: You can only delete your own articles' }, { status: 403 });
        }

        await docRef.delete();
        purgeNewsCaches();
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Reporter news DELETE error:', error.message);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

export async function PUT(request, { params }) {
    const authResult = await requireReporterOrAdmin(request);
    if (authResult.error) {
        return NextResponse.json({ error: authResult.error }, { status: authResult.status });
    }

    const { id } = params;
    const db = getDb();
    if (!db) return NextResponse.json({ error: 'Service Unavailable' }, { status: 503 });

    try {
        const docRef = db.collection('news_articles').doc(id);
        const doc = await docRef.get();

        if (!doc.exists) return NextResponse.json({ error: 'Not found' }, { status: 404 });

        const docData = doc.data();
        const isAdmin = isSuperAdmin(authResult.user);
        const isOwner = docData.authorId === authResult.user.userId || (docData.authorEmail && docData.authorEmail === authResult.user.email);

        // Ensure owner or admin
        if (!isOwner && !isAdmin) {
            return NextResponse.json({ error: 'Forbidden: You can only edit your own articles' }, { status: 403 });
        }

        const body = await request.json();

        // Whitelist fields to prevent mass assignment
        const updateData = {};
        for (const field of ALLOWED_UPDATE_FIELDS) {
            if (body[field] !== undefined) {
                updateData[field] = body[field];
            }
        }

        if (updateData.facebookUrl !== undefined) {
            updateData.facebookUrl = updateData.facebookUrl
                ? ((await resolveFacebookShareUrl(updateData.facebookUrl)) || '')
                : '';
        }

        // Ensure title, content, and metaDescription stay translated under consistent sourceLanguage
        if (updateData.title !== undefined || updateData.content !== undefined || updateData.metaDescription !== undefined) {
            const localized = await localizeArticleFields({
                title: updateData.title !== undefined ? updateData.title : docData.title,
                content: updateData.content !== undefined ? updateData.content : docData.content,
                metaDescription: updateData.metaDescription !== undefined ? updateData.metaDescription : (docData.metaDescription || ''),
                existing: docData,
                sourceLanguage: updateData.sourceLanguage || docData.sourceLanguage || 'auto',
            });
            if (updateData.title !== undefined) updateData.title = localized.title;
            if (updateData.content !== undefined) updateData.content = localized.content;
            if (updateData.metaDescription !== undefined) updateData.metaDescription = localized.metaDescription;
            updateData.sourceLanguage = localized.sourceLanguage;
        }

        const effectiveContent = updateData.content !== undefined ? updateData.content : docData.content;
        if (!updateData.mainImage) {
            const fallbackImg =
                updateData.thumbnailUrl ||
                (Array.isArray(updateData.galleryImages) ? updateData.galleryImages[0] : '') ||
                extractInlineImageFromContent(effectiveContent);
            if (fallbackImg) updateData.mainImage = fallbackImg;
        }
        if (!updateData.youtubeUrl && !updateData.videoUrl) {
            const inlineYt = extractInlineYoutubeUrl(effectiveContent);
            if (inlineYt) {
                updateData.youtubeUrl = inlineYt;
                updateData.videoUrl = inlineYt;
            }
        }
        if (!updateData.facebookUrl) {
            const inlineFb = extractInlineFacebookUrl(effectiveContent);
            if (inlineFb) updateData.facebookUrl = inlineFb;
        }

        // Keep authorImage synced with reporter's latest profile picture when owner saves
        if (isOwner && authResult.user.profileImage !== undefined) {
            updateData.authorImage = authResult.user.profileImage || '';
        }

        // Force pending on resave
        updateData.approvalStatus = 'pending';
        updateData.updatedAt = new Date().toISOString();

        await docRef.update(updateData);
        purgeNewsCaches();
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Reporter news PUT error:', error.message);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
