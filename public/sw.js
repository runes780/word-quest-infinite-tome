/*
 * Word Quest: Infinite Tome - offline-first service worker (Classroom Ecosystem V4 / R01)
 *
 * Mirrors src/lib/offline/pwaPolicy.ts by hand (a worker cannot import TypeScript);
 * pwaPolicy.test.ts fails on drift between the two files and runs this worker against a fake
 * Cache Storage, so every branch below is executed by a test.
 *
 * Privacy contract: only same-origin GET requests are cached. /api/*, cross-origin AI-provider
 * hosts, credential-bearing query strings, Authorization headers and non-OK responses pass
 * straight through to the browser and are never written to Cache Storage. Zero dependencies.
 */
const CACHE_VERSION = 'word-quest-v4-r01';
const CACHE_PREFIX = 'word-quest-';
const PRECACHE_URLS = ['/demo', '/project', '/manifest.webmanifest', '/icons/icon.svg', '/icons/icon-maskable.svg'];
const STATIC_PREFIXES = ['/_next/static/', '/icons/', '/wordquest/'];
const STATIC_PATHS = ['/manifest.webmanifest'];
const DOCUMENT_PATHS = ['/', '/demo', '/project'];
const SENSITIVE_QUERY_PARTS = ['key', 'token', 'secret', 'password', 'passwd', 'auth', 'credential', 'signature', 'session', 'cookie'];
// Content-hashed chunks and fonts referenced by the /demo HTML, so one install caches the whole shell.
// The leading capture group anchors the path to an attribute, CSS url(), or whitespace boundary, so a
// third-party URL that merely contains "/_next/static/" is never picked up (and no lookbehind, which
// older Safari cannot parse). A worker that fails to parse is a worker that never installs.
const APP_SHELL_ASSET = /(["'=()\s])(\/_next\/static\/[^\s"'`<>)?#\\]+)/g;
const MATCH = { ignoreVary: true };

self.addEventListener('install', (event) => {
    event.waitUntil(install());
});

self.addEventListener('activate', (event) => {
    event.waitUntil(activate());
});

self.addEventListener('fetch', (event) => {
    const strategy = classify(event.request);
    if (strategy === 'none') return;
    event.respondWith(strategy === 'cache-first' ? cacheFirst(event.request) : networkFirst(event.request));
});

async function install() {
    const cache = await caches.open(CACHE_VERSION);
    // One missing optional asset (or an offline install) never aborts the worker.
    await Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url)));
    await precacheAppShell(cache);
    await self.skipWaiting();
}

async function precacheAppShell(cache) {
    const page = await cache.match('/demo', MATCH);
    if (!page) return;
    const assets = Array.from(new Set(Array.from((await page.clone().text()).matchAll(APP_SHELL_ASSET), (match) => match[2])));
    await Promise.allSettled(assets.map((asset) => cache.add(asset)));
}

async function activate() {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_VERSION).map((key) => caches.delete(key)));
    await self.clients.claim();
}

function normalizePath(pathname) {
    return pathname.length > 1 && pathname.endsWith('/') ? pathname.replace(/\/+$/, '') : pathname;
}

function hasSensitiveQuery(url) {
    return Array.from(url.searchParams.keys()).some((rawKey) => {
        const key = rawKey.toLowerCase().replace(/[-_.]/g, '');
        return SENSITIVE_QUERY_PARTS.some((part) => key.includes(part));
    });
}

function classify(request) {
    if (request.method !== 'GET') return 'none';
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return 'none';
    if (request.headers && request.headers.has('authorization')) return 'none';
    const path = normalizePath(url.pathname);
    if (path === '/api' || path.startsWith('/api/')) return 'none';
    if (hasSensitiveQuery(url)) return 'none';
    if (STATIC_PREFIXES.some((prefix) => path.startsWith(prefix)) || STATIC_PATHS.includes(path)) return 'cache-first';
    const isDocumentNavigation = request.destination === 'document' || request.mode === 'navigate';
    return isDocumentNavigation && DOCUMENT_PATHS.includes(path) ? 'network-first' : 'none';
}

function isCacheable(response) {
    return Boolean(response) && response.ok && !(response.headers && response.headers.has('authorization'));
}

async function cacheFirst(request) {
    const cache = await caches.open(CACHE_VERSION);
    const cached = await cache.match(request, MATCH);
    if (cached) return cached;
    const response = await fetch(request);
    if (isCacheable(response)) await cache.put(request, response.clone());
    return response;
}

async function networkFirst(request) {
    const cache = await caches.open(CACHE_VERSION);
    // One entry per path: /demo?utm=... never forks the cache, and the offline fallback can be found by path.
    const key = normalizePath(new URL(request.url).pathname);
    try {
        const response = await fetch(request);
        const contentType = (response.headers && response.headers.get('content-type')) || '';
        if (isCacheable(response) && /text\/html/i.test(contentType)) await cache.put(key, response.clone());
        return response;
    } catch (error) {
        const cached = (await cache.match(key, MATCH)) || (await cache.match('/demo', MATCH));
        if (cached) return cached;
        throw error;
    }
}
