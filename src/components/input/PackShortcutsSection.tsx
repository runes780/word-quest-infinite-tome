'use client';

/**
 * Zero-AI shortcuts of the learner desk (extracted from `InputSection.tsx`, Pedagogy V2 / P14):
 * import a reviewed unit pack, play the built-in storybook chapters, open the Story Codex, and
 * the pack notice / error copy. Purely presentational; `InputSection` owns the hidden file input
 * ref and every launch path so the session rules stay in one place.
 */

import type { RefObject } from 'react';
import { BookMarked, FileUp, Package } from 'lucide-react';
import type { translations } from '@/lib/translations';
import { GOLDEN_UNIT_PACK } from '@/lib/data/goldenUnitPack';
import type { TomeLibraryProgress } from '@/lib/data/tomeLibraryProgress';
import type { ReviewedUnitPack } from '@/lib/data/unitPack';
import { StorybookShelf } from '../StorybookShelf';

interface PackShortcutsSectionProps {
    t: (typeof translations)['en'];
    language: 'en' | 'zh';
    packFileInputRef: RefObject<HTMLInputElement | null>;
    onImportPackFile: (file: File) => void;
    onLaunchPack: (pack: ReviewedUnitPack) => void;
    onOpenCodex: () => void;
    packNotice: string;
    packError: string;
    /** A pack that arrived through a `#wqpack=` share link (V4 / R02); offers it as a one-tap play shortcut. */
    sharedPack?: ReviewedUnitPack | null;
    /** Whole-book illumination state for the illustrated bookshelf (Living Tome V6.4). */
    libraryProgress?: TomeLibraryProgress | null;
    /** Opens a built-in chapter's Read My Tome dialog (Living Tome V6 closure); the shelf adds its secondary Read button when given. */
    onReadPack?: (pack: ReviewedUnitPack, trigger: HTMLElement) => void;
}

export function PackShortcutsSection({
    t,
    language,
    packFileInputRef,
    onImportPackFile,
    onLaunchPack,
    onOpenCodex,
    packNotice,
    packError,
    sharedPack = null,
    libraryProgress = null,
    onReadPack
}: PackShortcutsSectionProps) {
    return (
        <section
            className="mb-5 rounded-3xl border border-primary/15 bg-card/60 p-4 shadow-sm backdrop-blur-sm"
            aria-label={t.input.packShortcutsTitle}
            data-testid="pack-shortcuts"
        >
            <h2 className="text-xs font-black uppercase tracking-wide text-primary">{t.input.packShortcutsTitle}</h2>
            <div className="mt-2 flex flex-wrap gap-2">
                <button
                    type="button"
                    onClick={() => packFileInputRef.current?.click()}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-primary/40 bg-background/70 px-4 py-2 text-sm font-bold text-foreground hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    data-testid="import-unit-pack"
                >
                    <FileUp className="h-4 w-4" aria-hidden="true" />
                    {t.input.importUnitPack}
                </button>
                <button
                    type="button"
                    onClick={() => onLaunchPack(GOLDEN_UNIT_PACK)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm font-bold text-amber-700 hover:bg-amber-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2 dark:text-amber-300"
                    data-testid="play-golden-pack"
                >
                    <Package className="h-4 w-4" aria-hidden="true" />
                    {t.input.playGoldenPack}
                </button>
                <button
                    type="button"
                    onClick={() => void onOpenCodex()}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border-2 border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-sm font-bold text-emerald-700 hover:bg-emerald-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2 dark:text-emerald-300"
                    data-testid="open-story-codex"
                >
                    <BookMarked className="h-4 w-4" aria-hidden="true" />
                    {t.input.openStoryCodex}
                </button>
                <input
                    ref={packFileInputRef}
                    type="file"
                    accept=".wqpack.json,application/json"
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden="true"
                    data-testid="pack-file-input"
                    onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = '';
                        if (file) void onImportPackFile(file);
                    }}
                />
            </div>
            {/* P11: the later built-in chapters launch through the same zero-AI path as the Golden button above,
                so the shelf lives in this section and therefore stays on the desk in Kid Focus Mode too. */}
            <StorybookShelf t={t} language={language} onLaunch={onLaunchPack} libraryProgress={libraryProgress} onRead={onReadPack} />
            {/* V4 / R02: a pack that arrived through a share link is not on the shelf, so it gets its own
                one-tap play button right where the learner reads that it loaded. */}
            {sharedPack && (
                <button
                    type="button"
                    onClick={() => onLaunchPack(sharedPack)}
                    className="mt-2 inline-flex min-h-[44px] max-w-full items-center gap-2 rounded-xl border-2 border-sky-500/40 bg-sky-500/10 px-4 py-2 text-left text-sm font-bold text-sky-700 hover:bg-sky-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 dark:text-sky-300"
                    data-testid="play-shared-pack"
                >
                    <FileUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 break-words">{t.input.playSharedPack.replace('{title}', sharedPack.title)}</span>
                </button>
            )}
            <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{t.input.packImportPrivacy}</p>
            {packNotice && <p role="status" className="mt-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300" data-testid="pack-notice">{packNotice}</p>}
            {packError && <p role="alert" className="mt-2 text-sm font-semibold text-amber-700 dark:text-amber-300" data-testid="pack-error">{packError}</p>}
        </section>
    );
}
