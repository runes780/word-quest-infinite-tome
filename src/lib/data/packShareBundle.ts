/**
 * Zero-server share-bundle codec · Classroom Ecosystem V4 / R02.
 *
 * Turns a reviewed `.wqpack.json` pack into a compact `#wqpack=` URL fragment and back, with no
 * server, no network, and no new dependency. A URL fragment is never sent to a server by any
 * browser (RFC 9110: the fragment is stripped before a request is formed; `public/sw.js` never sees
 * it either), so a teacher can project or print one QR code and thirty tablets import the exact
 * reviewed pack with zero accounts. The fragment holds lesson content only, never learner data.
 *
 * Two deterministic, lossless encodings share one namespace:
 *
 *  - `b:<packId>` / `b:<packId>:<id>,<id>,…` — a **built-in reference**. When the pack *is* one of
 *    the four reviewed starter chapters, or any subset of its unmodified items with the chapter's
 *    own metadata, only the chapter id (and the selected item ids, in the pack's order) travel.
 *    The receiving device already holds the reviewed content, so the link is ~40–180 characters
 *    and always fits a crisp QR code. Matching is strict: packId, title, titleZh, gradeBand,
 *    description, reviewerStatus, createdAt and every item must be deep-equal to the built-in
 *    chapter, otherwise the pack falls through to the custom bundle (never a silently altered pack).
 *  - `u:<base64url>` / `z:<base64url>` — a **custom bundle** for edited or teacher-authored packs:
 *    the pack JSON as UTF-8, either raw (`u:`) or raw-DEFLATE compressed (`z:`, `rawDeflate.ts`),
 *    whichever is shorter, in unpadded base64url so it never needs percent-encoding.
 *
 * Decoding is a strict trust boundary for an attacker-controllable input:
 *  - the raw hash is rejected above `MAX_RAW_FRAGMENT_CHARS` and the decoded payload above
 *    `MAX_DECODED_SHARE_BYTES` *before* any JSON is parsed (the inflater stops at the cap, so a
 *    tiny compressed bomb cannot expand first);
 *  - base64url, DEFLATE, and UTF-8 are all decoded strictly (no replacement characters);
 *  - `__proto__` / `constructor` / `prototype` keys anywhere in the payload are rejected;
 *  - every custom payload — and every rebuilt built-in subset — goes through `parseUnitPackJson`,
 *    so an unreviewed measurement item, an answer-leaking stem, a PII-like key, a malformed
 *    mechanic payload, or a non-pack object is rejected exactly like a bad `.wqpack.json` file;
 *  - unknown built-in pack ids and unknown or duplicated item ids are rejected;
 *  - it never throws: every failure is `{ valid: false, error }`.
 */

import { base64UrlDecode, base64UrlEncode, utf8Decode, utf8Encode } from '@/lib/offline/byteUtils';
import { RawInflateError, deflateRaw, inflateRaw } from '@/lib/offline/rawDeflate';
import { MIN_PACK_ITEMS, UnitPackValidationError, parseUnitPackJson, type ReviewedUnitPack, type UnitPackItem } from './unitPack';
import { getStarterUnitPack } from './starterUnitPacks';

export const PACK_SHARE_HASH_PREFIX = '#wqpack=';
/** Strict cap on the decoded pack JSON of a share link (128 KB): far above any realistic lesson, far below a zip bomb. */
export const MAX_DECODED_SHARE_BYTES = 131072;
/** Honest classroom-camera threshold: a longer URL is still a valid link, but too dense to scan reliably. */
export const MAX_QR_SHARE_URL_CHARS = 1200;
/** Raw hash characters examined at all; anything longer is refused before a single byte is decoded. */
export const MAX_RAW_FRAGMENT_CHARS = 200_000;
/** The learner desk page that consumes a share link (`<origin>/demo#wqpack=…`). */
export const DEFAULT_SHARE_PATH = '/demo';

const BUILTIN_PREFIX = 'b:';
const CUSTOM_RAW_PREFIX = 'u:';
const CUSTOM_DEFLATE_PREFIX = 'z:';
/** Item ids of a built-in chapter (the pack validator's slug rule). */
const ITEM_ID_REGEX = /^[a-z0-9][a-z0-9-]{1,63}$/;
const UNSAFE_KEYS: ReadonlySet<string> = new Set(['__proto__', 'constructor', 'prototype']);

