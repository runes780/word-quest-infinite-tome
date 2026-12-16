'use client';

/**
 * `useOfflineReadiness` · Classroom Ecosystem V4 / R01.
 *
 * Reports whether this device can keep working when the classroom Wi-Fi drops, and registers the
 * offline-first service worker (`public/sw.js`) when it is safe to do so:
 * - only in a real browser (`navigator` + `serviceWorker` present), never during SSR;
 * - only in production builds unless a caller explicitly opts in, so `next dev` HMR and Jest/jsdom
 *   are never touched by a worker;
 * - every failure (insecure origin, blocked storage, a browser that refuses) degrades silently to
 *   the plain local-first state. Registration never throws and never fetches anything itself.
 *
 * The browser signals (`navigator.onLine`, the `online` / `offline` events, service-worker support)
 * are read through `useSyncExternalStore`: the server snapshot matches the server-rendered pill,
 * the client snapshot corrects it right after hydration without a mismatch warning, and a tablet
 * that boots offline is reported on the very first client render without any setState-in-effect.
 */

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { classifyOfflineReadiness, type OfflineReadinessStatus } from './pwaPolicy';

export const SERVICE_WORKER_PATH = '/sw.js';
export const SERVICE_WORKER_SCOPE = '/';

export interface UseOfflineReadinessOptions {
    /**
     * `true` always registers `/sw.js`, `false` never does, and `undefined` (the default) registers
     * it only when `NODE_ENV === 'production'`.
     */
    registerServiceWorker?: boolean;
}

export interface OfflineReadiness {
    isOnline: boolean;
    swSupported: boolean;
    swReady: boolean;
    status: OfflineReadinessStatus;
}

const noopSubscribe = () => () => undefined;

type ConnectivitySignal = 'unknown' | 'online' | 'offline';

/** `navigator.onLine` seeds the signal; a missing `navigator` (or an explicit `false`) never crashes. */
function readOnline(): boolean {
    return typeof navigator === 'undefined' || navigator.onLine !== false;
}

function readServiceWorkerSupport(): boolean {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return false;
    return typeof navigator.serviceWorker?.register === 'function';
}

export function useOfflineReadiness({ registerServiceWorker }: UseOfflineReadinessOptions = {}): OfflineReadiness {
    // Connectivity is an external store: seeded from `navigator.onLine`, then driven by the browser's
    // `online` / `offline` events, which are authoritative once one has arrived (some platforms deliver
    // the event before `navigator.onLine` flips). The signal lives in this hook instance, so two desks
    // never share stale state.
    const signal = useRef<ConnectivitySignal>('unknown');
    const subscribeToConnectivity = useCallback((callback: () => void) => {
        const update = (next: ConnectivitySignal) => {
            signal.current = next;
            callback();
        };
        const goOnline = () => update('online');
        const goOffline = () => update('offline');
        window.addEventListener('online', goOnline);
        window.addEventListener('offline', goOffline);
        return () => {
            window.removeEventListener('online', goOnline);
            window.removeEventListener('offline', goOffline);
        };
    }, []);
    const readConnectivity = useCallback(
        () => (signal.current === 'offline' ? false : signal.current === 'online' ? true : readOnline()),
        []
    );
    const isOnline = useSyncExternalStore(subscribeToConnectivity, readConnectivity, () => true);
    const swSupported = useSyncExternalStore(noopSubscribe, readServiceWorkerSupport, () => false);
    const [swReady, setSwReady] = useState(false);

    useEffect(() => {
        if (!swSupported) return undefined;
        if (!(registerServiceWorker ?? process.env.NODE_ENV === 'production')) return undefined;
        let cancelled = false;
        void activateOfflineServiceWorker(navigator.serviceWorker, () => {
            if (!cancelled) setSwReady(true);
        });
        return () => {
            cancelled = true;
        };
    }, [registerServiceWorker, swSupported]);

    const status = useMemo(
        () => classifyOfflineReadiness({ isOnline, swSupported, swReady }),
        [isOnline, swSupported, swReady]
    );

    return { isOnline, swSupported, swReady, status };
}

/**
 * Resolves once the worker that controls this origin is active: the page already has a controller,
 * the registration came back `active`, or a freshly installing worker reports `activated` through
 * `updatefound` → `statechange`. `setSwReady` is only ever called from these async callbacks.
 */
async function activateOfflineServiceWorker(container: ServiceWorkerContainer, markReady: () => void): Promise<void> {
    try {
        const registration = await container.register(SERVICE_WORKER_PATH, { scope: SERVICE_WORKER_SCOPE });
        if (container.controller || registration.active) markReady();

        const watch = (worker: ServiceWorker | null) => {
            if (!worker) return;
            if (worker.state === 'activated') markReady();
            worker.addEventListener('statechange', () => {
                if (worker.state === 'activated') markReady();
            });
        };
        registration.addEventListener('updatefound', () => watch(registration.installing));
        watch(registration.installing ?? registration.waiting);
    } catch {
        // Insecure origin, blocked storage, or a browser that refuses: the pill stays local-only.
    }
}
