/**
 * Multilingual translation utilities for Star News (EN, HI, MR).
 * Supports Hindi, Marathi, and English uploads using byte-safe chunking,
 * automatic source detection (sl=auto), and multi-endpoint fallbacks.
 */

const TARGET_LANGUAGES = ['en', 'hi', 'mr'];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const stripHtmlForTranslation = (input) =>
    String(input || '')
        .replace(/<\/p>/gi, '\n\n')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/li>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/gi, ' ')
        .trim();

/**
 * Checks whether a localized `{ en, hi, mr }` object already has distinct translations.
 */
export function isLocalizedComplete(value) {
    if (!value || typeof value !== 'object') return false;
    const en = typeof value.en === 'string' ? value.en.trim() : '';
    const hi = typeof value.hi === 'string' ? value.hi.trim() : '';
    const mr = typeof value.mr === 'string' ? value.mr.trim() : '';
    if (!en || !hi || !mr) return false;
    if (en === hi && hi === mr && en.length > 10) return false;
    return true;
}

/**
 * Splits text into chunks whose URL-encoded length stays within maxEncodedBytes.
 * Devanagari characters expand 9x when percent-encoded, so byte-safe chunking
 * prevents HTTP 400 / 414 errors on Hindi and Marathi articles.
 */
export function chunkText(text, maxEncodedBytes = 900) {
    if (!text) return [''];
    const str = String(text);
    if (encodeURIComponent(str).length <= maxEncodedBytes) return [str];

    const chunks = [];
    let remaining = str;

    while (remaining.length > 0) {
        if (encodeURIComponent(remaining).length <= maxEncodedBytes) {
            chunks.push(remaining);
            break;
        }

        // Binary-search largest prefix whose encoded size fits maxEncodedBytes
        let lo = 1;
        let hi = Math.min(remaining.length, maxEncodedBytes);
        while (lo < hi) {
            const mid = Math.ceil((lo + hi) / 2);
            if (encodeURIComponent(remaining.slice(0, mid)).length <= maxEncodedBytes) {
                lo = mid;
            } else {
                hi = mid - 1;
            }
        }
        const safeMaxIdx = Math.max(1, lo);
        const windowStr = remaining.slice(0, safeMaxIdx);

        // Prefer natural boundaries inside the safe prefix
        let breakPoint = windowStr.lastIndexOf('\n\n');
        if (breakPoint < safeMaxIdx * 0.4) breakPoint = windowStr.lastIndexOf('\n');
        // Sentence ends: cut AFTER the punctuation so "।"/"." stays with its sentence
        if (breakPoint < safeMaxIdx * 0.4) { const k = windowStr.lastIndexOf('। '); breakPoint = k >= 0 ? k + 1 : -1; }
        if (breakPoint < safeMaxIdx * 0.4) { const k = windowStr.lastIndexOf('. '); breakPoint = k >= 0 ? k + 1 : -1; }
        if (breakPoint < safeMaxIdx * 0.4) breakPoint = windowStr.lastIndexOf(' ');
        if (breakPoint <= 0) breakPoint = safeMaxIdx;

        const piece = remaining.slice(0, breakPoint).trim();
        if (piece) chunks.push(piece);
        remaining = remaining.slice(breakPoint).trim();
    }

    return chunks.length ? chunks : [''];
}

const fetchWithTimeout = (url) => {
    const signal =
        typeof AbortSignal !== 'undefined' && AbortSignal.timeout
            ? AbortSignal.timeout(7000)
            : undefined;
    return fetch(url, { ...(signal ? { signal } : {}) });
};

/**
 * Translates a single safe-sized chunk using Google Translate primary/backup
 * endpoints and MyMemory fallback. Returns `{ text, detectedLang }` or null.
 */
