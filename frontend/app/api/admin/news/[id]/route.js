import { getDb } from '@/lib/firebaseAdmin';
import { requireSuperAdmin } from '@/lib/auth';
import { enforceFeaturedLimit } from '@/lib/featured';
import { NextResponse } from 'next/server';
import { localizeArticleFields } from '@/lib/translation';
import { resolveFacebookShareUrl } from '@/lib/facebook';
import { purgeCache } from '@/lib/cache';
import { resolveAuthorImageForArticle } from '@/lib/authorProfile';

export const dynamic = 'force-dynamic';

// Whitelist of allowed fields for news updates
const ALLOWED_NEWS_FIELDS = [
    'title', 'content', 'sourceLanguage', 'categoryId', 'category', 'city',
    'mainImage', 'galleryImages', 'videoUrl', 'youtubeUrl', 'facebookUrl',
    'tags', 'metaDescription', 'authorName', 'thumbnailUrl',
    'featured', 'approvalStatus', 'active', 'genre',
    'showOnHome', 'publishedAt', 'thumbnails'
];

function sanitizeBody(body, allowedFields) {
    const sanitized = {};
    for (const field of allowedFields) {
        if (body[field] !== undefined) {
            sanitized[field] = body[field];
        }
    }
    return sanitized;
}

// PUT: Update News (Admin)
export async function PUT(request, { params }) {
    const db = getDb();

    const authResult = await requireSuperAdmin(request);
    if (authResult.error) {
        return NextResponse.json({ error: authResult.error }, { status: authResult.status });
    }

    try {
        const id = params.id;
        const body = await request.json();

        // Whitelist fields to prevent mass assignment
        const updateData = sanitizeBody(body, ALLOWED_NEWS_FIELDS);
        updateData.updatedAt = new Date().toISOString();

        if (updateData.facebookUrl !== undefined) {
            updateData.facebookUrl = updateData.facebookUrl
                ? ((await resolveFacebookShareUrl(updateData.facebookUrl)) || '')
                : '';
        }

        const docRef = db.collection('news_articles').doc(id);
        const doc = await docRef.get();

        if (!doc.exists) {
            return NextResponse.json({ error: 'Article not found' }, { status: 404 });
        }

        // Translate string fields consistently under authored/detected sourceLanguage
        const existingData = doc.data() || {};
        if (updateData.title !== undefined || updateData.content !== undefined || updateData.metaDescription !== undefined) {
            const localized = await localizeArticleFields({
                title: updateData.title !== undefined ? updateData.title : existingData.title,
                content: updateData.content !== undefined ? updateData.content : existingData.content,
                metaDescription: updateData.metaDescription !== undefined ? updateData.metaDescription : (existingData.metaDescription || ''),
                existing: existingData,
                sourceLanguage: updateData.sourceLanguage || existingData.sourceLanguage || 'auto',
            });
            if (updateData.title !== undefined) updateData.title = localized.title;
            if (updateData.content !== undefined) updateData.content = localized.content;
            if (updateData.metaDescription !== undefined) updateData.metaDescription = localized.metaDescription;
            updateData.sourceLanguage = localized.sourceLanguage;
        }

        // Keep authorImage aligned with the attributed author (never stamp Admin avatar on reporter bylines)
        updateData.authorImage = await resolveAuthorImageForArticle(db, {
            authorId: existingData.authorId || authResult.user.userId,
            authorEmail: existingData.authorEmail || authResult.user.email || '',
            authorName: updateData.authorName !== undefined ? updateData.authorName : existingData.authorName,
            authorImage: existingData.authorImage || '',
        });

        // Clean up protected fields that shouldn't be modified via update
        delete updateData.id;
        delete updateData.createdAt;

        if (updateData.featured === true && !doc.data()?.featured) updateData.featuredAt = new Date().toISOString();
        await docRef.update(updateData);
        if (updateData.featured === true || updateData.approvalStatus === 'approved') await enforceFeaturedLimit(db);
        purgeCache('news_');
        purgeCache('admin_news_list_'); // Invalidate admin list cache

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error updating admin news:', error.message);
        return NextResponse.json({ error: 'Failed to update article' }, { status: 500 });
    }
}

// DELETE: Remove News (Admin)
export async function DELETE(request, { params }) {
    const db = getDb();

    const authResult = await requireSuperAdmin(request);
    if (authResult.error) {
        return NextResponse.json({ error: authResult.error }, { status: authResult.status });
    }

    try {
        const id = params.id;
        await db.collection('news_articles').doc(id).delete();
        purgeCache('news_');
        purgeCache('admin_news_list_'); // Invalidate admin list cache

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Error deleting admin news:', error.message);
        return NextResponse.json({ error: 'Failed to delete article' }, { status: 500 });
    }
}
