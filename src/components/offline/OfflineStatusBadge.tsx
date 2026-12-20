'use client';

/**
 * Classroom Resilience Pill · Classroom Ecosystem V4 / R01.
 *
 * A compact, calm, bilingual status line for the learner desk that tells a teacher or family at a
 * glance whether this tablet can lose Wi-Fi without losing a lesson:
 * - `offline-active`  (device offline)        warm amber  "Offline · All 6 chapters & reviews still work"
 * - `offline-ready`   (online, worker active)  emerald     "Offline Ready · Local-first"
 * - `local-only`      (anything else)          slate       "Local-First · Zero cloud accounts"
 * It reports device state only. It never changes the AI boundary, never touches learning data, and
 * never competes with the desk's other live regions: the `role="status"` announcement exists only
 * while the device is offline, and it is filled one render after it mounts so a screen reader that
 * needs an existing live region still hears the "everything still works" reassurance.
 *
 * Accessibility: the three tone pairs hold WCAG AA (>= 7:1) in both themes (`OfflineStatusBadge.test.tsx`
 * computes the ratios), every text node carries a `lang`, and `max-w-full` + `min-w-0` + `flex-wrap`
 * keep the pill inside a 375px viewport.
 */

import { useEffect, useState } from 'react';
import { CloudOff, Laptop, ShieldCheck, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { OfflineReadinessStatus } from '@/lib/offline/pwaPolicy';
import { useOfflineReadiness, type UseOfflineReadinessOptions } from '@/lib/offline/useOfflineReadiness';

export const OFFLINE_STATUS_COPY: Record<'en' | 'zh', Record<OfflineReadinessStatus, string>> = {
    en: {
        'offline-active': 'Offline · All 6 chapters & reviews still work',
        'offline-ready': 'Offline Ready · Local-first',
        'local-only': 'Local-First · Zero cloud accounts'
    },
    zh: {
        'offline-active': '离线模式 · 6 章故事与复习照常可用',
        'offline-ready': '离线就绪 · 纯本地运行',
        'local-only': '纯本地优先 · 无需云端账号'
    }
} as const;

/** Light-theme ink on light-theme surface, then the dark-theme pair (`/15` tints over the dark page). */
export const OFFLINE_STATUS_TONE: Record<OfflineReadinessStatus, string> = {
    'offline-active':
        'border-amber-700/40 bg-amber-50 text-amber-900 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-amber-200',
    'offline-ready':
        'border-emerald-700/40 bg-emerald-50 text-emerald-900 dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-200',
    'local-only':
        'border-slate-300 bg-slate-100 text-slate-800 dark:border-slate-500/50 dark:bg-slate-500/15 dark:text-slate-200'
};

const OFFLINE_STATUS_ICON: Record<OfflineReadinessStatus, LucideIcon> = {
    'offline-active': CloudOff,
    'offline-ready': ShieldCheck,
    'local-only': Laptop
};

const htmlLanguage = (language: 'en' | 'zh') => (language === 'zh' ? 'zh-CN' : 'en');

interface OfflineStatusBadgeProps extends UseOfflineReadinessOptions {
    language: 'en' | 'zh';
}

export function OfflineStatusBadge({ language, registerServiceWorker }: OfflineStatusBadgeProps) {
    const { isOnline, swReady, status } = useOfflineReadiness({ registerServiceWorker });
    const primary = language;
    const other: 'en' | 'zh' = language === 'zh' ? 'en' : 'zh';
    const Icon = OFFLINE_STATUS_ICON[status];

    // Two-step announcement: the live region mounts empty in the render that flips to offline, then a
    // timer callback fills it on the next tick. Screen readers announce text that appears in an
    // existing live region far more reliably than a region inserted with its text already in it
    // (which matters on classroom iPads). Going back online clears it the same way. While online no
    // `role="status"` element exists at all.
    const [announcement, setAnnouncement] = useState('');
    useEffect(() => {
        const next = status === 'offline-active' ? OFFLINE_STATUS_COPY[primary]['offline-active'] : '';
        const timer = window.setTimeout(() => setAnnouncement(next), 0);
        return () => window.clearTimeout(timer);
    }, [status, primary]);

    return (
        <span
            data-testid="offline-status-badge"
            data-status={status}
            data-online={isOnline ? 'true' : 'false'}
            data-sw-ready={swReady ? 'true' : 'false'}
            title={`${OFFLINE_STATUS_COPY[primary][status]} · ${OFFLINE_STATUS_COPY[other][status]}`}
            className={cn(
                'inline-flex max-w-full min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 rounded-full border px-3 py-1.5 text-xs leading-snug shadow-sm',
                OFFLINE_STATUS_TONE[status]
            )}
        >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span lang={htmlLanguage(primary)} className="min-w-0 break-words font-bold">
                {OFFLINE_STATUS_COPY[primary][status]}
            </span>
            <span lang={htmlLanguage(other)} className="min-w-0 break-words font-semibold">
                {OFFLINE_STATUS_COPY[other][status]}
            </span>
            {status === 'offline-active' && (
                <span role="status" aria-atomic="true" className="sr-only" data-testid="offline-status-announcement">
                    {announcement}
                </span>
            )}
        </span>
    );
}