async function translateChunk(chunk, targetLang, sourceHint = 'auto') {
    const clean = chunk.trim();
    if (!clean) return { text: '', detectedLang: sourceHint };

    const encoded = encodeURIComponent(clean);
    const gtxUrls = [
        `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sourceHint}&tl=${targetLang}&dt=t&q=${encoded}`,
        `https://translate.googleapis.com/translate_a/single?client=webapp&sl=${sourceHint}&tl=${targetLang}&dt=t&q=${encoded}`,
    ];

    for (const url of gtxUrls) {
        try {
            const res = await fetchWithTimeout(url);
            if (!res.ok) continue;
            const data = await res.json();
            if (data && Array.isArray(data[0])) {
                const translated = data[0].map((part) => part?.[0] || '').join('');
                if (translated) {
                    const detected = typeof data[2] === 'string' ? data[2] : sourceHint;
                    return { text: translated, detectedLang: detected };
                }
            }
        } catch {
            // Try next endpoint
        }
    }

    // Secondary Google endpoint (dict-chrome-ex)
    try {
        const res = await fetchWithTimeout(
            `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${sourceHint}&tl=${targetLang}&q=${encoded}`
        );
        if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data) && data[0]) {
                const first = data[0];
                if (Array.isArray(first) && typeof first[0] === 'string') {
                    return { text: first[0], detectedLang: first[1] || sourceHint };
                }
                if (typeof first === 'string') {
                    return { text: first, detectedLang: sourceHint };
                }
            }
        }
    } catch {
        // Continue to MyMemory fallback
    }

    // Tertiary fallback: MyMemory (requires explicit source pair and <= 500 chars)
    if (clean.length <= 480) {
        const resolvedSource =
            sourceHint && sourceHint !== 'auto'
                ? sourceHint
                : /[\u0900-\u097F]/.test(clean)
                    ? 'hi'
                    : 'en';
        if (resolvedSource !== targetLang) {
            try {
                const res = await fetchWithTimeout(
                    `https://api.mymemory.translated.net/get?q=${encoded}&langpair=${resolvedSource}|${targetLang}`
                );
                if (res.ok) {
                    const data = await res.json();
                    const translated = data?.responseData?.translatedText;
                    if (
                        translated &&
                        !/MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(translated)
                    ) {
                        return { text: translated, detectedLang: resolvedSource };
                    }
                }
            } catch {
                // Fall through
            }
        }
    }

    return null;
}

/**
 * Translates full text into a single target language using byte-safe chunking.
 * Returns `{ translated, detectedLang, ok }`.
 */
const escapeHtmlText = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const decodeEntities = (t) => String(t)
    .replace(/&nbsp;/gi, ' ').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"').replace(/&#39;/gi, "'").replace(/&amp;/gi, '&');

async function translateChunkWithRetry(chunk, targetLang, hint) {
    const first = await translateChunk(chunk, targetLang, hint);
    if (first && first.text) return first;
    await sleep(400);
    return translateChunk(chunk, targetLang, hint);
}

// Translate plain text paragraph by paragraph so the structure (and spacing) is kept.
async function translatePlain(text, targetLang, state) {
    const parts = String(text).split(/(\n{2,})/);
    const out = [];
    for (const part of parts) {
        if (!part.trim() || /^\n+$/.test(part)) { out.push(part); continue; }
        const pieces = chunkText(part);
        const done = [];
        for (const piece of pieces) {
            const pieceHasDev = /[\u0900-\u097F]/.test(piece);
            let hint = state.detected !== 'auto' ? state.detected : state.sourceHint;
            if (pieceHasDev && hint === 'en') hint = 'auto';
            if (!pieceHasDev && (hint === 'hi' || hint === 'mr')) hint = 'auto';
            const r = await translateChunkWithRetry(piece, targetLang, hint);
            if (r && r.text) {
                state.anySuccess = true;
                if (
                    state.detected === 'auto' &&
                    TARGET_LANGUAGES.includes(r.detectedLang) &&
                    (!state.docHasDevanagari || r.detectedLang === 'hi' || r.detectedLang === 'mr')
                ) {
                    state.detected = r.detectedLang;
                }
                done.push(r.text.trim());
            } else {
                state.complete = false;
                done.push(piece);
            }
        }
        out.push(done.join(' '));
    }
    return out.join('');
}

const LEAF_BLOCK_RE = /(<(p|h[1-6]|li|blockquote|figcaption|td|th)\b[^>]*>)([\s\S]*?)(<\/\2\s*>)|(<div\b[^>]*>)((?:(?!<\/?div\b)[\s\S])*?)(<\/div\s*>)/gi;
const TOP_MEDIA_RE = /(<figure\b[^>]*class="[^"]*(?:yt-embed|fb-embed)[^"]*"[^>]*>[\s\S]*?<\/figure>|<iframe\b[^>]*>[\s\S]*?<\/iframe>|<video\b[^>]*>[\s\S]*?<\/video>)/gi;
const INLINE_MEDIA_RE = /(<figure\b[^>]*class="[^"]*(?:yt-embed|fb-embed)[^"]*"[^>]*>[\s\S]*?<\/figure>|<iframe\b[^>]*>[\s\S]*?<\/iframe>|<video\b[^>]*>[\s\S]*?<\/video>|<img\b[^>]*>)/gi;
const ANCHOR_RE = /(<a\b[^>]*>)([\s\S]*?)(<\/a\s*>)/gi;

