import { NextResponse } from 'next/server';
import { identityToolkitUrl } from '@/lib/identityToolkit';
import { getCurrentUser, invalidateUserDocCache } from '@/lib/auth';
import { getAuth, getDb } from '@/lib/firebaseAdmin';
import { saveReporterCredential, sanitizeUserForClient } from '@/lib/reporterCredentials';

export const dynamic = 'force-dynamic';

/**
 * SECURITY: Verify old password by attempting sign-in via Firebase Auth REST API.
 * This ensures a session hijacker cannot change the password without the current one.
 */
async function verifyOldPassword(email, password) {
    const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
    if (!apiKey) {
        throw new Error('Firebase API key not configured');
    }

    const response = await fetch(
        identityToolkitUrl(`accounts:signInWithPassword?key=${apiKey}`),
        {
            ...(typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? { signal: AbortSignal.timeout(10000) } : {}),
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email,
                password,
                returnSecureToken: false,
            }),
        }
    );

    if (!response.ok) {
        return false;
    }

    return true;
}

// POST: Change password for authenticated user
export async function POST(request) {
    const adminAuth = getAuth();
    const db = getDb();

    if (!adminAuth || !db) {
        return NextResponse.json({ error: 'Firebase services not available' }, { status: 503 });
    }

    try {
        const user = await getCurrentUser(request);

        if (!user) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const body = await request.json();
        const { oldPassword, currentPassword, newPassword, confirmPassword } = body;

        // Accept both oldPassword and currentPassword for compatibility
        const existingPassword = oldPassword || currentPassword;

        if (!existingPassword || !newPassword) {
            return NextResponse.json({ error: 'Current password and new password are required' }, { status: 400 });
        }

        if (confirmPassword && newPassword !== confirmPassword) {
            return NextResponse.json({ error: 'Passwords do not match' }, { status: 400 });
        }

        if (newPassword.length < 8) {
            return NextResponse.json({ error: 'New password must be at least 8 characters' }, { status: 400 });
        }

        if (existingPassword === newPassword) {
            return NextResponse.json({ error: 'New password must be different from current password' }, { status: 400 });
        }

        // SECURITY: Verify the old password before allowing the change
        const isOldPasswordValid = await verifyOldPassword(user.email, existingPassword);
        if (!isOldPasswordValid) {
            return NextResponse.json({ error: 'Current password is incorrect' }, { status: 400 });
        }

        // Update password in Firebase Auth using Admin SDK
        await adminAuth.updateUser(user.userId, {
            password: newPassword
        });

        // Check primary user doc and any email-matched fallback doc
        const userRef = db.collection('users').doc(user.userId);
        let userDoc = await userRef.get();
        let emailMatchedDocId = null;

        if (!userDoc.exists && user.email) {
            const emailSnap = await db.collection('users')
                .where('email', '==', user.email.toLowerCase().trim())
                .get();
            if (!emailSnap.empty) {
                userDoc = emailSnap.docs[0];
                emailMatchedDocId = userDoc.id;
            }
        }

        const existingData = userDoc.exists ? (userDoc.data() || {}) : {};
        const effectiveRole = String(existingData.role || user.role || '').toLowerCase().trim();

        // If user had requirePasswordChange flag, clear it
        if (existingData.requirePasswordChange) {
            await userRef.set({
                requirePasswordChange: false,
                updatedAt: new Date().toISOString()
            }, { merge: true });
        }

        // Sync reporter's updated password to admin credential vault (never stored for admins)
        if (effectiveRole === 'reporter') {
            try {
                await saveReporterCredential(db, {
                    userId: user.userId,
                    alsoDocIds: emailMatchedDocId && emailMatchedDocId !== user.userId ? [emailMatchedDocId] : [],
                    email: existingData.email || user.email || '',
                    password: newPassword,
                    updatedBy: 'reporter'
                });
            } catch (syncErr) {
                console.warn('Non-fatal reporter password sync warning:', syncErr.message);
            }
        }

        invalidateUserDocCache(user.userId);

        // Get fresh user data
        const updatedUserDoc = await userRef.get();
        const userData = updatedUserDoc.exists ? updatedUserDoc.data() : existingData;

        // fix(P1-AUTH-02): Do NOT return a custom token.
        // Custom tokens cannot be verified by verifyIdToken() on the backend.
        // The user's existing Firebase session ID token remains valid after
        // password change. The frontend should re-fetch user profile using
        // the existing token stored in localStorage.
        return NextResponse.json({
            message: 'Password changed successfully',
            user: sanitizeUserForClient({
                ...userData,
                requirePasswordChange: false
            })
        });

    } catch (error) {
        console.error('Password Change Error:', error.code || error.message);

        if (error.code === 'auth/weak-password') {
            return NextResponse.json({ error: 'Password is too weak. Please choose a stronger password.' }, { status: 400 });
        }

        // SECURITY: Don't leak internal error details to the client
        return NextResponse.json({ error: 'Failed to change password. Please try again.' }, { status: 500 });
    }
}
