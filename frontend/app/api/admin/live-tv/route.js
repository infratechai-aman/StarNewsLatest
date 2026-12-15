import { getDb } from '@/lib/firebaseAdmin';
import { requireSuperAdmin } from '@/lib/auth';
import { NextResponse } from 'next/server';
import { purgeCache } from '@/lib/cache';
import { validateAdminLiveTvPayload } from '@/lib/liveTv';
import { withDeadline } from '@/lib/deadline';

export const dynamic = 'force-dynamic';


// GET: Fetch full live TV config (admin - includes inactive streams)
export async function GET(request) {
    const db = getDb();
    try {
        const authResult = await requireSuperAdmin(request);
        if (authResult.error) {
            return NextResponse.json({ error: authResult.error }, { status: authResult.status });
        }
        const doc = await withDeadline(db.collection('settings').doc('live_tv_config').get(), 6000);

        if (!doc.exists) {
            return NextResponse.json({
                enabled: false,
                streams: [],
                primaryStreamId: null
            }, {
                headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate' }
            });
        }

        return NextResponse.json(doc.data(), {
            headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate' }
        });
    } catch (error) {
        console.error('Error fetching live TV config:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

// PUT: Update live TV config
export async function PUT(request) {
    const db = getDb();
    try {
        const authResult = await requireSuperAdmin(request);
        if (authResult.error) {
            return NextResponse.json({ error: authResult.error }, { status: authResult.status });
        }
        const body = await request.json().catch(() => null);
        const { error: validationError, config } = validateAdminLiveTvPayload(body);
        if (validationError) {
            return NextResponse.json({ error: validationError }, { status: 400 });
        }

        await withDeadline(db.collection('settings').doc('live_tv_config').set(config, { merge: false }), 6000);

        // Invalidate public live TV cache
        purgeCache('live_tv');
        purgeCache('api_live_tv_config_v2');

        return NextResponse.json({ success: true, config });
    } catch (error) {
        console.error('Error updating live TV config:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}
