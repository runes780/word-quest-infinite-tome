import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import manifest from '@/app/manifest';
import {
    DOCUMENT_PATHS,
    PRECACHE_URLS,
    STATIC_PATH_PREFIXES,
    STATIC_PATHS,
    SW_CACHE_PREFIX,
    SW_CACHE_VERSION,
    classifyCacheStrategy,
    classifyOfflineReadiness,
    normalizeCachePath,
    shouldCacheRequest,
    type CacheRequestParams,
    type OfflineReadinessStatus
} from './pwaPolicy';

/**
 * Offline-first PWA policy · Classroom Ecosystem V4 / R01.
 *
 * 1. the pure caching rules (`shouldCacheRequest` / `classifyCacheStrategy`);
 * 2. the resilience classifier behind the classroom pill;
 * 3. the Web App Manifest and its hand-authored vector icons;
 * 4. `public/sw.js`: static drift checks against the TypeScript policy, then the real worker file
 *    executed against a fake Cache Storage so every fetch branch is exercised.
 */

const ORIGIN = 'https://word-quest.test';

const request = (overrides: Partial<CacheRequestParams> = {}): CacheRequestParams => ({
    url: `${ORIGIN}/demo`,
    method: 'GET',
    origin: ORIGIN,
    destination: 'document',
    ...overrides
});

describe('shouldCacheRequest: only same-origin GET app-shell requests are cacheable', () => {
    test.each<[string, Partial<CacheRequestParams>]>([
        ['the learner desk document', { url: `${ORIGIN}/demo` }],
        ['the landing document', { url: `${ORIGIN}/` }],
        ['the project document', { url: `${ORIGIN}/project` }],
        ['an origin-relative URL', { url: '/demo' }],
        ['a trailing slash', { url: `${ORIGIN}/demo/` }],
        ['a Next.js hashed chunk', { url: `${ORIGIN}/_next/static/chunks/ab12/main-xyz.js`, destination: 'script' }],
        ['a bundled font', { url: `${ORIGIN}/_next/static/media/newsreader.woff2`, destination: 'font' }],
        ['the app icon', { url: `${ORIGIN}/icons/icon.svg`, destination: 'image' }],
        ['the maskable icon', { url: `${ORIGIN}/icons/icon-maskable.svg`, destination: 'image' }],
        ['a showcase image', { url: `${ORIGIN}/wordquest/hero.png`, destination: 'image' }],
        ['the manifest', { url: `${ORIGIN}/manifest.webmanifest`, destination: '' }]
    ])('allows %s', (_label, overrides) => {
        expect(shouldCacheRequest(request(overrides))).toBe(true);
    });

    test.each<[string, Partial<CacheRequestParams>]>([
        ['POST', { method: 'POST' }],
        ['PUT', { method: 'PUT' }],
        ['DELETE', { method: 'DELETE' }],
        ['HEAD', { method: 'HEAD' }],
        ['a missing method', { method: undefined as unknown as string }],
        ['DeepSeek', { url: 'https://api.deepseek.com/chat/completions' }],
        ['OpenRouter', { url: 'https://openrouter.ai/api/v1/chat/completions' }],
        ['OpenAI', { url: 'https://api.openai.com/v1/responses' }],
        ['Google generative language', { url: 'https://generativelanguage.googleapis.com/v1beta/models' }],
        ['a third-party CDN', { url: 'https://cdn.example.com/_next/static/chunks/main.js' }],
        ['the API root', { url: `${ORIGIN}/api` }],
        ['an API child', { url: `${ORIGIN}/api/mission` }],
        ['a deeply nested API child', { url: `${ORIGIN}/api/v1/mission/generate` }],
        ['an apiKey query', { url: `${ORIGIN}/demo?apiKey=sk-live` }],
        ['an api_key query', { url: `${ORIGIN}/_next/static/chunks/a.js?api_key=abc` }],
        ['a key query', { url: `${ORIGIN}/icons/icon.svg?key=abc` }],
        ['a token query', { url: `${ORIGIN}/demo?token=xyz` }],
        ['an access_token query', { url: `${ORIGIN}/project?access_token=xyz` }],
        ['an Authorization header', { hasAuthorizationHeader: true }],
        ['an Authorization header on a static asset', { url: `${ORIGIN}/_next/static/chunks/a.js`, hasAuthorizationHeader: true }],
        ['a same-origin page outside the document allowlist', { url: `${ORIGIN}/settings` }],
        ['a static path outside the static allowlist', { url: `${ORIGIN}/grid.svg`, destination: 'image' }],
        ['a document path requested by fetch() (an RSC prefetch)', { url: `${ORIGIN}/demo?_rsc=abc`, destination: '' }],
        ['a document path loaded as an image', { url: `${ORIGIN}/demo`, destination: 'image' }],
        ['an origin that is not a URL', { origin: 'localhost' }],
        ['a cross-origin worker (look-alike host)', { url: `https://word-quest.test.evil.example/demo` }]
    ])('rejects %s', (_label, overrides) => {
        expect(shouldCacheRequest(request(overrides))).toBe(false);
    });

    test('over-blocks rather than under-blocks on credential-like query keys', () => {
        // Matching is by normalised substring, so separator/case variants and unfamiliar
        // credential names are refused too; a harmless key being refused is the safe direction.
        for (const query of ['?API_KEY=x', '?Api-Key=x', '?apikey=x', '?access-token=x', '?client_secret=x', '?sessionid=x', '?x-auth=x']) {
            expect(shouldCacheRequest(request({ url: `${ORIGIN}/demo${query}` }))).toBe(false);
        }
        expect(shouldCacheRequest(request({ url: `${ORIGIN}/demo?utm_source=poster` }))).toBe(true);
    });

    test('lower-cases the method before comparing', () => {
        expect(shouldCacheRequest(request({ method: 'get' }))).toBe(true);
        expect(shouldCacheRequest(request({ method: 'post' }))).toBe(false);
    });
});

