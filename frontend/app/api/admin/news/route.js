import { getDb } from '@/lib/firebaseAdmin';
import { requireSuperAdmin } from '@/lib/auth';
import { enforceFeaturedLimit } from '@/lib/featured';
import { NextResponse } from 'next/server';
import { localizeArticleFields, getMaxLocalizedLength } from '@/lib/translation';
import { resolveFacebookShareUrl } from '@/lib/facebook';
import { purgeCache, getCache, setCache } from '@/lib/cache';
import { resolveAuthorImageForArticle, attachAuthorImagesToArticles } from '@/lib/authorProfile';

export const dynamic = 'force-dynamic';


// GET: List all news (Admin)
export async function GET(request) {
    const db = getDb();
    try {
        const authResult = await requireSuperAdmin(request);
        if (authResult.error) {
            return NextResponse.json({ error: authResult.error }, { status: authResult.status });
        }
        // fix(P3-BE-03): Add limit to prevent unbounded query as DB grows.
        // Supports ?limit=N query param, capped at 500. Defaults to 200.
        const { searchParams } = new URL(request.url);
        const limit = Math.min(500, Math.max(1, (parseInt(searchParams.get('limit') || '200', 10) || 200)));
        const forceFresh = searchParams.get('fresh') === 'true';

        // opt(PERF-03): Cache admin news list for 2 minutes.
        // Admin frequently switches between tabs — without cache each visit re-reads
        // up to 200 full documents. Cache is purged on any write mutation via purgeCache('admin_news_').
        const cacheKey = `admin_news_list_${limit}`;
        if (forceFresh) {
            purgeCache('admin_news_list_');
        } else {
            const cached = getCache(cacheKey);
            if (cached) {
                return NextResponse.json(cached, {
                    headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' }
                });
            }
        }

        const snapshot = await db.collection('news_articles')
            .orderBy('createdAt', 'desc')
            .limit(limit)
            .get();

        const rawNews = snapshot.docs.map(doc => ({
            ...doc.data(),
            id: doc.id
        }));

        const news = await attachAuthorImagesToArticles(db, rawNews);

        setCache(cacheKey, news, 2 * 60 * 1000); // 2-minute TTL
        return NextResponse.json(news, {
            headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' }
        });
    } catch (error) {
        console.error('Error fetching admin news:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}


// POST: Create News (Admin - Auto Approved)
export async function POST(request) {
    const db = getDb();
    try {
        const authResult = await requireSuperAdmin(request);
        if (authResult.error) {
            return NextResponse.json({ error: authResult.error }, { status: authResult.status });
        }
        const body = await request.json();
        const { title, content, sourceLanguage, categoryId, category, city, mainImage, galleryImages, videoUrl, youtubeUrl, facebookUrl, tags, metaDescription, featured, showOnHome, authorName, thumbnailUrl, thumbnails } = body;

        if (!title || !content) {
            return NextResponse.json({ error: 'Title and content are required' }, { status: 400 });
        }

        // Content size limits (measured per language variant)
        if (getMaxLocalizedLength(title) > 500) {
            return NextResponse.json({ error: 'Title must be under 500 characters' }, { status: 400 })
        }
        if (getMaxLocalizedLength(content) > 500000) {
            return NextResponse.json({ error: 'Content too large (max 500KB)' }, { status: 400 })
        }

        const [localized, resolvedFacebookUrl] = await Promise.all([
            localizeArticleFields({
                title,
                content,
                metaDescription: metaDescription || '',
                sourceLanguage: sourceLanguage || 'auto',
            }),
            facebookUrl ? resolveFacebookShareUrl(facebookUrl).then(u => u || '') : Promise.resolve(''),
        ]);

        const effectiveAuthorName = authorName || 'Admin';
        const resolvedAuthorImage = await resolveAuthorImageForArticle(db, {
            authorId: authResult.user.userId,
            authorEmail: authResult.user.email || '',
            authorName: effectiveAuthorName,
        });

        const newArticle = {
            title: localized.title,
            content: localized.content,
            sourceLanguage: localized.sourceLanguage,
            categoryId: categoryId || category || 'City News',
            category: category || categoryId || 'City News',
            city: city || '',
            mainImage: mainImage || '',
            galleryImages: galleryImages || [],
            videoUrl: videoUrl || youtubeUrl || '',
            youtubeUrl: youtubeUrl || videoUrl || '',
            facebookUrl: resolvedFacebookUrl,
            tags: tags || [],
            metaDescription: localized.metaDescription,
            thumbnailUrl: thumbnailUrl || mainImage || '',
            thumbnails: thumbnails || (thumbnailUrl ? [thumbnailUrl] : []),
            featured: featured || false,
            ...(featured ? { featuredAt: new Date().toISOString() } : {}),
            showOnHome: showOnHome !== false,
            authorId: authResult.user.userId,
            authorName: effectiveAuthorName,
            authorImage: resolvedAuthorImage,
            approvalStatus: 'approved',
            active: true,
            views: 0,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            publishedAt: new Date().toISOString()
        };

        const docRef = await db.collection('news_articles').add(newArticle);
        if (newArticle.featured) await enforceFeaturedLimit(db);
        purgeCache('news_');
        purgeCache('admin_news_list_'); // Invalidate admin list cache

        return NextResponse.json({ id: docRef.id, ...newArticle });
    } catch (error) {
        // fix(P2-BE-01): Uncommented — errors were previously silently swallowed
        console.error('Error creating admin news:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