export type PackShareEncoding = 'builtin' | 'custom';
export type PackShareSource = 'builtin' | 'custom';

export interface PackShareLink {
    /** `<baseUrl>#wqpack=<payload>`; the part before `#` carries no pack data. */
    url: string;
    /** `#wqpack=<payload>` on its own. */
    fragment: string;
    encoding: PackShareEncoding;
    /** `true` iff `url.length <= MAX_QR_SHARE_URL_CHARS`. */
    qrEligible: boolean;
    /** UTF-8 byte length of the pack JSON the fragment encodes or references (what the receiver validates). */
    byteLength: number;
    /** Characters of the payload after `#wqpack=`. */
    payloadChars: number;
    /** `true` when the JSON exceeds `MAX_DECODED_SHARE_BYTES`, i.e. the receiver would refuse this link. */
    oversized: boolean;
}

export type PackShareDecodeResult =
    | { valid: true; pack: ReviewedUnitPack; source: PackShareSource }
    | { valid: false; error: string };

const invalid = (error: string): PackShareDecodeResult => ({ valid: false, error });

/** Order-insensitive deep equality for the plain JSON values a pack is made of. */
function deepEqual(a: unknown, b: unknown): boolean {
    if (a === b) return true;
    if (typeof a !== typeof b || a === null || b === null) return false;
    if (Array.isArray(a)) {
        if (!Array.isArray(b) || a.length !== b.length) return false;
        return a.every((entry, index) => deepEqual(entry, b[index]));
    }
    if (typeof a === 'object') {
        if (Array.isArray(b)) return false;
        const left = a as Record<string, unknown>;
        const right = b as Record<string, unknown>;
        const leftKeys = Object.keys(left);
        const rightKeys = Object.keys(right);
        if (leftKeys.length !== rightKeys.length) return false;
        return leftKeys.every((key) => Object.prototype.hasOwnProperty.call(right, key) && deepEqual(left[key], right[key]));
    }
    return false;
}

function sameOptional(a: string | undefined, b: string | undefined): boolean {
    return (a ?? undefined) === (b ?? undefined);
}

export interface BuiltinPackReference {
    packId: string;
    /** Selected item ids in pack order, or `null` when every chapter item is present in chapter order. */
    itemIds: string[] | null;
}

/**
 * The built-in chapter a pack *is*, when its metadata is the chapter's own and every item is an
 * unmodified chapter item; otherwise `null`. Strict by design: a pack that differs in any field is
 * never represented as a reference (that would silently substitute the chapter's content).
 */
export function matchBuiltinPackReference(pack: ReviewedUnitPack): BuiltinPackReference | null {
    const chapter = getStarterUnitPack(pack.packId);
    if (!chapter) return null;
    if (
        pack.title !== chapter.title
        || !sameOptional(pack.titleZh, chapter.titleZh)
        || !sameOptional(pack.gradeBand, chapter.gradeBand)
        || !sameOptional(pack.description, chapter.description)
        || pack.reviewerStatus !== chapter.reviewerStatus
        || pack.createdAt !== chapter.createdAt
        || pack.format !== chapter.format
        || pack.version !== chapter.version
    ) {
        return null;
    }
    if (pack.items.length === 0 || pack.items.length > chapter.items.length) return null;
    const chapterItemById = new Map<string, UnitPackItem>();
    for (const item of chapter.items) chapterItemById.set(item.id, item);
    const seen = new Set<string>();
    for (const item of pack.items) {
        if (seen.has(item.id)) return null;
        seen.add(item.id);
        const original = chapterItemById.get(item.id);
        if (!original || !deepEqual(item, original)) return null;
    }
    const fullChapterInOrder = pack.items.length === chapter.items.length && pack.items.every((item, index) => item.id === chapter.items[index].id);
    return { packId: chapter.packId, itemIds: fullChapterInOrder ? null : pack.items.map((item) => item.id) };
}

