import crypto from 'node:crypto';
import { purgeCache } from './cache.js';

const KEY_COLLECTION = 'internal_secrets';
const KEY_DOC_ID = 'reporter_credential_key';
const CIPHER_ALGO = 'aes-256-gcm';
const FORMAT_PREFIX = 'v1';

let cachedVaultKey = null;

/**
 * Encrypts a plaintext secret using a 32-byte key with AES-256-GCM.
 * Returns a versioned string: v1:<iv_b64>:<tag_b64>:<ciphertext_b64>
 */
export function encryptSecretWithKey(plaintext, keyBuffer) {
    if (typeof plaintext !== 'string' || !plaintext) {
        throw new Error('Plaintext secret must be a non-empty string');
    }
    if (!Buffer.isBuffer(keyBuffer) || keyBuffer.length !== 32) {
        throw new Error('Encryption key must be a 32-byte Buffer');
    }

    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv(CIPHER_ALGO, keyBuffer, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();

    return `${FORMAT_PREFIX}:${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

/**
 * Decrypts a v1 AES-256-GCM payload using the 32-byte key.
 * Returns plaintext UTF-8 string, or null if invalid or tampered.
 */
export function decryptSecretWithKey(payload, keyBuffer) {
    if (typeof payload !== 'string' || !payload.startsWith(`${FORMAT_PREFIX}:`)) {
        return null;
    }
    if (!Buffer.isBuffer(keyBuffer) || keyBuffer.length !== 32) {
        return null;
    }

    const parts = payload.split(':');
    if (parts.length !== 4) return null;

    try {
        const iv = Buffer.from(parts[1], 'base64');
        const authTag = Buffer.from(parts[2], 'base64');
        const ciphertext = Buffer.from(parts[3], 'base64');

        if (iv.length !== 12 || authTag.length !== 16) {
            return null;
        }

        const decipher = crypto.createDecipheriv(CIPHER_ALGO, keyBuffer, iv);
        decipher.setAuthTag(authTag);
        const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
        return decrypted.toString('utf8');
    } catch {
        return null;
    }
}

/**
 * Removes sensitive credential storage fields before returning a user object to non-admin clients.
 */
export function sanitizeUserForClient(userData) {
    if (!userData || typeof userData !== 'object') {
        return userData;
    }
    const {
        encryptedPassword: _enc,
        tempPassword: _tmp,
        currentPassword: _cur,
        ...safe
    } = userData;
    return safe;
}

/**
 * Resolves a persistent 32-byte vault key shared between local dev and cloud instances.
 * Prefers REPORTER_CREDENTIAL_SECRET env var when configured, otherwise auto-provisions
 * a key inside Firestore internal_secrets/reporter_credential_key.
 */
export async function getOrCreateVaultKey(db) {
    const envSecret = process.env.REPORTER_CREDENTIAL_SECRET;
    if (envSecret && envSecret.trim()) {
        return crypto.createHash('sha256').update(envSecret.trim()).digest();
    }

    if (cachedVaultKey && Buffer.isBuffer(cachedVaultKey) && cachedVaultKey.length === 32) {
        return cachedVaultKey;
    }

    if (!db) {
        throw new Error('Firestore instance required to load credential vault key');
    }

    const keyRef = db.collection(KEY_COLLECTION).doc(KEY_DOC_ID);
    const snap = await keyRef.get();
    if (snap.exists) {
        const hex = snap.data()?.keyHex;
        if (typeof hex === 'string' && /^[0-9a-f]{64}$/i.test(hex)) {
            cachedVaultKey = Buffer.from(hex, 'hex');
            return cachedVaultKey;
        }
    }

    const generatedHex = crypto.randomBytes(32).toString('hex');
    try {
        await keyRef.create({
            keyHex: generatedHex,
            createdAt: new Date().toISOString()
        });
        cachedVaultKey = Buffer.from(generatedHex, 'hex');
        return cachedVaultKey;
    } catch (err) {
        // Handle concurrent creation race cleanly by reading the winner's key
        const retrySnap = await keyRef.get();
        const hex = retrySnap.exists ? retrySnap.data()?.keyHex : null;
        if (typeof hex === 'string' && /^[0-9a-f]{64}$/i.test(hex)) {
            cachedVaultKey = Buffer.from(hex, 'hex');
            return cachedVaultKey;
        }
        throw err;
    }
}

/**
 * Stores the reporter's latest password encrypted at rest across the reporter's user doc
 * and any linked reporter_applications doc, then invalidates admin list caches.
 */
export async function saveReporterCredential(
    db,
    { userId, alsoDocIds = [], email = '', password, updatedBy = 'admin' }
) {
    if (!db || !password) return null;

    const key = await getOrCreateVaultKey(db);
    const encryptedPassword = encryptSecretWithKey(password, key);
    const nowIso = new Date().toISOString();
    const cleanActor = updatedBy === 'reporter' ? 'reporter' : 'admin';

    const credentialPayload = {
        encryptedPassword,
        tempPassword: null,
        passwordUpdatedAt: nowIso,
        passwordUpdatedBy: cleanActor,
        updatedAt: nowIso
    };

    const userIds = Array.from(new Set([userId, ...alsoDocIds].filter(Boolean)));
    for (const uid of userIds) {
        await db.collection('users').doc(uid).set(credentialPayload, { merge: true });
    }

    // Keep linked reporter application cards in sync (and remove stale plaintext tempPassword)
    const appRefsById = new Map();
    const cleanEmail = String(email || '').toLowerCase().trim();

    if (userId) {
        const byAccountSnap = await db.collection('reporter_applications')
            .where('accountId', '==', userId)
            .get()
            .catch(() => ({ empty: true, docs: [] }));
        for (const doc of byAccountSnap.docs) {
            appRefsById.set(doc.id, doc.ref);
        }
    }

    if (cleanEmail) {
        const byEmailSnap = await db.collection('reporter_applications')
            .where('email', '==', cleanEmail)
            .get()
            .catch(() => ({ empty: true, docs: [] }));
        for (const doc of byEmailSnap.docs) {
            appRefsById.set(doc.id, doc.ref);
        }
    }

    for (const ref of appRefsById.values()) {
        await ref.set(credentialPayload, { merge: true });
    }

    purgeCache('admin_reporters_with_stats');
    purgeCache('admin_pending');
    purgeCache('admin_stats');

    return {
        passwordUpdatedAt: nowIso,
        passwordUpdatedBy: cleanActor
    };
}

/**
 * Resolves a reporter's current password for Super Admin viewing, preferring encrypted live
 * credentials over legacy initial tempPassword values.
 */
export async function resolveReporterPassword(db, userDoc, appDoc = null) {
    const emptyResult = {
        currentPassword: null,
        passwordSource: null,
        passwordUpdatedAt: null,
        passwordUpdatedBy: null
    };

    const encrypted = userDoc?.encryptedPassword || appDoc?.encryptedPassword;
    if (encrypted && typeof encrypted === 'string') {
        try {
            const key = await getOrCreateVaultKey(db);
            const decrypted = decryptSecretWithKey(encrypted, key);
            if (decrypted) {
                const actor = (userDoc?.passwordUpdatedBy || appDoc?.passwordUpdatedBy) === 'reporter'
                    ? 'reporter'
                    : 'admin';
                return {
                    currentPassword: decrypted,
                    passwordSource: actor,
                    passwordUpdatedAt: userDoc?.passwordUpdatedAt || appDoc?.passwordUpdatedAt || userDoc?.updatedAt || null,
                    passwordUpdatedBy: actor
                };
            }
        } catch (err) {
            console.warn('[reporterCredentials] Failed to decrypt reporter credential:', err.message);
        }
    }

    const legacyTemp = userDoc?.tempPassword || appDoc?.tempPassword || null;
    if (legacyTemp && typeof legacyTemp === 'string') {
        return {
            currentPassword: legacyTemp,
            passwordSource: 'initial',
            passwordUpdatedAt: appDoc?.updatedAt || userDoc?.updatedAt || null,
            passwordUpdatedBy: 'admin'
        };
    }

    return emptyResult;
}
