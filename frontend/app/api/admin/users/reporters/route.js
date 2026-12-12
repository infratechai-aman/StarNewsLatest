import { getDb } from '@/lib/firebaseAdmin';
import { requireSuperAdmin } from '@/lib/auth';
import { NextResponse } from 'next/server';
import { getCache, setCache } from '@/lib/cache';
import { resolveReporterPassword, sanitizeUserForClient } from '@/lib/reporterCredentials';

export const dynamic = 'force-dynamic';

// List Reporters (Admin only)
export async function GET(request) {
    const authResult = await requireSuperAdmin(request);
    if (authResult.error) {
        return NextResponse.json({ error: authResult.error }, { status: authResult.status });
    }

    const db = getDb();
    if (!db) return NextResponse.json({ reporters: [] });

    // opt(PERF): Cache reporter list + stats for 5 minutes
    const { searchParams } = new URL(request.url);
    const forceFresh = searchParams.get('fresh') === 'true';

    const CACHE_KEY = 'admin_reporters_with_stats';
    if (forceFresh) {
        setCache(CACHE_KEY, null, 0);
    } else {
        const cached = getCache(CACHE_KEY);
        if (cached) {
            return NextResponse.json(cached, {
                headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' }
            });
        }
    }

    try {
        // 1. Fetch all reporter user accounts
        const snapshot = await db.collection('users')
            .where('role', '==', 'reporter')
            .get();

        const reporters = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        }));

        // 2. Fetch reporter articles & reporter applications in parallel for stats and initial password fallback
        const [newsSnapshot, appsSnapshot] = await Promise.all([
            db.collection('news_articles')
                .where('approvalStatus', 'in', ['pending', 'approved', 'rejected'])
                .get()
                .catch(() => db.collection('news_articles').get()),
            db.collection('reporter_applications')
                .get()
                .catch(() => ({ docs: [] }))
        ]);

        // Build per-authorId stats map
        const statsMap = {};
        for (const doc of newsSnapshot.docs) {
            const data = doc.data();
            const authorId = data.authorId;
            if (!authorId) continue;
            if (!statsMap[authorId]) {
                statsMap[authorId] = { total: 0, published: 0, pending: 0, rejected: 0 };
            }
            statsMap[authorId].total++;
            const status = data.approvalStatus;
            if (status === 'approved') statsMap[authorId].published++;
            else if (status === 'rejected') statsMap[authorId].rejected++;
            else statsMap[authorId].pending++;
        }

        // Build lookup maps for reporter_applications (legacy initial tempPassword fallback)
        const appByAccountId = {};
        const appByEmail = {};
        for (const aDoc of appsSnapshot.docs) {
            const aData = aDoc.data() || {};
            if (aData.accountId) appByAccountId[aData.accountId] = aData;
            if (aData.email) appByEmail[String(aData.email).toLowerCase().trim()] = aData;
        }

        // 3. Merge stats and decrypted live credentials for Super Admin view
        const reportersWithStats = await Promise.all(
            reporters.map(async (r) => {
                const emailKey = String(r.email || '').toLowerCase().trim();
                const matchedApp = appByAccountId[r.id] || (emailKey ? appByEmail[emailKey] : null) || null;
                const pwdMeta = await resolveReporterPassword(db, r, matchedApp);

                return {
                    ...sanitizeUserForClient(r),
                    currentPassword: pwdMeta.currentPassword,
                    passwordSource: pwdMeta.passwordSource,
                    passwordUpdatedAt: pwdMeta.passwordUpdatedAt,
                    passwordUpdatedBy: pwdMeta.passwordUpdatedBy,
                    stats: statsMap[r.id] || { total: 0, published: 0, pending: 0, rejected: 0 }
                };
            })
        );

        const result = { reporters: reportersWithStats };
        setCache(CACHE_KEY, result, 5 * 60 * 1000); // 5-min TTL
        return NextResponse.json(result, {
            headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' }
        });
    } catch (error) {
        console.error('Error fetching reporters:', error.message);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