function resolveBaseUrl(baseUrl?: string): string {
    if (typeof baseUrl === 'string' && baseUrl.trim()) return baseUrl.trim().replace(/#.*$/, '');
    if (typeof window !== 'undefined' && window.location && typeof window.location.origin === 'string' && window.location.origin && window.location.origin !== 'null') {
        return `${window.location.origin}${DEFAULT_SHARE_PATH}`;
    }
    return DEFAULT_SHARE_PATH;
}

/**
 * Builds the share link for a validated pack. A pack that is a built-in chapter (or a subset of
 * one) becomes a tiny `b:` reference; anything else becomes `u:`/`z:` custom bundle, whichever is
 * shorter. Deterministic: the same pack always yields the same fragment. Throws
 * `UnitPackValidationError` if `pack` is not a valid pack (a link is never minted that the
 * receiver would refuse); an oversized custom pack is still returned, flagged `oversized`.
 */
export function buildPackShareLink(pack: ReviewedUnitPack, baseUrl?: string): PackShareLink {
    if (!pack || typeof pack !== 'object') {
        throw new TypeError('buildPackShareLink requires a ReviewedUnitPack');
    }
    const json = JSON.stringify(pack);
    const bytes = utf8Encode(json);
    const jsonBytes = bytes.length;
    const reference = matchBuiltinPackReference(pack);
    let payload: string;
    let encoding: PackShareEncoding;
    if (reference) {
        // A link is never minted that the receiver would refuse: a subset must still be a valid pack.
        if (reference.itemIds && reference.itemIds.length < MIN_PACK_ITEMS) {
            throw new UnitPackValidationError({ valid: false, errors: [`too-few-items:${reference.itemIds.length}`], warnings: [], quarantined: [] });
        }
        payload = BUILTIN_PREFIX + reference.packId + (reference.itemIds ? `:${reference.itemIds.join(',')}` : '');
        encoding = 'builtin';
    } else {
        // Custom packs are validated exactly like an import.
        const check = parseUnitPackJson(json);
        if (!check.valid || !check.pack) throw new UnitPackValidationError(check);
        const raw = CUSTOM_RAW_PREFIX + base64UrlEncode(bytes);
        const compressed = CUSTOM_DEFLATE_PREFIX + base64UrlEncode(deflateRaw(bytes));
        payload = compressed.length < raw.length ? compressed : raw;
        encoding = 'custom';
    }
    const fragment = `${PACK_SHARE_HASH_PREFIX}${payload}`;
    const url = `${resolveBaseUrl(baseUrl)}${fragment}`;
    return {
        url,
        fragment,
        encoding,
        qrEligible: url.length <= MAX_QR_SHARE_URL_CHARS,
        byteLength: jsonBytes,
        payloadChars: payload.length,
        oversized: encoding === 'custom' && jsonBytes > MAX_DECODED_SHARE_BYTES
    };
}

// --- Decoding -----------------------------------------------------------------

function hasUnsafeKey(value: unknown, depth = 0): boolean {
    if (!value || typeof value !== 'object' || depth > 48) return false;
    for (const key of Object.keys(value as Record<string, unknown>)) {
        if (UNSAFE_KEYS.has(key)) return true;
        if (hasUnsafeKey((value as Record<string, unknown>)[key], depth + 1)) return true;
    }
    return false;
}

/** Prints an attacker-supplied token in an error without letting it carry markup or run long. */
function safeToken(token: string): string {
    const cleaned = token.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 64);
    return cleaned || 'invalid';
}

