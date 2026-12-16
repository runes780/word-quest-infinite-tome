'use client';

/**
 * Zero-Server Share Link & QR · Classroom Ecosystem V4 / R02.
 *
 * The Pack Studio's one-card way to hand a reviewed pack to a classroom: a `#wqpack=` share link
 * (`buildPackShareLink`) with a one-tap Copy button, and — when the link is short enough for a
 * classroom camera (`qrEligible`, ≤ 1,200 characters) — a crisp offline QR code drawn by
 * `PackQrCode`. Everything happens on the device: no server, no QR service, no account.
 *
 * Honesty rules, because a teacher projects this in front of a class:
 *  - a link too long for a reliable camera scan gets no QR code and a plain explanation that names
 *    the real character counts and points to Copy Share Link or the `.wqpack.json` download;
 *  - a pack whose content exceeds the 128 KB a link may carry is said to be too large for a link,
 *    and the Copy button is withheld (the receiver would refuse it);
 *  - a selection that is not yet a valid pack shows why, instead of a broken link;
 *  - the privacy note explains that the `#wqpack=` fragment stays in the address bar and never
 *    reaches a server, and holds lesson content only.
 *
 * Copying degrades gracefully: `navigator.clipboard.writeText` (secure contexts) → the legacy
 * `execCommand('copy')` on the selected link (a plain-http classroom LAN) → the link is selected
 * and the teacher is told the exact keystroke. Nothing here reads or stores learner data, so the
 * card is marked `data-export-private="true"` like the rest of the educator controls.
 *
 * Accessibility: the card is a labelled section with a ≥ 44px collapse toggle (`aria-expanded` /
 * `aria-controls`), the link is a labelled read-only field that selects itself on focus, the copy
 * result is a polite live region, every text node carries its language, and `min-w-0` / `max-w-full`
 * / `flex-wrap` keep the card inside a 375px viewport.
 */

import { useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ChevronDown, ChevronUp, Copy, Link2, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { translations } from '@/lib/translations';
import type { ReviewedUnitPack } from '@/lib/data/unitPack';
import { DEFAULT_SHARE_PATH, MAX_QR_SHARE_URL_CHARS, buildPackShareLink, describeShareSize, type PackShareLink } from '@/lib/data/packShareBundle';
import { renderQrSvgData } from '@/lib/offline/qrSvg';
import { PackQrCode, screenQrSizeClass } from './PackQrCode';

interface PackSharePanelProps {
    t: (typeof translations)['en'];
    language?: 'en' | 'zh';
    /** The reviewed pack to share, or `null` while the selection cannot form a valid pack. */
    pack: ReviewedUnitPack | null;
    /** Localized reason shown while `pack` is `null`; defaults to the generic "not ready" copy. */
    unavailableMessage?: string;
    /** Base URL for the link; defaults to `<origin>/demo`, or `/demo` during server rendering. */
    baseUrl?: string;
    /** Start collapsed; the header toggle stays visible either way. */
    defaultCollapsed?: boolean;
    className?: string;
}

type CopyState = 'idle' | 'copied' | 'manual' | 'failed';

/** Replaces `{placeholders}` and leaves unknown ones as written. */
function fill(template: string, values: Record<string, string>): string {
    return Object.entries(values).reduce((text, [key, value]) => text.replace(`{${key}}`, value), template);
}

const SECONDARY_TEXT = 'text-slate-600 dark:text-foreground/80';
const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2';

/** The origin never changes while a page is open, so there is nothing to subscribe to. */
const subscribeToNothing = () => () => undefined;
const readPageBase = () => `${window.location.origin}${DEFAULT_SHARE_PATH}`;
const readServerPageBase = () => DEFAULT_SHARE_PATH;

export function PackSharePanel({ t, language = 'en', pack, unavailableMessage, baseUrl, defaultCollapsed = false, className }: PackSharePanelProps) {
    const copy = t.educatorStudio.share;
    const isZh = language === 'zh';
    const headingId = useId();
    const bodyId = useId();
    const statusId = useId();
    const inputId = useId();
    const inputRef = useRef<HTMLInputElement | null>(null);
    const [collapsed, setCollapsed] = useState(defaultCollapsed);
    // The copy result is keyed to the link it belongs to, so a new selection shows no stale "copied".
    const [copyResult, setCopyResult] = useState<{ url: string; state: CopyState } | null>(null);
    // The absolute link depends on the page origin, which only exists in the browser. Reading it through
    // useSyncExternalStore keeps the server render and the first client render identical (`/demo`) and
    // upgrades to the real origin without a hydration mismatch or an extra effect.
    const pageBase = useSyncExternalStore(subscribeToNothing, readPageBase, readServerPageBase);

    const link = useMemo<PackShareLink | null>(() => {
        if (!pack) return null;
        try {
            return buildPackShareLink(pack, baseUrl ?? pageBase);
        } catch {
            return null;
        }
    }, [pack, baseUrl, pageBase]);

    const copyState: CopyState = link && copyResult && copyResult.url === link.url ? copyResult.state : 'idle';
    const recordCopy = (state: CopyState) => {
        if (link) setCopyResult({ url: link.url, state });
    };

    const handleCopy = async () => {
        if (!link || link.oversized) return;
        try {
            if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                await navigator.clipboard.writeText(link.url);
                recordCopy('copied');
                return;
            }
        } catch {
            // Insecure context or permission denied: fall through to the legacy path.
        }
        const input = inputRef.current;
        if (input) {
            input.focus();
            input.select();
        }
        let copied = false;
        try {
            copied = typeof document !== 'undefined' && typeof document.execCommand === 'function' && document.execCommand('copy');
        } catch {
            copied = false;
        }
        recordCopy(copied ? 'copied' : 'manual');
    };

    const statusText = copyState === 'copied'
        ? copy.copied
        : copyState === 'manual'
            ? copy.copyManual
            : copyState === 'failed'
                ? copy.copyFailed
                : '';
    const kindText = link
        ? fill(link.encoding === 'builtin' ? copy.builtinBadge : copy.customBadge, { size: describeShareSize(link.byteLength) })
        : '';
    const sizeText = link && pack ? fill(copy.sizeLine, { count: String(pack.items.length), size: describeShareSize(link.byteLength) }) : '';
    const qrLabel = link && pack ? fill(copy.qrLabel, { title: isZh && pack.titleZh ? pack.titleZh : pack.title }) : '';
    // A link over the camera limit gets no code at all; a dense but eligible one is drawn larger.
    const qr = useMemo(
        () => (link && link.qrEligible && !link.oversized ? renderQrSvgData(link.url) : null),
        [link]
    );
    const showQr = qr !== null;

    return (
        <section
            aria-labelledby={headingId}
            data-export-private="true"
            data-testid="pack-share-panel"
            data-encoding={link?.encoding ?? 'none'}
            data-qr-eligible={showQr ? 'true' : 'false'}
            className={cn('min-w-0 rounded-2xl border border-border p-3', className)}
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 id={headingId} className="inline-flex min-w-0 items-center gap-1.5 text-xs font-black uppercase tracking-wide text-primary">
                    <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span lang={isZh ? 'zh-CN' : 'en'}>{copy.title}</span>
                </h3>
                <button
                    type="button"
                    onClick={() => setCollapsed((previous) => !previous)}
                    aria-expanded={!collapsed}
                    aria-controls={collapsed ? undefined : bodyId}
                    data-testid="pack-share-toggle"
                    className={cn('inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-border bg-background/70 px-3 text-xs font-bold text-foreground hover:bg-secondary', FOCUS_RING)}
                >
                    {collapsed ? <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />}
                    <span lang={isZh ? 'zh-CN' : 'en'}>{collapsed ? copy.toggleShow : copy.toggleHide}</span>
                </button>
            </div>

            {!collapsed && (
                <div id={bodyId} className="mt-3 min-w-0 space-y-3">
                    {!pack || !link ? (
                        <p role="status" className={cn('text-sm font-semibold', SECONDARY_TEXT)} data-testid="pack-share-unavailable">
                            <span lang={isZh ? 'zh-CN' : 'en'}>{unavailableMessage ?? copy.notReady}</span>
                        </p>
                    ) : link.oversized ? (
                        <p
                            role="status"
                            className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-2 text-xs font-semibold leading-relaxed text-amber-800 dark:text-amber-200"
                            data-testid="pack-share-too-large"
                        >
                            <span lang={isZh ? 'zh-CN' : 'en'}>{fill(copy.tooLarge, { size: describeShareSize(link.byteLength) })}</span>
                        </p>
                    ) : (
                        <>
                            <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-stretch">
                                <label htmlFor={inputId} className="sr-only">{copy.linkLabel}</label>
                                <input
                                    ref={inputRef}
                                    id={inputId}
                                    type="text"
                                    readOnly
                                    value={link.url}
                                    spellCheck={false}
                                    autoComplete="off"
                                    onFocus={(event) => event.currentTarget.select()}
                                    data-testid="share-link-input"
                                    className="min-h-[44px] w-full min-w-0 flex-1 rounded-xl border border-border bg-background px-3 font-mono text-xs text-foreground"
                                />
                                <button
                                    type="button"
                                    onClick={() => void handleCopy()}
                                    data-testid="copy-share-link"
                                    className={cn('inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border-2 border-primary bg-primary px-4 py-2 text-sm font-black text-primary-foreground hover:bg-primary/90', FOCUS_RING)}
                                >
                                    <Copy className="h-4 w-4" aria-hidden="true" />
                                    <span lang={isZh ? 'zh-CN' : 'en'}>{copy.copy}</span>
                                </button>
                            </div>
                            <p
                                id={statusId}
                                role="status"
                                data-state={copyState}
                                data-testid="share-copy-status"
                                className={cn('min-h-[1.25rem] text-sm font-semibold leading-snug', copyState === 'idle' ? 'text-transparent' : 'text-emerald-700 dark:text-emerald-300')}
                            >
                                {statusText}
                            </p>
                            <p className={cn('text-xs font-semibold leading-relaxed', SECONDARY_TEXT)} data-testid="pack-share-kind">
                                <span lang={isZh ? 'zh-CN' : 'en'}>{kindText}</span>
                                {' · '}
                                <span lang={isZh ? 'zh-CN' : 'en'}>{sizeText}</span>
                            </p>
                            {showQr ? (
                                <figure className="flex min-w-0 flex-col items-start gap-3 sm:flex-row sm:items-center">
                                    {qr && <PackQrCode data={qr} label={qrLabel} className={cn('shrink-0', screenQrSizeClass(qr.version))} testId="pack-share-qr" />}
                                    <figcaption className={cn('min-w-0 text-xs leading-relaxed', SECONDARY_TEXT)}>
                                        <span lang={isZh ? 'zh-CN' : 'en'}>{copy.qrCaption}</span>
                                    </figcaption>
                                </figure>
                            ) : (
                                <p
                                    className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-2 text-xs font-semibold leading-relaxed text-amber-800 dark:text-amber-200"
                                    data-testid="pack-share-qr-omitted"
                                >
                                    <span lang={isZh ? 'zh-CN' : 'en'}>{fill(copy.qrOmitted, { length: String(link.url.length), max: String(MAX_QR_SHARE_URL_CHARS) })}</span>
                                </p>
                            )}
                        </>
                    )}

                    <p className={cn('text-xs leading-relaxed', SECONDARY_TEXT)} data-testid="pack-share-privacy">
                        <ShieldCheck className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden="true" />
                        <span lang={isZh ? 'zh-CN' : 'en'}>{copy.privacy}</span>
                    </p>
                </div>
            )}
        </section>
    );
}
