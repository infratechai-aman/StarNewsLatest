import { getDb, getAuth } from '@/lib/firebaseAdmin';
import { requireSuperAdmin, invalidateUserDocCache } from '@/lib/auth';
import { NextResponse } from 'next/server';
import { saveReporterCredential } from '@/lib/reporterCredentials';

export const dynamic = 'force-dynamic';

// POST: Reset Reporter Password (Admin only)
export async function POST(request, { params }) {
    const authResult = await requireSuperAdmin(request);
    if (authResult.error) {
        return NextResponse.json({ error: authResult.error }, { status: authResult.status });
    }

    const db = getDb();
    const auth = getAuth();

    if (!db || !auth) {
        return NextResponse.json({ error: 'Firebase services not available' }, { status: 503 });
    }

    try {
        const id = params?.id;
        if (!id) {
            return NextResponse.json({ error: 'Reporter ID is required' }, { status: 400 });
        }

        const body = await request.json().catch(() => null);
        const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';

        if (!newPassword.trim() || newPassword.length < 6) {
            return NextResponse.json({ error: 'New password must be at least 6 characters' }, { status: 400 });
        }
        if (newPassword.length > 128) {
            return NextResponse.json({ error: 'New password must be 128 characters or fewer' }, { status: 400 });
        }

        const userDoc = await db.collection('users').doc(id).get();
        if (!userDoc.exists) {
            return NextResponse.json({ error: 'Reporter not found' }, { status: 404 });
        }

        const userData = userDoc.data() || {};
        const roleLower = String(userData.role || '').toLowerCase().trim();
        if (['super_admin', 'admin', 'superadmin'].includes(roleLower)) {
            return NextResponse.json({ error: 'Cannot reset an admin account from reporter controls' }, { status: 403 });
        }
        if (roleLower !== 'reporter') {
            return NextResponse.json({ error: 'User is not a reporter' }, { status: 400 });
        }

        // Update Firebase Auth password (try doc ID first, fallback to email lookup if doc ID differs)
        let resolvedAuthUid = id;
        try {
            await auth.updateUser(id, { password: newPassword });
        } catch (authErr) {
            if ((authErr.code === 'auth/user-not-found' || authErr.message?.includes('no user')) && userData.email) {
                const record = await auth.getUserByEmail(String(userData.email).toLowerCase().trim());
                resolvedAuthUid = record.uid;
                await auth.updateUser(record.uid, { password: newPassword });
            } else {
                throw authErr;
            }
        }

        const alsoDocIds = resolvedAuthUid !== id ? [resolvedAuthUid] : [];
        const savedMeta = await saveReporterCredential(db, {
            userId: id,
            alsoDocIds,
            email: userData.email || '',
            password: newPassword,
            updatedBy: 'admin'
        });

        invalidateUserDocCache(id);
        if (resolvedAuthUid !== id) {
            invalidateUserDocCache(resolvedAuthUid);
        }

        return NextResponse.json({
            success: true,
            message: 'Reporter password reset successfully',
            reporterId: id,
            currentPassword: newPassword,
            passwordSource: 'admin',
            passwordUpdatedAt: savedMeta?.passwordUpdatedAt || new Date().toISOString(),
            passwordUpdatedBy: 'admin'
        });
    } catch (error) {
        console.error('Error resetting reporter password:', error.code || error.message);
        if (error.code === 'auth/weak-password') {
            return NextResponse.json({ error: 'Password is too weak. Please choose a stronger password.' }, { status: 400 });
        }
        return NextResponse.json({ error: error.message || 'Failed to reset reporter password' }, { status: 500 });
    }
}