async function translateTextSegment(seg, targetLang, state) {
    const plain = decodeEntities(seg.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).trim();
    if (!plain || !/\p{L}/u.test(plain)) return seg;
    const lead = seg.match(/^\s*/)?.[0] || '';
    const trail = seg.match(/\s*$/)?.[0] || '';
    const tr = await translatePlain(plain, targetLang, state);
    return lead + escapeHtmlText(tr).replace(/\n/g, '<br>') + trail;
}

async function translateInlineHtml(inner, targetLang, state) {
    const mediaParts = String(inner).split(INLINE_MEDIA_RE);
    let out = '';
    for (let i = 0; i < mediaParts.length; i++) {
        const part = mediaParts[i];
        if (!part) continue;
        if (i % 2 === 1) {
            out += part;
            continue;
        }
        const anchorMatches = [...part.matchAll(ANCHOR_RE)];
        if (!anchorMatches.length) {
            out += await translateTextSegment(part, targetLang, state);
            continue;
        }
        let last = 0;
        for (const am of anchorMatches) {
            out += await translateTextSegment(part.slice(last, am.index), targetLang, state);
            out += am[1] + (await translateTextSegment(am[2], targetLang, state)) + am[3];
            last = am.index + am[0].length;
        }
        out += await translateTextSegment(part.slice(last), targetLang, state);
    }
    return out;
}

async function translateUnmatchedHtml(chunk, targetLang, state) {
    if (!/<[^>]+>/.test(chunk)) {
        const plain = decodeEntities(chunk).trim();
        if (!plain || !/\p{L}/u.test(plain)) return chunk;
        const lead = chunk.match(/^\s*/)?.[0] || '';
        const trail = chunk.match(/\s*$/)?.[0] || '';
        const tr = await translatePlain(plain, targetLang, state);
        return lead + escapeHtmlText(tr) + trail;
    }
    const parts = String(chunk).split(/(<[^>]+>)/);
    let out = '';
    for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        if (!p) continue;
        if (i % 2 === 1) {
            out += p;
            continue;
        }
        const plain = decodeEntities(p).trim();
        if (!plain || !/\p{L}/u.test(plain)) {
            out += p;
        } else {
            const lead = p.match(/^\s*/)?.[0] || '';
            const trail = p.match(/\s*$/)?.[0] || '';
            const tr = await translatePlain(plain, targetLang, state);
            out += lead + escapeHtmlText(tr) + trail;
        }
    }
    return out;
}

/**
 * Translates text (plain or HTML) into one language.
 * HTML: each paragraph/heading/list item/div is translated in place, so the article keeps
 * its layout, images, links, and YouTube/Facebook blocks. Returns { translated, detectedLang, ok, complete }.
 */
export async function translateToTarget(text, targetLang, sourceHint = 'auto') {
    if (!text) return { translated: '', detectedLang: sourceHint, ok: true, complete: true };
    const input = String(text);
    const strippedForScript = stripHtmlForTranslation(input);
    const docHasDevanagari = /[\u0900-\u097F]/.test(strippedForScript || input);
    const state = { detected: sourceHint, sourceHint, docHasDevanagari, anySuccess: false, complete: true };

    if (/<[^>]+>/.test(input)) {
        const segments = input.split(TOP_MEDIA_RE);
        let result = '';
        for (let i = 0; i < segments.length; i++) {
            const seg = segments[i];
            if (!seg) continue;
            if (i % 2 === 1) {
                result += seg;
                continue;
            }
            const matches = [...seg.matchAll(LEAF_BLOCK_RE)];
            if (!matches.length) {
                result += await translateUnmatchedHtml(seg, targetLang, state);
                continue;
            }
            let last = 0;
            for (const m of matches) {
                result += await translateUnmatchedHtml(seg.slice(last, m.index), targetLang, state);
                const open = m[1] || m[5];
                const inner = m[1] ? m[3] : m[6];
                const close = m[4] || m[7];
                const plain = decodeEntities(inner.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).trim();
                const hasMedia = INLINE_MEDIA_RE.test(inner);
                INLINE_MEDIA_RE.lastIndex = 0;
                if ((!plain || !/\p{L}/u.test(plain)) && !hasMedia) {
                    result += m[0];
                } else {
                    result += open + (await translateInlineHtml(inner, targetLang, state)) + close;
                }
                last = m.index + m[0].length;
            }
            result += await translateUnmatchedHtml(seg.slice(last), targetLang, state);
        }
        return { translated: result, detectedLang: state.detected, ok: state.anySuccess, complete: state.complete };
    }

    const tr = await translatePlain(input, targetLang, state);
    return { translated: tr, detectedLang: state.detected, ok: state.anySuccess, complete: state.complete };
}

