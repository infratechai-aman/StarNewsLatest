import { withDeadline } from '@/lib/deadline'
import { NextResponse } from 'next/server'
import { getDb } from '@/lib/firebaseAdmin'
import { getCurrentUser, hasRole, ROLES, isSuperAdmin } from '@/lib/auth'
import { localizeArticleFields } from '@/lib/translation'
import { resolveFacebookShareUrl } from '@/lib/facebook'
import { resolveAuthorImageForArticle } from '@/lib/authorProfile'
import { purgeCache } from '@/lib/cache'

export async function GET(request, { params }) {
    const db = getDb();
    if (!db) {
        return NextResponse.json({ error: 'Database connection failed' }, { status: 503 });
    }
    try {
        const { id } = params
        const doc = await withDeadline(db.collection('news_articles').doc(id).get())

        if (!doc.exists) {
            return NextResponse.json({ error: 'Article not found' }, { status: 404 })
        }

        const data = doc.data()
        const user = await getCurrentUser(request)

        // Check visibility
        if ((data.approvalStatus !== 'approved' || !data.active) &&
            (!user || (user.userId !== data.authorId && !hasRole(user, [ROLES.SUPER_ADMIN])))) {
            return NextResponse.json({ error: 'Article not found' }, { status: 404 })
        }

        // Increment views (optional, might want to debounce this or use a separate counter to avoid write hotspots)
        // await db.collection('news_articles').doc(id).update({ views: admin.firestore.FieldValue.increment(1) })

        // Resolve authoritative authorImage (never attribute Admin avatar to reporter bylines)
        const resolvedAuthorImage = await resolveAuthorImageForArticle(db, data)

        const res = NextResponse.json({
            id: doc.id,
            ...data,
            authorImage: resolvedAuthorImage
        })
        // Public, published articles are identical for everyone: let the CDN serve them for
        // 60 s (+60 s stale) instead of running this function + Firestore on every view.
        // Drafts/pending (visible only to author/admin) are never cached.
        const isPublic = data.approvalStatus === 'approved' && !!data.active
        res.headers.set('Cache-Control', isPublic ? 'public, s-maxage=60, stale-while-revalidate=60' : 'private, no-store')
        return res

    } catch (error) {
        console.error('News [ID] GET Error:', error)
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
    }
}

export async function PUT(request, { params }) {
    const db = getDb();
    if (!db) {
        return NextResponse.json({ error: 'Database connection failed' }, { status: 503 });
    }
    try {
        const user = await getCurrentUser(request)
        if (!hasRole(user, [ROLES.REPORTER, ROLES.SUPER_ADMIN])) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
        }

        const { id } = params
        const body = await request.json()

        const docRef = db.collection('news_articles').doc(id)
        const doc = await docRef.get()

        if (!doc.exists) {
            return NextResponse.json({ error: 'Article not found' }, { status: 404 })
        }

        const currentData = doc.data()

        // Ensure ownership or admin
        if (currentData.authorId !== user.userId && !isSuperAdmin(user)) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
        }

        // Prepare update data
        const updateData = { ...body, updatedAt: new Date().toISOString() }

        if (body.facebookUrl !== undefined) {
            updateData.facebookUrl = body.facebookUrl
                ? ((await resolveFacebookShareUrl(body.facebookUrl)) || '')
                : ''
        }

        // Translate string fields consistently under authored/detected sourceLanguage
        if (body.title !== undefined || body.content !== undefined || body.metaDescription !== undefined) {
            const localized = await localizeArticleFields({
                title: body.title !== undefined ? body.title : currentData.title,
                content: body.content !== undefined ? body.content : currentData.content,
                metaDescription: body.metaDescription !== undefined ? body.metaDescription : (currentData.metaDescription || ''),
                existing: currentData,
                sourceLanguage: body.sourceLanguage || currentData.sourceLanguage || 'auto',
            })
            if (body.title !== undefined) updateData.title = localized.title
            if (body.content !== undefined) updateData.content = localized.content
            if (body.metaDescription !== undefined) updateData.metaDescription = localized.metaDescription
            updateData.sourceLanguage = localized.sourceLanguage
        }

        // Status handling: if reporter updates, reset to pending?
        if (!isSuperAdmin(user) && currentData.approvalStatus === 'approved') {
            updateData.approvalStatus = 'pending'
        }

        // If super admin is explicitly setting status
        if (isSuperAdmin(user) && body.approvalStatus) {
            updateData.approvalStatus = body.approvalStatus
            if (body.approvalStatus === 'approved' && !currentData.publishedAt) {
                updateData.publishedAt = new Date().toISOString()
            }
        }

        if (body.authorName !== undefined) {
            updateData.authorImage = await resolveAuthorImageForArticle(db, {
                authorId: currentData.authorId || user.userId,
                authorEmail: currentData.authorEmail || user.email,
                authorName: body.authorName,
                authorImage: currentData.authorImage || '',
            })
        }

        delete updateData.id // Don't update ID
        delete updateData.createdAt // Don't update createdAt

        await docRef.update(updateData)
        purgeCache('news_')
        purgeCache('admin_news_list_')

        return NextResponse.json({
            id,
            ...currentData,
            ...updateData
        })

    } catch (error) {
        console.error('News [ID] PUT Error:', error)
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
    }
}

export async function DELETE(request, { params }) {
    const db = getDb();
    if (!db) {
        return NextResponse.json({ error: 'Database connection failed' }, { status: 503 });
    }
    try {
        const user = await getCurrentUser(request)
        if (!hasRole(user, [ROLES.SUPER_ADMIN])) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 403 })
        }

        const { id } = params
        await db.collection('news_articles').doc(id).delete()

        return NextResponse.json({ success: true })

    } catch (error) {
        console.error('News [ID] DELETE Error:', error)
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
    }
}
