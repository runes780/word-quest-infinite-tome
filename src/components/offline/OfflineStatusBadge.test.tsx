import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { OfflineStatusBadge, OFFLINE_STATUS_COPY, OFFLINE_STATUS_TONE } from './OfflineStatusBadge';
import { useOfflineReadiness } from '@/lib/offline/useOfflineReadiness';
import type { OfflineReadinessStatus } from '@/lib/offline/pwaPolicy';

/**
 * Classroom Resilience Pill · Classroom Ecosystem V4 / R01.
 *
 * jsdom is always "online" and has no `serviceWorker`, so the desk under test defaults to
 * `local-only`. The shims below flip `navigator.onLine`, install a fake `navigator.serviceWorker`,
 * and let each test drive one of the three states through the real window events and the real
 * registration path, so the pill is tested as the learner desk will actually use it.
 */

// --- navigator shims -------------------------------------------------------------------------------

let browserOnline = true;

function setBrowserOnline(value: boolean) {
    browserOnline = value;
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => browserOnline });
}

function clearBrowserOnline() {
    delete (navigator as Partial<Navigator>).onLine;
}

type Listener = () => void;

interface ServiceWorkerShim {
    register: jest.Mock;
    registrationListeners: Record<string, Listener>;
    worker: { state: string; addEventListener: (type: string, listener: Listener) => void };
    workerListeners: Record<string, Listener>;
}

/** Installs a fake `navigator.serviceWorker` whose registration is already active or still installing. */
function installServiceWorker(options: { active?: boolean; reject?: Error } = {}): ServiceWorkerShim {
    const registrationListeners: Record<string, Listener> = {};
    const workerListeners: Record<string, Listener> = {};
    const worker = {
        state: options.active ? 'activated' : 'installing',
        addEventListener: (type: string, listener: Listener) => {
            workerListeners[type] = listener;
        }
    };
    const registration = {
        active: options.active ? worker : null,
        installing: options.active ? null : worker,
        waiting: null,
        addEventListener: (type: string, listener: Listener) => {
            registrationListeners[type] = listener;
        }
    };
    const register = jest.fn(async () => {
        if (options.reject) throw options.reject;
        return registration;
    });
    Object.defineProperty(navigator, 'serviceWorker', {
        configurable: true,
        value: { register, controller: options.active ? {} : null, addEventListener: jest.fn() }
    });
    return { register, registrationListeners, worker, workerListeners };
}

function removeServiceWorker() {
    delete (navigator as Partial<Navigator>).serviceWorker;
}

const STATUSES: readonly OfflineReadinessStatus[] = ['offline-active', 'offline-ready', 'local-only'];

/** Renders the pill into the requested status through the real signals (not props) and returns the badge. */
async function renderInStatus(status: OfflineReadinessStatus, language: 'en' | 'zh') {
    // Reset every signal first so consecutive calls in one test never inherit the previous state.
    removeServiceWorker();
    setBrowserOnline(status !== 'offline-active');
    if (status === 'offline-ready') installServiceWorker({ active: true });
    const view = render(<OfflineStatusBadge language={language} registerServiceWorker={status === 'offline-ready'} />);
    const badge = screen.getByTestId('offline-status-badge');
    await waitFor(() => expect(badge).toHaveAttribute('data-status', status));
    return { badge, view };
}

/** The visible bilingual line for a language (the screen-reader-only announcement repeats the primary copy). */
const visibleLine = (badge: HTMLElement, language: 'en' | 'zh'): HTMLElement => {
    const node = badge.querySelector<HTMLElement>(`[lang="${language === 'zh' ? 'zh-CN' : 'en'}"]`);
    expect(node).not.toBeNull();
    return node as HTMLElement;
};

// --- WCAG contrast helpers -------------------------------------------------------------------------

type Rgb = [number, number, number];