function decodeBuiltin(body: string): PackShareDecodeResult {
    const separator = body.indexOf(':');
    const packId = separator === -1 ? body : body.slice(0, separator);
    const idsPart = separator === -1 ? undefined : body.slice(separator + 1);
    if (!ITEM_ID_REGEX.test(packId)) return invalid(`unknown-builtin-pack:${safeToken(packId)}`);
    const chapter = getStarterUnitPack(packId);
    if (!chapter) return invalid(`unknown-builtin-pack:${safeToken(packId)}`);

    let candidate: ReviewedUnitPack = chapter;
    if (idsPart !== undefined) {
        if (idsPart.length === 0) return invalid('empty-builtin-items');
        const ids = idsPart.split(',');
        if (ids.length > chapter.items.length) return invalid('too-many-builtin-items');
        const chapterItemById = new Map<string, UnitPackItem>();
        for (const item of chapter.items) chapterItemById.set(item.id, item);
        const seen = new Set<string>();
        const items: UnitPackItem[] = [];
        for (const id of ids) {
            if (!ITEM_ID_REGEX.test(id)) return invalid(`unknown-builtin-item:${safeToken(id)}`);
            if (seen.has(id)) return invalid(`duplicate-builtin-item:${id}`);
            const item = chapterItemById.get(id);
            if (!item) return invalid(`unknown-builtin-item:${id}`);
            seen.add(id);
            items.push(item);
        }
        candidate = { ...chapter, items };
    }
    // The same trust boundary as a file import: the rebuilt pack is re-validated end to end.
    const result = parseUnitPackJson(JSON.stringify(candidate));
    if (!result.valid || !result.pack) return invalid(`invalid-pack:${result.errors[0] ?? 'unknown'}`);
    return { valid: true, pack: result.pack, source: 'builtin' };
}

function decodeCustom(body: string, kind: string): PackShareDecodeResult {
    const decoded = base64UrlDecode(body);
    if (!decoded) return invalid('invalid-base64');
    if (decoded.length > MAX_DECODED_SHARE_BYTES) return invalid('payload-too-large');
    let bytes = decoded;
    if (kind === 'z') {
        try {
            bytes = inflateRaw(decoded, MAX_DECODED_SHARE_BYTES);
        } catch (error) {
            if (error instanceof RawInflateError) return invalid(error.code === 'output-too-large' ? 'payload-too-large' : 'corrupt-compressed');
            return invalid('corrupt-compressed');
        }
        if (bytes.length > MAX_DECODED_SHARE_BYTES) return invalid('payload-too-large');
    }
    const text = utf8Decode(bytes);
    if (text === null) return invalid('invalid-utf8');
    let parsed: unknown;
    try {
        parsed = JSON.parse(text);
    } catch {
        return invalid('invalid-json');
    }
    if (hasUnsafeKey(parsed)) return invalid('unsafe-key');
    const result = parseUnitPackJson(text);
    if (!result.valid || !result.pack) return invalid(`invalid-pack:${result.errors[0] ?? 'unknown'}`);
    return { valid: true, pack: result.pack, source: 'custom' };
}

/** Percent-decodes a fragment only when it carries escapes; a malformed escape falls back to the raw text. */
function normalizeFragment(fragment: string): string {
    if (!fragment.includes('%')) return fragment;
    try {
        return decodeURIComponent(fragment);
    } catch {
        return fragment;
    }
}

/**
 * Decodes a `#wqpack=…` hash (a full URL containing it is tolerated too). Never throws. A valid
 * result is a pack that passed `parseUnitPackJson`; every other input is `{ valid: false, error }`
 * with a stable machine-readable `error` token.
 */
export function decodePackShareHash(hash: string): PackShareDecodeResult {
    try {
        if (typeof hash !== 'string' || hash.length === 0) return invalid('empty');
        if (hash.length > MAX_RAW_FRAGMENT_CHARS) return invalid('fragment-too-large');
        // A chat app may escape the whole fragment (`%23wqpack%3D…`): normalise before locating the prefix.
        const normalized = normalizeFragment(hash);
        if (normalized.length > MAX_RAW_FRAGMENT_CHARS) return invalid('fragment-too-large');
        const start = normalized.indexOf(PACK_SHARE_HASH_PREFIX);
        if (start === -1) return invalid('not-a-share-hash');
        const fragment = normalized.slice(start + PACK_SHARE_HASH_PREFIX.length);
        if (fragment.length === 0) return invalid('empty-payload');
        const kind = fragment.slice(0, 2);
        const body = fragment.slice(2);
        if (kind === BUILTIN_PREFIX) return decodeBuiltin(body);
        if (kind === CUSTOM_RAW_PREFIX) return decodeCustom(body, 'u');
        if (kind === CUSTOM_DEFLATE_PREFIX) return decodeCustom(body, 'z');
        return invalid(`unknown-encoding:${safeToken(kind)}`);
    } catch {
        return invalid('malformed');
    }
}

/** Convenience for UI copy: the share link's payload size in a teacher-readable form. */
export function describeShareSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`;
}
