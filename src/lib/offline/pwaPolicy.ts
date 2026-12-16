/**
 * Offline-first PWA policy · Classroom Ecosystem V4 / R01.
 *
 * Every caching rule of `public/sw.js` lives here as a pure, dependency-free function so it can be
 * unit-tested. A service worker cannot import TypeScript, so `public/sw.js` mirrors these constants
 * and branches by hand; `pwaPolicy.test.ts` fails on any drift between the two.
 *
 * Privacy contract (non-negotiable):
 * - only same-origin `GET` requests are ever cached;
 * - `/api/*`, cross-origin AI-provider hosts (DeepSeek, OpenRouter, OpenAI, Google, ...), token- or
 *   key-bearing query strings, and requests that carry an `Authorization` header are never cached;
 * - only public app-shell assets and the three safe HTML navigations are cacheable at all. Nothing
 *   that holds learner evidence (IndexedDB, localStorage) passes through the service worker.
 */

export const SW_CACHE_VERSION = 'word-quest-v4-r01';

/** Every cache this app creates is namespaced with this prefix so stale versions can be deleted safely. */
export const SW_CACHE_PREFIX = 'word-quest-';

export const PRECACHE_URLS = [
    '/demo',
    '/project',
    '/manifest.webmanifest',
    '/icons/icon.svg',
    '/icons/icon-maskable.svg'
] as const;

/** Path prefixes that hold immutable, content-hashed or hand-authored static assets. */
export const STATIC_PATH_PREFIXES = ['/_next/static/', '/icons/', '/wordquest/'] as const;
export const STATIC_PATHS = ['/manifest.webmanifest'] as const;
/** Safe HTML document navigations (network-first, with a cached fallback when offline). */
export const DOCUMENT_PATHS = ['/', '/demo', '/project'] as const;

/**
 * Query-string key fragments that mark a URL as credential-bearing. Keys are normalised
 * (lower-cased, separators removed) and matched by substring, so `apiKey`, `api_key`, `token`,
 * `access_token`, `sk`, ... all reject the request. Over-blocking is the safe direction here.
 */
export const SENSITIVE_QUERY_KEY_PARTS = [
    'key',
    'token',
    'secret',
    'password',
    'passwd',
    'auth',
    'credential',
    'signature',
    'session',
    'cookie'
] as const;

export type CacheStrategy = 'cache-first' | 'network-first' | 'none';

export interface CacheRequestParams {
    /** The absolute or origin-relative request URL. */
    url: string;
    /** The HTTP method, e.g. `'GET'`. */
    method: string;
    /** The origin the service worker controls; anything else is cross-origin and never cached. */
    origin: string;
    /** The Fetch `Request.destination` (`'document'` for navigations, `''` for `fetch()`). */
    destination?: string;
    /** Whether the request carries an `Authorization` header; such requests are never cached. */
    hasAuthorizationHeader?: boolean;
}

export type OfflineReadinessStatus = 'offline-active' | 'offline-ready' | 'local-only';

export interface OfflineReadinessInput {
    isOnline: boolean;
    swSupported: boolean;
    swReady: boolean;
}

/** `/demo/` → `/demo`, `/` stays `/`; trailing slashes never create a second cache entry. */
export function normalizeCachePath(pathname: string): string {
    if (pathname.length > 1 && pathname.endsWith('/')) return pathname.replace(/\/+$/, '');
    return pathname;
}

function parseOrigin(origin: string): string | null {
    try {
        return new URL(origin).origin;
    } catch {
        return null;
    }
}

export function hasSensitiveQuery(url: URL): boolean {
    for (const rawKey of url.searchParams.keys()) {
        const key = rawKey.toLowerCase().replace(/[-_.]/g, '');
        if (SENSITIVE_QUERY_KEY_PARTS.some((part) => key.includes(part))) return true;
    }
    return false;
}

/**
 * Decides how (and whether) a request may be served from Cache Storage. Order of the checks is the
 * security boundary itself: method, origin, credentials, API path, query string, then allowlist.
 */
export function classifyCacheStrategy({
    url,
    method,
    origin,
    destination,
    hasAuthorizationHeader
}: CacheRequestParams): CacheStrategy {
    if (typeof method !== 'string' || method.toUpperCase() !== 'GET') return 'none';
    const originOrigin = parseOrigin(origin);
    if (!originOrigin) return 'none';
    let parsed: URL;
    try {
        parsed = new URL(url, originOrigin);
    } catch {
        return 'none';
    }
    if (parsed.origin !== originOrigin) return 'none';
    if (hasAuthorizationHeader) return 'none';

    const path = normalizeCachePath(parsed.pathname);
    if (path === '/api' || path.startsWith('/api/')) return 'none';
    if (hasSensitiveQuery(parsed)) return 'none';

    if (STATIC_PATH_PREFIXES.some((prefix) => path.startsWith(prefix))) return 'cache-first';
    if ((STATIC_PATHS as readonly string[]).includes(path)) return 'cache-first';

    // An unknown destination (a plain URL string) is treated like a navigation; `fetch()` calls
    // (`''`), prefetches, images, and frames are never cached as documents.
    const isDocumentNavigation = destination === undefined || destination === 'document';
    if (isDocumentNavigation && (DOCUMENT_PATHS as readonly string[]).includes(path)) return 'network-first';
    return 'none';
}

export function shouldCacheRequest(params: CacheRequestParams): boolean {
    return classifyCacheStrategy(params) !== 'none';
}

/**
 * The single source of truth for the classroom resilience pill. The device being offline is the
 * loudest state (everything still works locally); an active service worker while online means the
 * tablet can lose Wi-Fi at any time; anything else is the plain local-first default.
 */
export function classifyOfflineReadiness({ isOnline, swReady }: OfflineReadinessInput): OfflineReadinessStatus {
    if (!isOnline) return 'offline-active';
    if (swReady) return 'offline-ready';
    return 'local-only';
}
