import { getDb } from '@/lib/firebaseAdmin';
import { requireReporterOrAdmin } from '@/lib/auth';
import { NextResponse } from 'next/server';
import { purgeCache } from '@/lib/cache';

const purgeNewsCaches = () => { ['news_', 'admin_news_list_', 'admin_pending', 'admin_stats', 'admin_reporters_with_stats'].forEach(k => purgeCache(k)); };

import { localizeArticleFields, getMaxLocalizedLength } from '@/lib/translation';
import { resolveFacebookShareUrl } from '@/lib/facebook';
import { extractInlineImageFromContent, extractInlineYoutubeUrl, extractInlineFacebookUrl } from '@/lib/articleMedia';

// GET: My Submitted News
export async function GET(request) {
    const authResult = await requireReporterOrAdmin(request);
    if (authResult.error) {
        return NextResponse.json({ error: authResult.error }, { status: authResult.status });
    }

    const db = getDb();
    if (!db) return NextResponse.json({ error: 'Database connection failed' }, { status: 503 });

    try {
        let articles = [];
        try {
            // Primary Strategy: Server-side sort (Requires Index)
            const snapshot = await db.collection('news_articles')
                .where('authorId', '==', authResult.user.userId)
                .orderBy('createdAt', 'desc')
                .get();
            articles = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        } catch (indexError) {
            console.warn('Indexing fallback triggered for reporter news');
            // Fallback Strategy: In-memory sort (No index required)
            const snapshot = await db.collection('news_articles')
                .where('authorId', '==', authResult.user.userId)
                .get();
            articles = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
            articles.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        }

        return NextResponse.json({ articles }, {
            headers: { 'Cache-Control': 'no-store, must-revalidate' }
        });
    } catch (error) {
        console.error('Reporter news GET error:', error.message);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

// POST: Submit News for Review
export async function POST(request) {
    const authResult = await requireReporterOrAdmin(request);
    if (authResult.error) {
        return NextResponse.json({ error: authResult.error }, { status: authResult.status });
    }

    const db = getDb();
    if (!db) return NextResponse.json({ error: 'Database connection failed' }, { status: 503 });

    try {
        const body = await request.json();
        const { title, content, sourceLanguage, categoryId, category, city, mainImage, galleryImages, videoUrl, youtubeUrl, facebookUrl, tags, metaDescription, authorName, thumbnailUrl, thumbnails, featured, showOnHome } = body;

        // Content size limits
        if (!title || !content) {
            return NextResponse.json({ error: 'Title and content are required' }, { status: 400 });
        }
        if (getMaxLocalizedLength(title) > 500) {
            return NextResponse.json({ error: 'Title must be under 500 characters' }, { status: 400 });
        }
        if (getMaxLocalizedLength(content) > 500000) {
            return NextResponse.json({ error: 'Content too large (max 500KB)' }, { status: 400 });
        }

        // Localize consistently under authored/detected sourceLanguage
        const [localized, resolvedFacebookUrl] = await Promise.all([
            localizeArticleFields({
                title,
                content,
                metaDescription: metaDescription || '',
                sourceLanguage: sourceLanguage || 'auto',
            }),
            facebookUrl
                ? resolveFacebookShareUrl(facebookUrl).then(u => u || '')
                : Promise.resolve('')
        ]);

        // Resolve Category
        let finalCategoryId = categoryId || category;

        const resolvedMainImage =
            mainImage ||
            thumbnailUrl ||
            (Array.isArray(galleryImages) ? galleryImages[0] : '') ||
            extractInlineImageFromContent(localized.content) ||
            '';
        const resolvedYoutube = (youtubeUrl || videoUrl || '').trim() || extractInlineYoutubeUrl(localized.content);
        const resolvedFbInput = resolvedFacebookUrl || extractInlineFacebookUrl(localized.content);
        const resolvedThumb = thumbnailUrl || resolvedMainImage;

        const newArticle = {
            title: localized.title,
            content: localized.content,
            sourceLanguage: localized.sourceLanguage,
            categoryId: finalCategoryId,
            city: city || '',
            genre: 'breaking',
            mainImage: resolvedMainImage,
            galleryImages: galleryImages || [],
            videoUrl: resolvedYoutube,
            youtubeUrl: resolvedYoutube,
            facebookUrl: resolvedFbInput,
            tags: tags || [],
            metaDescription: localized.metaDescription,
            authorId: authResult.user.userId,
            authorEmail: authResult.user.email || '',
            authorName: authorName || authResult.user.name || '',
            authorImage: authResult.user.profileImage || '',
            thumbnailUrl: resolvedThumb,
            thumbnails: thumbnails || (resolvedThumb ? [resolvedThumb] : []),
            featured: featured || false,
            showOnHome: showOnHome !== false,
            approvalStatus: 'pending',
            active: false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        const docRef = await db.collection('news_articles').add(newArticle);
        await docRef.update({ id: docRef.id });
        purgeNewsCaches();

        return NextResponse.json({ id: docRef.id, ...newArticle });
    } catch (error) {
        console.error('Reporter news POST error:', error.message);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