const hex = (value: string): Rgb => {
    const n = parseInt(value.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const luminance = ([r, g, b]: Rgb): number => {
    const [lr, lg, lb] = [r, g, b].map((channel) => {
        const s = channel / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
};

const contrast = (a: Rgb, b: Rgb): number => {
    const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (lighter + 0.05) / (darker + 0.05);
};

/** A Tailwind `/15` tint is the colour blended at 15% over whatever surface sits behind it. */
const tint = (color: Rgb, alpha: number, base: Rgb): Rgb =>
    color.map((channel, index) => Math.round(channel * alpha + base[index] * (1 - alpha))) as Rgb;

// Tailwind v4 default palette values used by the three tones.
const PALETTE = {
    'amber-50': '#fffbeb',
    'amber-900': '#78350f',
    'amber-500': '#f59e0b',
    'amber-200': '#fde68a',
    'emerald-50': '#ecfdf5',
    'emerald-900': '#064e3b',
    'emerald-500': '#10b981',
    'emerald-200': '#a7f3d0',
    'slate-100': '#f1f5f9',
    'slate-800': '#1e293b',
    'slate-500': '#64748b',
    'slate-200': '#e2e8f0'
} as const;

type PaletteColor = keyof typeof PALETTE;

/** `--background: 222 47% 11%` from `globals.css` (the page behind the pill in the dark theme). */
const DARK_PAGE: Rgb = hex('#0f172a');

const TONE_CONTRACT: Record<OfflineReadinessStatus, { light: [PaletteColor, PaletteColor]; dark: [PaletteColor, PaletteColor]; classes: string[] }> = {
    'offline-active': {
        light: ['amber-900', 'amber-50'],
        dark: ['amber-200', 'amber-500'],
        classes: ['bg-amber-50', 'text-amber-900', 'dark:bg-amber-500/15', 'dark:text-amber-200']
    },
    'offline-ready': {
        light: ['emerald-900', 'emerald-50'],
        dark: ['emerald-200', 'emerald-500'],
        classes: ['bg-emerald-50', 'text-emerald-900', 'dark:bg-emerald-500/15', 'dark:text-emerald-200']
    },
    'local-only': {
        light: ['slate-800', 'slate-100'],
        dark: ['slate-200', 'slate-500'],
        classes: ['bg-slate-100', 'text-slate-800', 'dark:bg-slate-500/15', 'dark:text-slate-200']
    }
};

// --- tests -----------------------------------------------------------------------------------------

describe('OfflineStatusBadge (Classroom Ecosystem V4 / R01)', () => {
    beforeEach(() => {
        setBrowserOnline(true);
    });

    afterEach(() => {
        removeServiceWorker();
        clearBrowserOnline();
    });

    describe('local-only: online without an active worker', () => {
        test('shows the plain local-first pill in English with the Chinese line beside it, and no live region', () => {
            render(<OfflineStatusBadge language="en" />);

            const badge = screen.getByTestId('offline-status-badge');
            expect(badge).toHaveAttribute('data-status', 'local-only');
            expect(badge).toHaveAttribute('data-online', 'true');
            expect(badge).toHaveAttribute('data-sw-ready', 'false');
            expect(within(badge).getByText(OFFLINE_STATUS_COPY.en['local-only'])).toHaveAttribute('lang', 'en');
            expect(within(badge).getByText(OFFLINE_STATUS_COPY.zh['local-only'])).toHaveAttribute('lang', 'zh-CN');
            expect(badge).toHaveTextContent('Local-First · Zero cloud accounts');
            expect(badge).toHaveTextContent('纯本地优先 · 无需云端账号');
            // Never a competing always-mounted live region while the device is online.
            expect(within(badge).queryByRole('status')).toBeNull();
            expect(screen.queryByRole('status')).toBeNull();
            expect(badge).toHaveAttribute('title', 'Local-First · Zero cloud accounts · 纯本地优先 · 无需云端账号');
            for (const token of OFFLINE_STATUS_TONE['local-only'].split(' ')) expect(badge).toHaveClass(token);
        });

        test('never registers the service worker outside a production build unless a caller opts in', () => {
            const shim = installServiceWorker({ active: true });

            render(<OfflineStatusBadge language="en" />);

            expect(shim.register).not.toHaveBeenCalled();
            expect(screen.getByTestId('offline-status-badge')).toHaveAttribute('data-status', 'local-only');
        });

        test('never registers when explicitly disabled, even with an active worker available', () => {
            const shim = installServiceWorker({ active: true });

            render(<OfflineStatusBadge language="en" registerServiceWorker={false} />);

            expect(shim.register).not.toHaveBeenCalled();
            expect(screen.getByTestId('offline-status-badge')).toHaveAttribute('data-status', 'local-only');
        });
    });

    describe('offline-ready: online with an active worker', () => {
        test('registers /sw.js at the root scope and shows the calm emerald pill without a live region', async () => {
            const shim = installServiceWorker({ active: true });

            render(<OfflineStatusBadge language="en" registerServiceWorker />);

            const badge = await screen.findByTestId('offline-status-badge');
            await waitFor(() => expect(badge).toHaveAttribute('data-status', 'offline-ready'));
            expect(shim.register).toHaveBeenCalledWith('/sw.js', { scope: '/' });
            expect(badge).toHaveAttribute('data-online', 'true');
            expect(badge).toHaveAttribute('data-sw-ready', 'true');
            expect(badge).toHaveTextContent('Offline Ready · Local-first');
            expect(badge).toHaveTextContent('离线就绪 · 纯本地运行');
            expect(within(badge).queryByRole('status')).toBeNull();
            expect(screen.queryByRole('status')).toBeNull();
            for (const token of OFFLINE_STATUS_TONE['offline-ready'].split(' ')) expect(badge).toHaveClass(token);
        });

        test('turns offline-ready once a freshly installing worker reports that it activated', async () => {
            const shim = installServiceWorker();

            render(<OfflineStatusBadge language="en" registerServiceWorker />);

            const badge = await screen.findByTestId('offline-status-badge');
            await waitFor(() => expect(shim.register).toHaveBeenCalled());
            expect(badge).toHaveAttribute('data-status', 'local-only');

            act(() => {
                shim.registrationListeners.updatefound();
            });
            expect(badge).toHaveAttribute('data-status', 'local-only');

            act(() => {
                shim.worker.state = 'activated';
                shim.workerListeners.statechange();
            });
            expect(badge).toHaveAttribute('data-status', 'offline-ready');
            expect(badge).toHaveAttribute('data-sw-ready', 'true');
        });

        test('a registration that fails never takes the desk down: the pill simply stays local-only', async () => {
            const shim = installServiceWorker({ reject: new Error('The operation is insecure.') });

            render(<OfflineStatusBadge language="en" registerServiceWorker />);

            await waitFor(() => expect(shim.register).toHaveBeenCalled());
            const badge = screen.getByTestId('offline-status-badge');
            // Give the rejected registration a tick to settle before asserting nothing changed.
            await act(async () => {
                await Promise.resolve();
            });
            expect(badge).toHaveAttribute('data-status', 'local-only');
            expect(badge).toHaveAttribute('data-sw-ready', 'false');
        });

        test('a browser without serviceWorker support never throws, even when asked to register', () => {
            removeServiceWorker();

            render(<OfflineStatusBadge language="en" registerServiceWorker />);

            expect(screen.getByTestId('offline-status-badge')).toHaveAttribute('data-status', 'local-only');
        });
    });

    describe('offline-active: the device is offline', () => {
        test('a device that boots offline shows the warm amber reassurance and announces it exactly once', async () => {
            setBrowserOnline(false);

            render(<OfflineStatusBadge language="en" />);

            const badge = screen.getByTestId('offline-status-badge');
            await waitFor(() => expect(badge).toHaveAttribute('data-status', 'offline-active'));
            expect(badge).toHaveAttribute('data-online', 'false');
            expect(badge).toHaveTextContent('Offline · All 6 chapters & reviews still work');
            expect(badge).toHaveTextContent('离线模式 · 6 章故事与复习照常可用');
            for (const token of OFFLINE_STATUS_TONE['offline-active'].split(' ')) expect(badge).toHaveClass(token);

            // The live region exists only now, is screen-reader-only, and is filled after it mounts.
            const announcement = within(badge).getByRole('status');
            expect(announcement).toHaveClass('sr-only');
            expect(announcement).toHaveAttribute('aria-atomic', 'true');
            await waitFor(() => expect(announcement).toHaveTextContent('Offline · All 6 chapters & reviews still work'));
            expect(within(badge).getAllByRole('status')).toHaveLength(1);

            // Calm copy: no alarm, no blame, no judgement.
            expect(badge).not.toHaveTextContent(/fail|error|lost|no connection|disconnect|retry|problem/i);
        });

        test('reacts to the window going offline and back online, with the live region appearing only while offline', () => {
            render(<OfflineStatusBadge language="en" />);

            const badge = screen.getByTestId('offline-status-badge');
            expect(badge).toHaveAttribute('data-status', 'local-only');
            expect(within(badge).queryByRole('status')).toBeNull();

            fireEvent(window, new Event('offline'));
            expect(badge).toHaveAttribute('data-status', 'offline-active');
            expect(badge).toHaveAttribute('data-online', 'false');
            expect(badge).toHaveTextContent('Offline · All 6 chapters & reviews still work');
            expect(within(badge).getByRole('status')).toBeInTheDocument();

            fireEvent(window, new Event('online'));
            expect(badge).toHaveAttribute('data-status', 'local-only');
            expect(badge).toHaveAttribute('data-online', 'true');
            expect(badge).toHaveTextContent('Local-First · Zero cloud accounts');
            expect(within(badge).queryByRole('status')).toBeNull();
        });

        test('being offline outranks an active worker: the amber pill replaces the emerald one', async () => {
            installServiceWorker({ active: true });
            render(<OfflineStatusBadge language="en" registerServiceWorker />);
            const badge = await screen.findByTestId('offline-status-badge');
            await waitFor(() => expect(badge).toHaveAttribute('data-status', 'offline-ready'));

            fireEvent(window, new Event('offline'));

            expect(badge).toHaveAttribute('data-status', 'offline-active');
            expect(within(badge).getByRole('status')).toBeInTheDocument();
            expect(badge).not.toHaveTextContent('Offline Ready');
        });
    });

    describe('bilingual parity', () => {
        test.each(STATUSES)('%s: the Chinese desk leads with the Chinese line and keeps English beside it', async (status) => {
            const { badge } = await renderInStatus(status, 'zh');

            expect(badge).toHaveAttribute('data-status', status);
            expect(visibleLine(badge, 'zh')).toHaveTextContent(OFFLINE_STATUS_COPY.zh[status]);
            expect(visibleLine(badge, 'zh')).toHaveClass('font-bold');
            expect(visibleLine(badge, 'en')).toHaveTextContent(OFFLINE_STATUS_COPY.en[status]);
            expect(visibleLine(badge, 'en')).toHaveClass('font-semibold');
            expect(badge).toHaveAttribute('title', `${OFFLINE_STATUS_COPY.zh[status]} · ${OFFLINE_STATUS_COPY.en[status]}`);
            if (status === 'offline-active') {
                await waitFor(() => expect(within(badge).getByRole('status')).toHaveTextContent(OFFLINE_STATUS_COPY.zh['offline-active']));
            } else {
                expect(within(badge).queryByRole('status')).toBeNull();
            }
        });

        test.each(STATUSES)('%s: the English desk leads with the English line and keeps Chinese beside it', async (status) => {
            const { badge } = await renderInStatus(status, 'en');

            expect(visibleLine(badge, 'en')).toHaveTextContent(OFFLINE_STATUS_COPY.en[status]);
            expect(visibleLine(badge, 'en')).toHaveClass('font-bold');
            expect(visibleLine(badge, 'zh')).toHaveTextContent(OFFLINE_STATUS_COPY.zh[status]);
            expect(visibleLine(badge, 'zh')).toHaveClass('font-semibold');
        });

        test('the copy names all three states exactly as the spec does', () => {
            expect(OFFLINE_STATUS_COPY.en).toEqual({
                'offline-active': 'Offline · All 6 chapters & reviews still work',
                'offline-ready': 'Offline Ready · Local-first',
                'local-only': 'Local-First · Zero cloud accounts'
            });
            expect(OFFLINE_STATUS_COPY.zh).toEqual({
                'offline-active': '离线模式 · 6 章故事与复习照常可用',
                'offline-ready': '离线就绪 · 纯本地运行',
                'local-only': '纯本地优先 · 无需云端账号'
            });
        });
    });

    describe('server rendering and unsafe environments', () => {
        test('renders on the server as the plain local-first pill with no live region and no browser access', () => {
            const html = renderToString(<OfflineStatusBadge language="zh" registerServiceWorker />);

            expect(html).toContain('data-testid="offline-status-badge"');
            expect(html).toContain('data-status="local-only"');
            expect(html).toContain('data-online="true"');
            expect(html).toContain(OFFLINE_STATUS_COPY.zh['local-only']);
            expect(html).not.toContain('role="status"');
        });
    });

    describe('useOfflineReadiness', () => {
        test('returns the full readiness shape and follows navigator.onLine and window events', () => {
            const { result } = renderHook(() => useOfflineReadiness());
            expect(result.current).toEqual({ isOnline: true, swSupported: false, swReady: false, status: 'local-only' });

            act(() => {
                setBrowserOnline(false);
                fireEvent(window, new Event('offline'));
            });
            expect(result.current).toEqual({ isOnline: false, swSupported: false, swReady: false, status: 'offline-active' });

            act(() => {
                setBrowserOnline(true);
                fireEvent(window, new Event('online'));
            });
            expect(result.current).toEqual({ isOnline: true, swSupported: false, swReady: false, status: 'local-only' });
        });

        test('reads navigator.onLine on mount, so a device that boots offline is reported without waiting for an event', () => {
            setBrowserOnline(false);
            const { result } = renderHook(() => useOfflineReadiness());
            expect(result.current).toEqual({ isOnline: false, swSupported: false, swReady: false, status: 'offline-active' });
        });

        test('trusts the offline event even while navigator.onLine still reports online (lagging platforms)', () => {
            // `navigator.onLine` is left `true`; only the browser event arrives.
            const { result } = renderHook(() => useOfflineReadiness());
            expect(result.current.isOnline).toBe(true);

            act(() => {
                fireEvent(window, new Event('offline'));
            });
            expect(result.current).toEqual({ isOnline: false, swSupported: false, swReady: false, status: 'offline-active' });

            act(() => {
                fireEvent(window, new Event('online'));
            });
            expect(result.current).toEqual({ isOnline: true, swSupported: false, swReady: false, status: 'local-only' });
        });

        test('reports support when the browser exposes serviceWorker, and readiness only once a worker activates', async () => {
            const shim = installServiceWorker();
            const { result } = renderHook(() => useOfflineReadiness({ registerServiceWorker: true }));

            await waitFor(() => expect(shim.register).toHaveBeenCalledWith('/sw.js', { scope: '/' }));
            expect(result.current).toEqual({ isOnline: true, swSupported: true, swReady: false, status: 'local-only' });

            act(() => {
                shim.registrationListeners.updatefound();
            });
            expect(result.current.swReady).toBe(false);

            act(() => {
                shim.worker.state = 'activated';
                shim.workerListeners.statechange();
            });
            expect(result.current).toEqual({ isOnline: true, swSupported: true, swReady: true, status: 'offline-ready' });
        });

        test('an already-active registration is ready as soon as register() resolves', async () => {
            installServiceWorker({ active: true });
            const { result } = renderHook(() => useOfflineReadiness({ registerServiceWorker: true }));

            await waitFor(() => expect(result.current).toEqual({ isOnline: true, swSupported: true, swReady: true, status: 'offline-ready' }));
        });

        test('stops listening after unmount without throwing', () => {
            const { unmount } = renderHook(() => useOfflineReadiness());
            unmount();
            expect(() => {
                fireEvent(window, new Event('offline'));
                fireEvent(window, new Event('online'));
            }).not.toThrow();
        });
    });

    describe('WCAG AA contrast and layout contract', () => {
        test.each(STATUSES)('%s: ink holds at least 4.5:1 on its surface in both the light and the dark theme', (status) => {
            const contract = TONE_CONTRACT[status];
            const toneClasses = OFFLINE_STATUS_TONE[status].split(' ');
            for (const token of contract.classes) expect(toneClasses).toContain(token);

            const [lightInk, lightSurface] = contract.light;
            const [darkInk, darkTint] = contract.dark;
            expect(contrast(hex(PALETTE[lightInk]), hex(PALETTE[lightSurface]))).toBeGreaterThanOrEqual(4.5);
            expect(contrast(hex(PALETTE[darkInk]), tint(hex(PALETTE[darkTint]), 0.15, DARK_PAGE))).toBeGreaterThanOrEqual(4.5);
        });

        test('every tone carries an explicit dark pair, so neither theme falls back to the other', () => {
            for (const status of STATUSES) {
                const toneClasses = OFFLINE_STATUS_TONE[status].split(' ');
                expect(toneClasses.some((token) => token.startsWith('dark:bg-'))).toBe(true);
                expect(toneClasses.some((token) => token.startsWith('dark:text-'))).toBe(true);
            }
        });

        test('wraps inside a 375px viewport: full-width cap, shrinkable children, and breakable text', async () => {
            for (const status of STATUSES) {
                const { badge, view } = await renderInStatus(status, 'zh');
                for (const token of ['inline-flex', 'max-w-full', 'min-w-0', 'flex-wrap', 'rounded-full']) {
                    expect(badge).toHaveClass(token);
                }
                // The two visible bilingual lines (the screen-reader-only announcement is not a [lang] node).
                const textNodes = Array.from(badge.querySelectorAll<HTMLElement>('[lang]'));
                expect(textNodes).toHaveLength(2);
                for (const node of textNodes) {
                    expect(node).toHaveTextContent(/·/);
                    expect(node).toHaveClass('break-words');
                    expect(node).toHaveClass('min-w-0');
                }
                const icon = badge.querySelector('svg');
                expect(icon).not.toBeNull();
                expect(icon).toHaveAttribute('aria-hidden', 'true');
                expect(icon).toHaveClass('shrink-0');
                view.unmount();
            }
        });
    });
});
