import { withDeadline } from '@/lib/deadline'
import { NextResponse } from 'next/server'
import { getDb } from '@/lib/firebaseAdmin'
import { getCurrentUser, hasRole, ROLES } from '@/lib/auth'
import { localizeArticleFields, getMaxLocalizedLength } from '@/lib/translation'
import { resolveFacebookShareUrl } from '@/lib/facebook'
import { getCache, setCache, purgeCache } from '@/lib/cache'
import { resolveAuthorImageForArticle, attachAuthorImagesToArticles } from '@/lib/authorProfile'

export async function GET(request) {
    const db = getDb();
    if (!db) {
        console.error('Database not initialized');
        return NextResponse.json({ articles: [], total: 0 });
    }
    try {
        const { searchParams } = new URL(request.url)
        const categoryParam = searchParams.get('category')
        const cityParam = searchParams.get('city')
        const featured = searchParams.get('featured')
        const limitParam = searchParams.get('limit')
        const pageParam = searchParams.get('page')
        const queryParam = searchParams.get('q') || searchParams.get('search')

        // Generate a cache key directly from all search params
        const cacheKey = `news_${categoryParam || 'all'}_${cityParam || 'all'}_${featured || 'false'}_${limitParam || '50'}_${pageParam || '1'}_${queryParam || ''}`

        const cached = getCache(cacheKey);
        if (cached) {
            // Return cached data (saves Firebase reads!)
            const response = NextResponse.json(cached);
            response.headers.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=60');
            return response;
        }

        // NaN-safe + clamped: a bad or huge ?limit must not 500 or trigger a full-collection read
        const defaultLimit = queryParam ? 100 : 50
        const limit = Math.min(200, Math.max(1, parseInt(limitParam, 10) || defaultLimit))
        const page = Math.max(1, parseInt(pageParam, 10) || 1)

        let query = db.collection('news_articles')
            .where('approvalStatus', '==', 'approved')
            .where('active', '==', true)

        if (cityParam) {
            query = query.where('city', '==', cityParam);
        }

        let targetCategoryId = null;

        if (categoryParam) {
            // Check if it's a UUID
            const isUUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/.test(categoryParam);

            if (isUUID) {
                targetCategoryId = categoryParam;
            } else {
                // Resolve Slug/Name to ID
                // Try Slug first
                let catSnap = await db.collection('news_categories')
                    .where('slug', '==', categoryParam).limit(1).get();

                if (catSnap.empty) {
                    // Try Name
                    catSnap = await db.collection('news_categories')
                        .where('name', '==', categoryParam).limit(1).get();
                }

                if (!catSnap.empty) {
                    targetCategoryId = catSnap.docs[0].id;
                } else {
                    // Category not found
                    return NextResponse.json({
                        articles: [],
                        total: 0,
                        page,
                        limit
                    });
                }
            }

            if (targetCategoryId) {
                query = query.where('categoryId', '==', targetCategoryId);
            }
        }

        if (featured === 'true') {
            query = query.where('featured', '==', true)
        }

        // fix(DEFECT-02): REMOVED expensive count query that fetched ALL document IDs.
        // Old code: `const countSnap = await query.select().get(); total = countSnap.size;`
        // This was fetching 10,000+ document IDs just to get a total count.
        // Now we use snapshot.size to determine hasMore instead.

        // Apply Sorting & Pagination
        // TRY-CATCH for Fallback if Index is missing
        let snapshot;
        try {
            // Primary Strategy: Database Sort (Requires Index)
            let sortedQuery = query.orderBy('publishedAt', 'desc')
                .limit(limit + 1)  // Fetch 1 extra to check hasMore
                .offset((page - 1) * limit);

            snapshot = await withDeadline(sortedQuery.get());

        } catch (err) {
            // Fallback Strategy: In-Memory Sort (No Index Required)
            // ONLY if the error relates to a missing index
            if (err.message.includes('index') || err.message.includes('FAILED_PRECONDITION')) {
                console.warn('⚠️ FIRESTORE INDEX MISSING: Falling back to in-memory sorting. Please create the index for better performance.');

                snapshot = await withDeadline(query.limit(limit + 1).get());

                let tempDocs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
                tempDocs.sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt));

                const fallbackHasMore = tempDocs.length > limit;
                const fallbackSlice = fallbackHasMore ? tempDocs.slice(0, limit) : tempDocs;
                const fallbackArticles = await attachAuthorImagesToArticles(db, fallbackSlice);

                const responseData = {
                    articles: fallbackArticles,
                    total: fallbackArticles.length,
                    page,
                    limit,
                    hasMore: fallbackHasMore
                };
                setCache(cacheKey, responseData, 5 * 60 * 1000);
                return NextResponse.json(responseData);

            } else {
                throw err;
            }
        }

        let allDocs = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        }))

        // Keyword search filter across title, description, content, tags and category
        if (queryParam && queryParam.trim()) {
            const q = queryParam.trim().toLowerCase();
            const getText = (val) => {
                if (!val) return '';
                if (typeof val === 'string') return val.toLowerCase();
                if (typeof val === 'object') return Object.values(val).join(' ').toLowerCase();
                return String(val).toLowerCase();
            };
            allDocs = allDocs.filter(doc => {
                const title = getText(doc.title);
                const desc = getText(doc.shortDescription || doc.metaDescription);
                const content = getText(doc.content);
                const tags = Array.isArray(doc.tags) ? doc.tags.join(' ').toLowerCase() : getText(doc.tags);
                const category = getText(doc.category);
                return title.includes(q) || desc.includes(q) || tags.includes(q) || category.includes(q) || content.includes(q);
            });
        }

        // fix(DEFECT-02): Check if there are more results by seeing if we got limit+1 docs
        const hasMore = allDocs.length > limit
        const slicedArticles = hasMore ? allDocs.slice(0, limit) : allDocs
        const articles = await attachAuthorImagesToArticles(db, slicedArticles)

        const responseData = {
            articles,
            total: hasMore ? (page * limit) + 1 : ((page - 1) * limit) + articles.length, // Estimated total
            page,
            limit,
            hasMore
        };

        setCache(cacheKey, responseData, 5 * 60 * 1000);

        const response = NextResponse.json(responseData)

        // Add Cache-Control headers for Edge Caching
        // s-maxage=60: Cache on Vercel Edge Network for 60 seconds
        // stale-while-revalidate=30: Serve stale content for up to 30s while revalidating
        response.headers.set('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=60')

        return response

    } catch (error) {
        console.error('News GET Error:', error)
        return NextResponse.json({ error: 'Failed to fetch news' }, { status: 500 })
    }
}

