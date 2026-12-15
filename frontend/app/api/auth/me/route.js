import { NextResponse } from 'next/server'
import { getCurrentUser, invalidateUserDocCache } from '@/lib/auth'
import { getDb } from '@/lib/firebaseAdmin'
import { purgeCache } from '@/lib/cache'
import { isAllowedProfileImageUrl } from '@/lib/imageCompress'
import {
    isAdminUserRole,
    isDeskOrAdminAuthorName,
    normalizeAuthorName,
    invalidateAuthorAvatarDirectory,
} from '@/lib/authorProfile'

export const dynamic = 'force-dynamic'

const ADMIN_EMAILS = [
    'riyaz@starnews.com',
    'admin@starnews.local',
    'talukdaraman24@gmail.com',
    'arthomepune@gmail.com'
]

async function resolveUserDoc(db, user) {
    let userDoc = await db.collection('users').doc(user.userId).get()

    if (!userDoc.exists && user.email) {
        const emailSnap = await db.collection('users')
            .where('email', '==', user.email.toLowerCase().trim())
            .get()

        if (!emailSnap.empty) {
            userDoc = emailSnap.docs[0]
            await db.collection('users').doc(user.userId).set({
                ...userDoc.data(),
                id: user.userId,
                updatedAt: new Date().toISOString()
            }, { merge: true })
        }
    }

    return userDoc
}

function formatUserProfile(userDoc, user) {
    const d = userDoc?.exists ? userDoc.data() : {
        id: user.userId,
        email: user.email || '',
        name: user.name || '',
        role: user.role || 'registered',
        status: 'active'
    }

    const rawRole = String(d.role || '').toLowerCase().trim()
    const emailLower = String(d.email || user.email || '').toLowerCase().trim()
    let normalizedRole = d.role || 'registered'
    if (
        rawRole === 'super_admin' ||
        rawRole === 'admin' ||
        rawRole === 'superadmin' ||
        ADMIN_EMAILS.includes(emailLower)
    ) {
        normalizedRole = 'super_admin'
    }

    return {
        id: d.id || user.userId,
        email: d.email || user.email || '',
        name: d.name || '',
        role: normalizedRole,
        status: d.status || 'active',
        phone: d.phone || '',
        address: d.address || '',
        profileImage: d.profileImage || '',
        requirePasswordChange: d.requirePasswordChange || false,
        createdAt: d.createdAt || '',
        updatedAt: d.updatedAt || ''
    }
}

export async function GET(request) {
    const db = getDb()
    try {
        const user = await getCurrentUser(request)
        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }
        if (!db) {
            return NextResponse.json({ error: 'Database unavailable' }, { status: 503 })
        }

        const userDoc = await resolveUserDoc(db, user)
        return NextResponse.json(formatUserProfile(userDoc, user), {
            headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' }
        })
    } catch (error) {
        console.error('Auth/Me Error:', error)
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
    }
}

async function handleProfileUpdate(request) {
    const db = getDb()
    try {
        const user = await getCurrentUser(request)
        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
        }
        if (!db) {
            return NextResponse.json({ error: 'Database unavailable' }, { status: 503 })
        }

        const body = await request.json()
        if (body.profileImage === undefined || !isAllowedProfileImageUrl(body.profileImage)) {
            return NextResponse.json({ error: 'Invalid profile image URL' }, { status: 400 })
        }

        const cleanImage = body.profileImage.trim()
        const resolvedDoc = await resolveUserDoc(db, user)
        const nowIso = new Date().toISOString()

        const userRef = db.collection('users').doc(user.userId)
        await userRef.set({
            id: user.userId,
            email: (user.email || '').toLowerCase().trim(),
            profileImage: cleanImage,
            updatedAt: nowIso
        }, { merge: true })

        if (resolvedDoc?.exists && resolvedDoc.id && resolvedDoc.id !== user.userId) {
            await db.collection('users').doc(resolvedDoc.id).set({
                profileImage: cleanImage,
                updatedAt: nowIso
            }, { merge: true })
        }

        // Propagate updated profile picture to the author's own articles
        // (Admins never overwrite articles where authorName points to a specific reporter)
        try {
            const resolvedData = resolvedDoc?.exists ? (resolvedDoc.data() || {}) : {}
            const callerRole = resolvedData.role || user.role
            const callerIsAdmin = isAdminUserRole(callerRole)
            const callerName = String(resolvedData.name || user.name || '').trim()
            const normCallerName = normalizeAuthorName(callerName)

            const authorIds = Array.from(new Set([user.userId, resolvedDoc?.id].filter(Boolean)))
            const articleQueries = authorIds.map((aid) =>
                db.collection('news_articles').where('authorId', '==', aid).get()
            )
            if (!callerIsAdmin && callerName) {
                articleQueries.push(
                    db.collection('news_articles').where('authorName', '==', callerName).get()
                )
            }

            const articleSnapshots = await Promise.all(articleQueries)
            const articleRefs = []
            const seenIds = new Set()
            for (const snap of articleSnapshots) {
                for (const doc of snap.docs) {
                    if (seenIds.has(doc.id)) continue
                    const art = doc.data() || {}
                    const artName = art.authorName
                    const normArtName = normalizeAuthorName(artName)

                    if (callerIsAdmin) {
                        // Admin updates only articles attributed to Admin/News Desk or Admin's own name
                        if (!isDeskOrAdminAuthorName(artName) && normArtName !== normCallerName) {
                            continue
                        }
                    } else if (art.authorId && !authorIds.includes(art.authorId)) {
                        // When matched by authorName on an Admin-uploaded article, only sync if names match
                        if (normArtName !== normCallerName) continue
                    }

                    seenIds.add(doc.id)
                    articleRefs.push(doc.ref)
                }
            }
            for (let i = 0; i < articleRefs.length; i += 450) {
                const batch = db.batch()
                for (const ref of articleRefs.slice(i, i + 450)) {
                    batch.update(ref, { authorImage: cleanImage })
                }
                await batch.commit()
            }
        } catch (syncError) {
            console.warn('Non-fatal authorImage backfill warning:', syncError.message)
        }

        invalidateUserDocCache(user.userId)
        invalidateAuthorAvatarDirectory()
        purgeCache('admin_reporters_with_stats')
        purgeCache('news_')
        purgeCache('admin_news_list_')
        purgeCache('admin_pending')

        const updatedDoc = await userRef.get()
        return NextResponse.json(formatUserProfile(updatedDoc, user), {
            headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' }
        })
    } catch (error) {
        console.error('Auth/Me Update Error:', error)
        return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 })
    }
}

export async function PUT(request) {
    return handleProfileUpdate(request)
}

export async function PATCH(request) {
    return handleProfileUpdate(request)
}