/**
 * Translates text into all supported languages ({ en, hi, mr }) plus detected/used sourceLanguage.
 * Respects explicit source language ('hi', 'mr', 'en') when compatible with text script,
 * and falls back to automatic detection ('auto') otherwise.
 */
export async function translateTextWithMeta(text, fromLang = 'auto') {
    if (!text) return { translations: { en: '', hi: '', mr: '' }, sourceLanguage: 'hi' };

    if (typeof text === 'object') {
        if (isLocalizedComplete(text)) {
            const inferredSource = TARGET_LANGUAGES.includes(fromLang)
                ? fromLang
                : text.hi
                    ? 'hi'
                    : text.mr
                        ? 'mr'
                        : 'en';
            return {
                translations: {
                    en: text.en || '',
                    hi: text.hi || '',
                    mr: text.mr || '',
                },
                sourceLanguage: inferredSource,
            };
        }
        const baseText =
            (TARGET_LANGUAGES.includes(fromLang) && text[fromLang]) ||
            text.hi ||
            text.mr ||
            text.en ||
            '';
        if (!baseText) return { translations: { en: '', hi: '', mr: '' }, sourceLanguage: 'hi' };
        text = baseText;
    }

    const rawText = String(text);
    const strippedText = stripHtmlForTranslation(rawText);
    const devanagariCount = (strippedText.match(/[\u0900-\u097F]/g) || []).length;
    const hasDevanagari = devanagariCount > 0 || /[\u0900-\u097F]/.test(rawText);

    const normalizedHint = TARGET_LANGUAGES.includes(fromLang) ? fromLang : 'auto';
    // Resolve explicit source language unless clearly contradictory with script:
    // e.g. 'hi'/'mr' on text with zero Devanagari chars, or 'en' accidentally sent for clearly Devanagari text.
    let explicitSource = null;
    if (normalizedHint === 'hi' || normalizedHint === 'mr') {
        explicitSource = hasDevanagari ? normalizedHint : null;
    } else if (normalizedHint === 'en') {
        explicitSource = devanagariCount >= 5 ? null : 'en';
    }

    if (explicitSource) {
        const results = { [explicitSource]: rawText };
        const remaining = TARGET_LANGUAGES.filter((lang) => lang !== explicitSource);
        for (const lang of remaining) {
            const res = await translateToTarget(rawText, lang, explicitSource);
            results[lang] = res.translated || rawText;
        }
        for (const lang of TARGET_LANGUAGES) {
            if (!results[lang]) results[lang] = rawText;
        }
        return { translations: results, sourceLanguage: explicitSource };
    }

    const firstTarget = hasDevanagari ? 'en' : 'hi';
    const firstRes = await translateToTarget(rawText, firstTarget, 'auto');
    let detected = TARGET_LANGUAGES.includes(firstRes.detectedLang)
        ? firstRes.detectedLang
        : hasDevanagari
            ? 'hi'
            : 'en';

    // Never classify predominantly Devanagari text as 'en', or non-Devanagari text as 'hi'/'mr'
    if (hasDevanagari && detected === 'en') detected = 'hi';
    if (!hasDevanagari && (detected === 'hi' || detected === 'mr')) detected = 'en';

    const results = { [detected]: rawText };
    if (firstTarget !== detected) {
        results[firstTarget] = firstRes.translated || rawText;
    }

    const remainingTargets = TARGET_LANGUAGES.filter(
        (lang) => lang !== detected && lang !== firstTarget
    );

    for (const lang of remainingTargets) {
        const res = await translateToTarget(rawText, lang, detected);
        results[lang] = res.translated || rawText;
    }

    for (const lang of TARGET_LANGUAGES) {
        if (!results[lang]) results[lang] = rawText;
    }

    return { translations: results, sourceLanguage: detected };
}

/**
 * Translates text into all supported languages ({ en, hi, mr }).
 * Automatically detects English, Hindi, and Marathi sources or respects explicit hint.
 * @param {string|Object} text
 * @param {string} fromLang Optional source hint ('auto' | 'hi' | 'mr' | 'en')
 * @returns {Promise<{en: string, hi: string, mr: string}>}
 */
export async function translateText(text, fromLang = 'auto') {
    const { translations } = await translateTextWithMeta(text, fromLang);
    return translations;
}

/**
 * Normalizes a field that could be a string or a translated object
 * @param {any} value
 * @param {string} defaultLang
 * @returns {Object} {en, hi, mr}
 */
