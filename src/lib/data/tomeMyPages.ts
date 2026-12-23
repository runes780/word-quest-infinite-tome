import { getActiveSeatId, scopedSeatStorageKey, type LocalSeatId } from '@/lib/offline/seatProfiles';
import type { StoryChapterProgress } from './storyChapter';

/**
 * Living Tome Co-Authorship Store · V6.3 ("My Page · Page 6").
 *
 * Seymour Papert constructivism + Merrill Swain output hypothesis: after restoring pages of a
 * storybook chapter, the learner can inscribe 1–2 English sentences of their own using the
 * chapter's Word Sparks. Purely local, strictly seat-isolated, ungraded, never exported in
 * receipts or reports, and never sent to any AI provider.
 */

export const TOME_MY_PAGES_STORAGE_KEY = 'word-quest-tome-my-pages';
export const MAX_MY_PAGE_CHARS = 280;

const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const EMAIL_REGEX = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_REGEX = /(?:\+?\d[\d\s\-().]{7,}\d)/;

export interface MyStoryPageEntry {
    packId: string;
    text: string;
    updatedAt: number;
}

export type SaveMyStoryPageResult =
    | { ok: true; entry: MyStoryPageEntry }
    | { ok: false; reason: 'empty' | 'pii' | 'storage-error' };

export function containsPersonalContact(text: string): boolean {
    return EMAIL_REGEX.test(text) || PHONE_REGEX.test(text);
}

export function sanitizeMyPageText(raw: string): string {
    return raw
        .replace(CONTROL_CHARS_REGEX, ' ')
        .replace(/\r\n?/g, '\n')
        .replace(/[ \t]+/g, ' ')
        .trim()
        .slice(0, MAX_MY_PAGE_CHARS)
        .trimEnd();
}

/** Collects up to `limit` unique Word Sparks from the chapter's restored pages. */
export function collectChapterWordSparks(
    progress: StoryChapterProgress,
    limit = 6
): string[] {
    const seen = new Set<string>();
    const sparks: string[] = [];
    for (const entry of progress.pages) {
        if (!entry.restored) continue;
        for (const word of entry.page.highlightWords) {
            const clean = word.trim();
            const key = clean.toLowerCase();
            if (!clean || seen.has(key)) continue;
            seen.add(key);
            sparks.push(clean);
            if (sparks.length >= limit) return sparks;
        }
    }
    return sparks;
}

function readAllMyPages(seatId: LocalSeatId = getActiveSeatId()): Record<string, MyStoryPageEntry> {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return {};
    try {
        const raw = window.localStorage.getItem(scopedSeatStorageKey(TOME_MY_PAGES_STORAGE_KEY, seatId));
        if (!raw) return {};
        const parsed = JSON.parse(raw) as unknown;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
        return parsed as Record<string, MyStoryPageEntry>;
    } catch {
        return {};
    }
}

function writeAllMyPages(map: Record<string, MyStoryPageEntry>, seatId: LocalSeatId = getActiveSeatId()): boolean {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') return false;
    try {
        window.localStorage.setItem(
            scopedSeatStorageKey(TOME_MY_PAGES_STORAGE_KEY, seatId),
            JSON.stringify(map)
        );
        return true;
    } catch {
        return false;
    }
}

export function loadMyStoryPage(packId: string, seatId: LocalSeatId = getActiveSeatId()): MyStoryPageEntry | null {
    const all = readAllMyPages(seatId);
    const entry = all[packId];
    if (!entry || typeof entry.text !== 'string' || !entry.text.trim()) return null;
    return entry;
}

export function saveMyStoryPage(
    packId: string,
    rawText: string,
    seatId: LocalSeatId = getActiveSeatId(),
    now: number = Date.now()
): SaveMyStoryPageResult {
    const text = sanitizeMyPageText(rawText);
    if (!text) return { ok: false, reason: 'empty' };
    if (containsPersonalContact(text)) return { ok: false, reason: 'pii' };

    const all = readAllMyPages(seatId);
    const entry: MyStoryPageEntry = { packId, text, updatedAt: now };
    all[packId] = entry;
    if (!writeAllMyPages(all, seatId)) {
        return { ok: false, reason: 'storage-error' };
    }
    return { ok: true, entry };
}

export function clearMyStoryPage(packId: string, seatId: LocalSeatId = getActiveSeatId()): void {
    const all = readAllMyPages(seatId);
    if (!(packId in all)) return;
    delete all[packId];
    writeAllMyPages(all, seatId);
}