describe('classifyCacheStrategy: cache-first for assets, network-first for documents, nothing else', () => {
    test.each([
        '/_next/static/chunks/main-abc.js',
        '/_next/static/css/app.css',
        '/_next/static/media/font.woff2',
        '/icons/icon.svg',
        '/icons/icon-maskable.svg',
        '/wordquest/hero.png',
        '/manifest.webmanifest'
    ])('serves %s cache-first', (pathname) => {
        expect(classifyCacheStrategy(request({ url: `${ORIGIN}${pathname}`, destination: '' }))).toBe('cache-first');
    });

    test.each([...DOCUMENT_PATHS])('serves the document %s network-first', (pathname) => {
        expect(classifyCacheStrategy(request({ url: `${ORIGIN}${pathname}` }))).toBe('network-first');
    });

    test('the manifest path stays cache-first even with a trailing slash', () => {
        expect(classifyCacheStrategy(request({ url: `${ORIGIN}/manifest.webmanifest/` }))).toBe('cache-first');
    });

    test.each<[string, Partial<CacheRequestParams>]>([
        ['POST', { method: 'POST' }],
        ['cross-origin', { url: 'https://openrouter.ai/api/v1/models' }],
        ['/api/*', { url: `${ORIGIN}/api/health` }],
        ['a token query', { url: `${ORIGIN}/icons/icon.svg?token=1` }],
        ['an Authorization header', { hasAuthorizationHeader: true }],
        ['a fetch() of a document path', { destination: '' }],
        ['an unknown page', { url: `${ORIGIN}/somewhere-else` }]
    ])('passes %s straight to the network', (_label, overrides) => {
        expect(classifyCacheStrategy(request(overrides))).toBe('none');
    });

    test('shouldCacheRequest is exactly "strategy !== none"', () => {
        for (const strategy of ['none', 'cache-first', 'network-first'] as const) {
            const params = strategy === 'none'
                ? request({ method: 'POST' })
                : strategy === 'cache-first'
                    ? request({ url: `${ORIGIN}/icons/icon.svg` })
                    : request();
            expect(shouldCacheRequest(params)).toBe(strategy !== 'none');
        }
    });
});