export function normalizeLocalized(value, defaultLang = 'hi') {
    if (!value) return { en: '', hi: '', mr: '' };
    if (typeof value === 'object') {
        return {
            en: value.en || '',
            hi: value.hi || '',
            mr: value.mr || '',
        };
    }
    return {
        en: defaultLang === 'en' ? value : '',
        hi: defaultLang === 'hi' ? value : '',
        mr: defaultLang === 'mr' ? value : '',
    };
}

/**
 * Extracts text preferring the article's authored language, then Hindi, Marathi, English.
 */
export function getAuthoredText(value, preferredLang = null) {
    if (!value) return '';
    if (typeof value === 'string') return value;
    if (typeof value === 'object') {
        if (preferredLang && typeof value[preferredLang] === 'string' && value[preferredLang].trim()) {
            return value[preferredLang];
        }
        return (
            value.hi ||
            value.mr ||
            value.en ||
            Object.values(value).find((x) => typeof x === 'string' && x.trim()) ||
            ''
        );
    }
    return String(value);
}

/**
 * Returns the character length of a string or the longest localized variant in { en, hi, mr }.
 */
export function getMaxLocalizedLength(value) {
    if (!value) return 0;
    if (typeof value === 'string') return value.length;
    if (typeof value === 'object') {
        return Object.values(value).reduce(
            (max, v) => Math.max(max, typeof v === 'string' ? v.length : 0),
            0
        );
    }
    return String(value).length;
}

async function resolveOneLocalizedField(rawVal, prevVal, hint) {
    if (!rawVal) return { value: '', detected: null };
    if (typeof rawVal === 'object') {
        if (isLocalizedComplete(rawVal)) {
            return {
                value: { en: rawVal.en || '', hi: rawVal.hi || '', mr: rawVal.mr || '' },
                detected: TARGET_LANGUAGES.includes(hint) ? hint : null,
            };
        }
        const base = getAuthoredText(rawVal, hint);
        if (!base) return { value: '', detected: null };
        const res = await translateTextWithMeta(base, hint);
        return { value: res.translations, detected: res.sourceLanguage };
    }
    const existingLang = TARGET_LANGUAGES.includes(hint) ? hint : null;
    if (prevVal && isLocalizedComplete(prevVal) && getAuthoredText(prevVal, existingLang) === rawVal) {
        return { value: prevVal, detected: existingLang };
    }
    const res = await translateTextWithMeta(rawVal, hint);
    return { value: res.translations, detected: res.sourceLanguage };
}

/**
 * Translates title, content, and metaDescription consistently under one resolved sourceLanguage.
 */
export async function localizeArticleFields({
    title,
    content,
    metaDescription = '',
    existing = null,
    sourceLanguage = 'auto',
}) {
    const initialHint = TARGET_LANGUAGES.includes(sourceLanguage)
        ? sourceLanguage
        : TARGET_LANGUAGES.includes(existing?.sourceLanguage)
            ? existing.sourceLanguage
            : 'auto';

    const contentHasDev = /[\u0900-\u097F]/.test(stripHtmlForTranslation(typeof content === 'string' ? content : getAuthoredText(content, initialHint)));
    const titleHasDev = /[\u0900-\u097F]/.test(typeof title === 'string' ? title : getAuthoredText(title, initialHint));

    // Anchor auto-detection on body content when body uses Devanagari and headline does not (e.g. "RBI Update: ...").
    const detectContentFirst = initialHint === 'auto' && contentHasDev && !titleHasDev;

    let titleRes;
    let contentRes;
    let resolvedLang;

    if (detectContentFirst) {
        contentRes = await resolveOneLocalizedField(content, existing?.content, initialHint);
        resolvedLang = contentRes.detected || (contentHasDev || titleHasDev ? 'hi' : 'en');
        titleRes = await resolveOneLocalizedField(title, existing?.title, resolvedLang);
    } else {
        titleRes = await resolveOneLocalizedField(title, existing?.title, initialHint);
        resolvedLang = TARGET_LANGUAGES.includes(initialHint)
            ? initialHint
            : titleRes.detected || (contentHasDev || titleHasDev ? 'hi' : 'en');
        contentRes = await resolveOneLocalizedField(content, existing?.content, resolvedLang);
    }

    const metaRes = metaDescription
        ? await resolveOneLocalizedField(metaDescription, existing?.metaDescription, resolvedLang)
        : { value: '' };

    return {
        title: titleRes.value,
        content: contentRes.value,
        metaDescription: metaRes.value || '',
        sourceLanguage: resolvedLang,
    };
}
