import { getCache, setCache, purgeCache } from './cache.js';
import { withDeadline } from './deadline.js';

export const AUTHOR_DIRECTORY_CACHE_KEY = 'author_avatar_directory';
const AUTHOR_DIRECTORY_TTL_MS = 60 * 1000;

const DESK_AUTHOR_NAMES = new Set([
    '',
    'admin',
    'starnews admin',
    'star news admin',
    'pune majha news',
    'news desk',
    'star news india',
    'starnews india',
]);

const ADMIN_ROLES = new Set(['super_admin', 'admin', 'superadmin']);

export function normalizeAuthorName(name) {
    return String(name || '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ');
}

export function isDeskOrAdminAuthorName(name) {
    return DESK_AUTHOR_NAMES.has(normalizeAuthorName(name));
}

export function isAdminUserRole(role) {
    return ADMIN_ROLES.has(String(role || '').toLowerCase().trim());
}

/**
 * Finds the best matching user record for an explicit article byline name.
 * Returns null for generic desk/admin labels (e.g. "Admin", "StarNews Admin").
 */
export function findUserByAuthorName(authorName, directory = []) {
    const norm = normalizeAuthorName(authorName);
    if (!norm || isDeskOrAdminAuthorName(norm) || !Array.isArray(directory) || directory.length === 0) {
        return null;
    }

    const exactMatches = directory.filter((u) => normalizeAuthorName(u?.name) === norm);
    if (exactMatches.length > 0) {
        exactMatches.sort((a, b) => {
            const aScore = (isAdminUserRole(a?.role) ? 0 : 2) + (a?.profileImage ? 1 : 0);
            const bScore = (isAdminUserRole(b?.role) ? 0 : 2) + (b?.profileImage ? 1 : 0);
            return bScore - aScore;
        });
        return exactMatches[0];
    }

    if (norm.length >= 5) {
        const prefixMatches = directory.filter((u) => {
            if (isAdminUserRole(u?.role)) return false;
            const uNorm = normalizeAuthorName(u?.name);
            if (!uNorm) return false;
            return uNorm.startsWith(`${norm} `) || norm.startsWith(`${uNorm} `);
        });
        if (prefixMatches.length === 1) {
            return prefixMatches[0];
        }
    }

    return null;
}

/**
 * Resolves the authoritative profile image URL for an article using the user directory.
 * Prevents an Admin's avatar/logo from appearing on articles attributed to a specific reporter byline
 * (e.g. when Admin uploads/edits an article and sets authorName to a reporter's name).
 */
export function pickAuthorImageFromDirectory(article, directory = []) {
    if (!article || typeof article !== 'object') return '';

    const rawName = String(article.authorName || article.author?.name || '').trim();
    const hasDirectory = Array.isArray(directory) && directory.length > 0;
    if (!hasDirectory) {
        return article.authorImage || article.author?.profileImage || '';
    }

    const authorById = article.authorId
        ? directory.find((u) => u && u.id === article.authorId) || null
        : null;

    if (!isDeskOrAdminAuthorName(rawName)) {
        const matchedByName = findUserByAuthorName(rawName, directory);
        if (matchedByName) {
            return matchedByName.profileImage || '';
        }

        if (authorById) {
            if (!isAdminUserRole(authorById.role)) {
                return authorById.profileImage || '';
            }
            if (normalizeAuthorName(authorById.name) === normalizeAuthorName(rawName)) {
                return authorById.profileImage || '';
            }
            // Admin uploaded an article with a non-admin external authorName: never show Admin's avatar
            return '';
        }

        // Guard against stale Admin profileImage stored before attribution fix
        const storedImage = article.authorImage || article.author?.profileImage || '';
        if (storedImage) {
            const matchesAdminLogo = directory.some(
                (u) => isAdminUserRole(u?.role) && u?.profileImage && u.profileImage === storedImage
            );
            if (matchesAdminLogo) {
                return '';
            }
        }
        return storedImage;
    }

    // Generic Admin / News Desk byline
    if (authorById?.profileImage) {
        return authorById.profileImage;
    }

    if (article.authorEmail) {
        const normEmail = String(article.authorEmail).toLowerCase().trim();
        const byEmail = directory.find(
            (u) => u && String(u.email || '').toLowerCase().trim() === normEmail
        );
        if (byEmail?.profileImage) {
            return byEmail.profileImage;
        }
    }

    const fallbackAdminWithImage = directory.find((u) => isAdminUserRole(u?.role) && u?.profileImage);
    if (fallbackAdminWithImage?.profileImage) {
        return fallbackAdminWithImage.profileImage;
    }

    return article.authorImage || article.author?.profileImage || '';
}

/**
 * Loads and briefly caches a lightweight user avatar directory ({ id, name, email, role, profileImage }).
 */
export async function getAuthorAvatarDirectory(db) {
    if (!db) return [];

    const cached = getCache(AUTHOR_DIRECTORY_CACHE_KEY);
    if (cached) return cached;

    try {
        const snapshot = await withDeadline(
            db.collection('users')
                .where('role', 'in', ['reporter', 'super_admin', 'admin', 'superadmin'])
                .get()
                .catch(() => db.collection('users').get()),
            1500
        );

        const directory = (snapshot?.docs || []).map((doc) => {
            const d = doc.data() || {};
            return {
                id: doc.id,
                name: d.name || '',
                email: d.email || '',
                role: d.role || 'registered',
                profileImage: d.profileImage || '',
            };
        });

        setCache(AUTHOR_DIRECTORY_CACHE_KEY, directory, AUTHOR_DIRECTORY_TTL_MS);
        return directory;
    } catch {
        return [];
    }
}

export function invalidateAuthorAvatarDirectory() {
    purgeCache(AUTHOR_DIRECTORY_CACHE_KEY);
}

/**
 * Resolves the authoritative authorImage for a single article against live user profiles.
 */
export async function resolveAuthorImageForArticle(db, article) {
    const directory = await getAuthorAvatarDirectory(db);
    return pickAuthorImageFromDirectory(article, directory);
}

/**
 * Enriches an array of articles with accurate authorImage values using a single cached directory lookup.
 */
export async function attachAuthorImagesToArticles(db, articles) {
    if (!Array.isArray(articles) || articles.length === 0) return articles;
    const directory = await getAuthorAvatarDirectory(db);
    if (!directory || directory.length === 0) return articles;

    return articles.map((article) => ({
        ...article,
        authorImage: pickAuthorImageFromDirectory(article, directory),
    }));
}