describe('normalizeCachePath', () => {
    test('collapses trailing slashes so one page has one cache entry', () => {
        expect(normalizeCachePath('/demo/')).toBe('/demo');
        expect(normalizeCachePath('/demo///')).toBe('/demo');
        expect(normalizeCachePath('/')).toBe('/');
        expect(normalizeCachePath('/demo')).toBe('/demo');
    });
});

describe('classifyOfflineReadiness', () => {
    test.each<[boolean, boolean, boolean, OfflineReadinessStatus]>([
        [false, false, false, 'offline-active'],
        [false, true, false, 'offline-active'],
        [false, true, true, 'offline-active'],
        [false, false, true, 'offline-active'],
        [true, true, true, 'offline-ready'],
        [true, true, false, 'local-only'],
        [true, false, false, 'local-only'],
        // The hook never reports a ready worker without support; the rule itself is "online + ready".
        [true, false, true, 'offline-ready']
    ])('online=%s supported=%s ready=%s → %s', (isOnline, swSupported, swReady, expected) => {
        expect(classifyOfflineReadiness({ isOnline, swSupported, swReady })).toBe(expected);
    });
});

describe('Web App Manifest (src/app/manifest.ts)', () => {
    const result = manifest();

    test('installs the learner desk as a standalone local-first app', () => {
        expect(result.name).toBe('Word Quest: Infinite Tome');
        expect(result.short_name).toBe('Word Quest');
        expect(result.description).toBe(
            'Local-first English storybook learning adventure with spaced retention and zero-cloud educator pack studio.'
        );
        expect(result.start_url).toBe('/demo');
        expect(result.display).toBe('standalone');
        expect(result.background_color).toBe('#f8fafc');
        expect(result.theme_color).toBe('#0f172a');
        expect(result.scope).toBe('/');
    });

    test('references only the hand-authored vector icons that exist in public/icons/', () => {
        expect(result.icons).toHaveLength(2);
        const paths = result.icons?.map((icon) => icon.src) ?? [];
        expect(paths).toEqual(['/icons/icon.svg', '/icons/icon-maskable.svg']);
        for (const icon of result.icons ?? []) {
            expect(icon.type).toBe('image/svg+xml');
            expect(icon.sizes).toBe('any');
            expect(['any', 'maskable']).toContain(icon.purpose);
            const file = path.join(process.cwd(), 'public', icon.src);
            expect(existsSync(file)).toBe(true);
            const svg = readFileSync(file, 'utf8');
            expect(svg.trimStart().startsWith('<svg')).toBe(true);
            expect(svg).toContain('viewBox="0 0 512 512"');
            expect(svg).toContain('<title');
            // Vector, self-contained, no external assets or active content.
            expect(svg).not.toMatch(/<(script|image|foreignObject)\b/i);
            expect(svg).not.toContain('xlink:href');
            expect(svg).not.toMatch(/href=["']https?:/i);
            expect(svg.match(/https?:\/\/[^\s"']+/g)).toEqual(['http://www.w3.org/2000/svg']);
        }
    });

    test('the maskable tile is full-bleed with its artwork inside the safe zone', () => {
        const any = readFileSync(path.join(process.cwd(), 'public/icons/icon.svg'), 'utf8');
        const maskable = readFileSync(path.join(process.cwd(), 'public/icons/icon-maskable.svg'), 'utf8');
        expect(any).toMatch(/<rect width="512" height="512" rx="112"/);
        expect(maskable).toMatch(/<rect width="512" height="512" fill=/);
        expect(maskable).toContain('scale(0.78)');
        expect(maskable).not.toContain('rx="112"');
    });
});

describe('public/sw.js mirrors the TypeScript policy', () => {
    const sw = readFileSync(path.join(process.cwd(), 'public/sw.js'), 'utf8');

    test('carries the same cache version, precache list, and allowlists', () => {
        expect(sw).toContain(`'${SW_CACHE_VERSION}'`);
        expect(sw).toContain(`'${SW_CACHE_PREFIX}'`);
        for (const url of PRECACHE_URLS) expect(sw).toContain(`'${url}'`);
        for (const prefix of STATIC_PATH_PREFIXES) expect(sw).toContain(`'${prefix}'`);
        for (const pathname of STATIC_PATHS) expect(sw).toContain(`'${pathname}'`);
        for (const pathname of DOCUMENT_PATHS) expect(sw).toContain(`'${pathname}'`);
        expect(sw).toContain("'key', 'token', 'secret', 'password'");
    });

    test('is a zero-dependency worker with no external URL, library, or remote import', () => {
        expect(sw).not.toMatch(/https?:\/\//i);
        expect(sw).not.toMatch(/importScripts|import\s*\(|require\(/);
        expect(sw.trim().split('\n').length).toBeLessThanOrEqual(140);
    });

    test('guards non-GET, cross-origin, /api/, and credential-bearing requests in its fetch handler', () => {
        expect(sw).toContain("request.method !== 'GET'");
        expect(sw).toContain('url.origin !== self.location.origin');
        expect(sw).toContain("request.headers && request.headers.has('authorization')");
        expect(sw).toContain("path === '/api' || path.startsWith('/api/')");
        expect(sw).toContain('hasSensitiveQuery(url)');
        expect(sw).toContain('response.ok');
        expect(sw).toContain("headers.has('authorization')");
        expect(sw).toContain('self.skipWaiting()');
        expect(sw).toContain('self.clients.claim()');
    });
});

// ---------------------------------------------------------------------------
// The real worker file, executed against a fake Cache Storage.
// ---------------------------------------------------------------------------

interface FakeResponseInit {
    status?: number;
    headers?: Record<string, string>;
}

/** The slice of the Fetch `Response` the worker uses (jsdom ships neither `fetch` nor `Response`). */
class FakeResponse {
    readonly status: number;
    readonly ok: boolean;
    private readonly body: string;
    private readonly headerMap: Map<string, string>;
    readonly headers: { has(name: string): boolean; get(name: string): string | null };

    constructor(body = '', init: FakeResponseInit = {}) {
        this.body = body;
        this.status = init.status ?? 200;
        this.ok = this.status >= 200 && this.status < 300;
        this.headerMap = new Map(Object.entries(init.headers ?? {}).map(([name, value]) => [name.toLowerCase(), value]));
        this.headers = {
            has: (name) => this.headerMap.has(name.toLowerCase()),
            get: (name) => this.headerMap.get(name.toLowerCase()) ?? null
        };
    }

    clone(): FakeResponse {
        return new FakeResponse(this.body, { status: this.status, headers: Object.fromEntries(this.headerMap) });
    }

    text(): Promise<string> {
        return Promise.resolve(this.body);
    }
}

interface FakeRequestSpec {
    url: string;
    method?: string;
    destination?: string;
    mode?: string;
    authorized?: boolean;
}

interface FakeRequestObject {
    method: string;
    url: string;
    destination: string;
    mode: string;
    headers: { has(name: string): boolean };
}

interface FakeEvent {
    request: FakeRequestObject;
    respondWith: jest.Mock;
    waitUntil: (promise: Promise<unknown>) => void;
}

type CacheInput = string | { url: string };

const SW_SOURCE = readFileSync(path.join(process.cwd(), 'public/sw.js'), 'utf8');
const DEMO_URL = `${ORIGIN}/demo`;
const PROJECT_URL = `${ORIGIN}/project`;

/** A browser navigation is `mode: 'navigate'`; a `fetch()` (prefetch, chunk, image) is `mode: 'cors'`. */
const makeRequest = (spec: FakeRequestSpec): FakeRequestObject => {
    const destination = spec.destination ?? 'document';
    return {
        method: spec.method ?? 'GET',
        url: spec.url,
        destination,
        mode: spec.mode ?? (destination === 'document' ? 'navigate' : 'cors'),
        headers: { has: (name) => name.toLowerCase() === 'authorization' && Boolean(spec.authorized) }
    };
};

const cacheKey = (input: CacheInput): string => (typeof input === 'string' ? new URL(input, ORIGIN).href : input.url);

const html = (body: string, status = 200) => new FakeResponse(body, { status, headers: { 'content-type': 'text/html; charset=utf-8' } });
const js = (body = 'console.log("chunk")', status = 200) => new FakeResponse(body, { status, headers: { 'content-type': 'application/javascript' } });

const DEMO_HTML = html(
    '<!doctype html><html><head><link rel="stylesheet" href="/_next/static/css/app-abc123.css">' +
    '<link rel="manifest" href="/manifest.webmanifest"></head><body>' +
    '<script src="/_next/static/chunks/main-abc123.js" async></script>' +
    '<script src="/_next/static/chunks/main-abc123.js" async></script>' +
    '<script src="/_next/static/chunks/987-page-def456.js" async></script>' +
    '<script>self.__next_f.push([1,"{\\"src\\":\\"/_next/static/chunks/flight-abc789.js\\"}"])</script>' +
    '<link rel="preload" href=/_next/static/media/newsreader-abc.woff2 as="font" crossorigin>' +
    '<img src="https://cdn.example.example/_next/static/never-this.png">' +
    '<img src="/wordquest/hero.png"></body></html>'
);

interface HarnessOptions {
    /** Existing Cache Storage names before the worker runs. */
    cacheNames?: string[];
}

function createHarness(options: HarnessOptions = {}) {
    const entries = new Map<string, FakeResponse>();
    const cacheNames = new Set<string>(options.cacheNames ?? []);
    // The network: whatever the test has queued per URL, otherwise a 200 for app paths and 404 otherwise.
    const network = new Map<string, FakeResponse | Error>();
    const fetchMock = jest.fn(async (input: CacheInput): Promise<FakeResponse> => {
        const url = cacheKey(input);
        const queued = network.get(url);
        if (queued instanceof Error) throw queued;
        if (queued) return queued;
        // The default network: HTML for the two pages, a chunk for hashed assets, 404 for everything else.
        if (url === DEMO_URL || url === PROJECT_URL) return html(`<!doctype html><html><body>${new URL(url).pathname}</body></html>`);
        return url.startsWith(`${ORIGIN}/_next/`) ? js() : new FakeResponse('not found', { status: 404 });
    });
    const cache = {
        add: jest.fn(async (input: CacheInput): Promise<void> => {
            const url = cacheKey(input);
            const response = await fetchMock(url);
            if (!response.ok) throw new Error(`${response.status} for ${url}`);
            entries.set(url, response.clone());
        }),
        put: jest.fn(async (input: CacheInput, response: FakeResponse): Promise<void> => {
            entries.set(cacheKey(input), response);
        }),
        match: jest.fn(async (input: CacheInput): Promise<FakeResponse | undefined> => entries.get(cacheKey(input)))
    };
    const caches = {
        open: jest.fn(async () => cache),
        keys: jest.fn(async () => Array.from(cacheNames)),
        delete: jest.fn(async (name: string) => {
            cacheNames.delete(name);
            return true;
        })
    };
    const listeners: Record<string, (event: FakeEvent) => void> = {};
    const self = {
        location: { origin: ORIGIN, scope: '/' },
        addEventListener: (type: string, handler: (event: FakeEvent) => void) => {
            listeners[type] = handler;
        },
        skipWaiting: jest.fn(async () => undefined),
        clients: { claim: jest.fn(async () => undefined) }
    };

    // The worker is a plain script that talks to its globals by name; hand it fakes and run it.
    const runWorker = new Function('self', 'caches', 'fetch', 'URL', SW_SOURCE) as (
        self: unknown,
        caches: unknown,
        fetch: unknown,
        URL: unknown
    ) => void;
    runWorker(self, caches, fetchMock, URL);

    return {
        self,
        listeners,
        cache,
        caches,
        cacheNames,
        entries,
        fetchMock,
        network,
        queue: (url: string, response: FakeResponse | Error) => network.set(url, response)
    };
}

type Harness = ReturnType<typeof createHarness>;

async function dispatch(harness: Harness, type: 'install' | 'activate'): Promise<FakeEvent> {
    const pending: Promise<unknown>[] = [];
    const event: FakeEvent = {
        request: makeRequest({ url: DEMO_URL }),
        respondWith: jest.fn(),
        waitUntil: (promise) => {
            pending.push(promise);
        }
    };
    harness.listeners[type]?.(event);
    await Promise.all(pending);
    return event;
}

async function fetchThrough(
    harness: Harness,
    spec: FakeRequestSpec
): Promise<{ handled: boolean; response?: FakeResponse; error?: unknown }> {
    const event: FakeEvent = { request: makeRequest(spec), respondWith: jest.fn(), waitUntil: jest.fn() };
    harness.listeners.fetch?.(event);
    if (event.respondWith.mock.calls.length === 0) return { handled: false };
    try {
        return { handled: true, response: await event.respondWith.mock.calls[0][0] as Promise<FakeResponse> };
    } catch (error) {
        return { handled: true, error };
    }
}

describe('public/sw.js against a fake Cache Storage', () => {
    test('install precaches every listed URL, the /demo app shell chunks, and skips waiting', async () => {
        const harness = createHarness();
        harness.queue(DEMO_URL, DEMO_HTML);

        await dispatch(harness, 'install');

        for (const url of PRECACHE_URLS) {
            expect(harness.cache.add).toHaveBeenCalledWith(url);
        }
        // Content-hashed chunks referenced by the desk HTML, each once.
        expect(harness.cache.add).toHaveBeenCalledWith('/_next/static/css/app-abc123.css');
        expect(harness.cache.add).toHaveBeenCalledWith('/_next/static/chunks/main-abc123.js');
        expect(harness.cache.add).toHaveBeenCalledWith('/_next/static/chunks/987-page-def456.js');
        // Escaped JSON inside inlined flight data and an unquoted attribute value are both followed.
        expect(harness.cache.add).toHaveBeenCalledWith('/_next/static/chunks/flight-abc789.js');
        expect(harness.cache.add).toHaveBeenCalledWith('/_next/static/media/newsreader-abc.woff2');
        expect(harness.cache.add.mock.calls.filter(([input]) => input === '/_next/static/chunks/main-abc123.js')).toHaveLength(1);
        // Only same-origin /_next/static references are followed: never a remote host's look-alike path.
        expect(harness.cache.add.mock.calls.map(([input]) => input)).not.toContain('/_next/static/never-this.png');
        expect(harness.fetchMock.mock.calls.map(([input]) => cacheKey(input))).not.toContain('https://cdn.example.example/_next/static/never-this.png');
        expect(harness.self.skipWaiting).toHaveBeenCalledTimes(1);
        expect(harness.caches.open).toHaveBeenCalledWith(SW_CACHE_VERSION);
    });

    test('one missing optional asset never aborts installation', async () => {
        const harness = createHarness();
        harness.queue(`${ORIGIN}/icons/icon-maskable.svg`, new FakeResponse('gone', { status: 404 }));

        await expect(dispatch(harness, 'install')).resolves.toBeDefined();

        expect(harness.cache.add).toHaveBeenCalledWith('/icons/icon-maskable.svg');
        expect(harness.cache.add).toHaveBeenCalledWith('/demo');
        expect(harness.self.skipWaiting).toHaveBeenCalledTimes(1);
    });

    test('an offline installation resolves quietly and leaves the shell for the next online load', async () => {
        const harness = createHarness();
        harness.fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

        await expect(dispatch(harness, 'install')).resolves.toBeDefined();

        expect(harness.cache.add).toHaveBeenCalledTimes(PRECACHE_URLS.length);
        expect(harness.self.skipWaiting).toHaveBeenCalledTimes(1);
        expect(harness.cache.put).not.toHaveBeenCalled();
    });

    test('activate deletes only stale word-quest-* caches and claims existing clients', async () => {
        const harness = createHarness({ cacheNames: ['word-quest-v3-legacy', 'word-quest-old-shell', SW_CACHE_VERSION, 'other-library'] });

        await dispatch(harness, 'activate');

        expect(harness.caches.delete).toHaveBeenCalledTimes(2);
        expect(harness.caches.delete).toHaveBeenCalledWith('word-quest-v3-legacy');
        expect(harness.caches.delete).toHaveBeenCalledWith('word-quest-old-shell');
        expect(Array.from(harness.cacheNames).sort()).toEqual(['other-library', SW_CACHE_VERSION].sort());
        expect(harness.self.clients.claim).toHaveBeenCalledTimes(1);
    });

    test.each<[string, FakeRequestSpec]>([
        ['POST', { url: DEMO_URL, method: 'POST' }],
        ['PUT', { url: `${ORIGIN}/api/mission`, method: 'PUT' }],
        ['DeepSeek', { url: 'https://api.deepseek.com/chat/completions', destination: '' }],
        ['OpenRouter', { url: 'https://openrouter.ai/api/v1/chat/completions', destination: '' }],
        ['OpenAI', { url: 'https://api.openai.com/v1/responses', destination: '' }],
        ['Google', { url: 'https://generativelanguage.googleapis.com/v1beta/models', destination: '' }],
        ['/api/*', { url: `${ORIGIN}/api/mission` }],
        ['an apiKey query', { url: `${DEMO_URL}?apiKey=sk-live` }],
        ['a token query on a chunk', { url: `${ORIGIN}/_next/static/chunks/a.js?token=abc` }],
        ['an Authorization header', { url: DEMO_URL, authorized: true }],
        ['an Authorization header on a chunk', { url: `${ORIGIN}/_next/static/chunks/a.js`, destination: 'script', authorized: true }],
        ['a page outside the allowlist', { url: `${ORIGIN}/settings` }],
        ['a static path outside the allowlist', { url: `${ORIGIN}/grid.svg`, destination: 'image' }],
        ['an RSC prefetch of a document', { url: `${DEMO_URL}?_rsc=abc`, destination: '' }],
        ['a look-alike host', { url: 'https://word-quest.test.evil.example/demo' }]
    ])('fetch passes %s straight to the browser without touching Cache Storage', async (_label, spec) => {
        const harness = createHarness();

        const outcome = await fetchThrough(harness, spec);

        expect(outcome.handled).toBe(false);
        expect(harness.fetchMock).not.toHaveBeenCalled();
        expect(harness.caches.open).not.toHaveBeenCalled();
    });

    test('fetch serves immutable static assets cache-first and populates the cache from the network', async () => {
        const harness = createHarness();
        const chunk = `${ORIGIN}/_next/static/chunks/main-abc123.js`;
        const fresh = js('/* first */');
        harness.queue(chunk, fresh);

        const first = await fetchThrough(harness, { url: chunk, destination: 'script' });
        const second = await fetchThrough(harness, { url: chunk, destination: 'script' });

        expect(first.handled).toBe(true);
        expect(first.response).toBe(fresh);
        expect(harness.cache.put).toHaveBeenCalledTimes(1);
        const [storedKey, stored] = harness.cache.put.mock.calls[0] as [FakeRequestObject, FakeResponse];
        expect(storedKey.url).toBe(chunk);
        expect(stored).not.toBe(fresh);
        await expect(stored.text()).resolves.toBe('/* first */');
        expect(second.handled).toBe(true);
        expect(second.response?.text()).resolves.toBe('/* first */');
        expect(harness.fetchMock).toHaveBeenCalledTimes(1);
    });

    test('fetch never stores error responses, even for static assets', async () => {
        const harness = createHarness();
        const chunk = `${ORIGIN}/_next/static/chunks/missing.js`;
        harness.queue(chunk, js('/* 404 */', 404));

        const outcome = await fetchThrough(harness, { url: chunk, destination: 'script' });

        expect(outcome.response?.status).toBe(404);
        expect(harness.cache.put).not.toHaveBeenCalled();
        expect(harness.cache.match).toHaveBeenCalledWith(expect.objectContaining({ url: chunk }), { ignoreVary: true });
    });

    test('fetch never stores a response that carries an Authorization header', async () => {
        const harness = createHarness();
        const chunk = `${ORIGIN}/_next/static/chunks/private.js`;
        harness.queue(chunk, new FakeResponse('x', { headers: { authorization: 'Bearer x' } }));

        const outcome = await fetchThrough(harness, { url: chunk, destination: 'script' });

        expect(outcome.response?.headers.has('authorization')).toBe(true);
        expect(harness.cache.put).not.toHaveBeenCalled();
    });

    test('fetch serves documents network-first and refreshes the cached copy', async () => {
        const harness = createHarness();
        harness.queue(DEMO_URL, DEMO_HTML);
        await dispatch(harness, 'install');
        harness.cache.put.mockClear();
        harness.fetchMock.mockClear();
        const refreshed = html('<!-- refreshed -->');
        harness.queue(DEMO_URL, refreshed);

        const outcome = await fetchThrough(harness, { url: DEMO_URL });

        expect(outcome.response).toBe(refreshed);
        expect(harness.fetchMock).toHaveBeenCalledTimes(1);
        expect(harness.cache.put).toHaveBeenCalledTimes(1);
        const [storedKey, stored] = harness.cache.put.mock.calls[0] as [string, FakeResponse];
        expect(storedKey).toBe('/demo');
        await expect(stored.text()).resolves.toBe('<!-- refreshed -->');
    });

    test('fetch falls back to the cached page when offline, and to the cached /demo for a page that was never cached', async () => {
        const harness = createHarness();
        harness.queue(DEMO_URL, DEMO_HTML);
        // /project was unavailable at install time (a 404), so it has no cached copy of its own.
        harness.queue(PROJECT_URL, new FakeResponse('gone', { status: 404 }));
        await dispatch(harness, 'install');
        const offlineError = new TypeError('Failed to fetch');
        harness.fetchMock.mockRejectedValue(offlineError);
        const demoBody = await DEMO_HTML.text();

        const demo = await fetchThrough(harness, { url: `${DEMO_URL}?utm_source=poster` });
        expect(demo.handled).toBe(true);
        await expect(demo.response?.text()).resolves.toBe(demoBody);

        const project = await fetchThrough(harness, { url: PROJECT_URL });
        expect(project.handled).toBe(true);
        expect(project.response?.headers.get('content-type')).toContain('text/html');
        await expect(project.response?.text()).resolves.toBe(demoBody);
    });

    test('fetch never stores error or non-HTML document responses, and surfaces them untouched', async () => {
        const harness = createHarness();
        harness.queue(DEMO_URL, html('<!-- 500 -->', 500));

        const failing = await fetchThrough(harness, { url: DEMO_URL });
        expect(failing.response?.status).toBe(500);
        expect(harness.cache.put).not.toHaveBeenCalled();

        harness.queue(DEMO_URL, new FakeResponse('{"error":1}', { headers: { 'content-type': 'application/json' } }));
        const json = await fetchThrough(harness, { url: DEMO_URL });
        expect(json.response?.headers.get('content-type')).toBe('application/json');
        expect(harness.cache.put).not.toHaveBeenCalled();
    });

    test('a document that cannot be served anywhere still rejects instead of fabricating a page', async () => {
        const harness = createHarness();
        const offlineError = new TypeError('Failed to fetch');
        harness.fetchMock.mockRejectedValue(offlineError);

        const outcome = await fetchThrough(harness, { url: DEMO_URL });

        expect(outcome.handled).toBe(true);
        expect(outcome.error).toBe(offlineError);
        expect(outcome.response).toBeUndefined();
    });
});