export async function POST(request) {
    const db = getDb();
    if (!db) {
        console.error('Database not initialized');
        return NextResponse.json({ error: 'Database connection failed' }, { status: 503 });
    }
    try {
        const user = await getCurrentUser(request)
        if (!hasRole(user, [ROLES.REPORTER, ROLES.SUPER_ADMIN])) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
        }

        const body = await request.json()
        const { title, content, sourceLanguage, categoryId, city, mainImage, galleryImages, videoUrl, youtubeUrl, facebookUrl, tags, metaDescription, status, genre } = body

        if (!title || !content || !categoryId) {
            return NextResponse.json({ error: 'Title, content and category required' }, { status: 400 })
        }

        // Content size limits (per language variant)
        if (getMaxLocalizedLength(title) > 500) {
            return NextResponse.json({ error: 'Title must be under 500 characters' }, { status: 400 })
        }
        if (getMaxLocalizedLength(content) > 500000) {
            return NextResponse.json({ error: 'Content too large (max 500KB)' }, { status: 400 })
        }

        const approvalStatus = status === 'submit' ? 'pending' : 'draft'

        const [localized, resolvedFacebookUrl] = await Promise.all([
            localizeArticleFields({
                title,
                content,
                metaDescription: metaDescription || '',
                sourceLanguage: sourceLanguage || 'auto',
            }),
            facebookUrl ? resolveFacebookShareUrl(facebookUrl).then(u => u || '') : Promise.resolve(''),
        ])

        // Fetch Category Name for denormalization
        const catDoc = await db.collection('news_categories').doc(categoryId).get()
        const categoryName = catDoc.exists ? catDoc.data().name : ''

        const authorDisplayName = body.authorName || user.name || user.email; // Denormalized
        const resolvedAuthorImage = await resolveAuthorImageForArticle(db, {
            authorId: user.userId,
            authorEmail: user.email || '',
            authorName: authorDisplayName,
            authorImage: user.profileImage || '',
        });

        const newArticle = {
            title: localized.title,
            content: localized.content,
            sourceLanguage: localized.sourceLanguage,
            categoryId,
            category: categoryName, // Denormalized
            city: city || '',
            genre: genre || 'breaking',
            mainImage,
            galleryImages: galleryImages || [],
            videoUrl,
            youtubeUrl,
            facebookUrl: resolvedFacebookUrl,
            tags: tags || [],
            metaDescription: localized.metaDescription,
            authorId: user.userId,
            authorName: authorDisplayName, // Denormalized
            authorImage: resolvedAuthorImage,
            approvalStatus,
            active: true,
            featured: false,
            views: 0,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            publishedAt: approvalStatus === 'approved' ? new Date().toISOString() : null
        }

        const docRef = await db.collection('news_articles').add(newArticle)

        // Invalidate cache
        purgeCache('news_');

        return NextResponse.json({
            id: docRef.id,
            ...newArticle
        })

    } catch (error) {
        console.error('News POST Error:', error)
        return NextResponse.json({ error: 'Failed to create article' }, { status: 500 })
    }
}
