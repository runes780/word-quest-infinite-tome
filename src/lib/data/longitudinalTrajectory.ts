import type { LearningEvent } from '@/db/db';
import { LOCAL_SEAT_PROFILES } from '@/lib/offline/seatProfiles';
import { GREMLINS, getGremlin, gremlinForCauseTag, gremlinForObjective, gremlinName, type GremlinId } from './gremlins';
import { objectiveTitle, type LearningObjectiveId } from './learningObjectives';
import { COACHING_FALLBACK_ORDER, COACHING_NOTE_COPY, coachingScriptView, getCoachingScript, type EducatorCoachingScript } from './educatorCoachingScripts';
import { isQualifyingAnswerEvent, isRepairSuccessEvent } from './storyCodex';

/**
 * Longitudinal 4-Week Mastery Trajectory · Classroom Ecosystem V4 / R07.
 *
 * Guardians and teachers already get a single-window snapshot (Adult Three Questions) and raw
 * counts across tabs. This module answers a different question: **how did the learning habits
 * move over four consecutive weeks?** Are strategy tools fading into independent recall, are the
 * 24h → 7d Memory Echoes holding steady, and which Misconception Gremlins quieted down?
 *
 * Invariants (the same discipline as `strategyAnalytics.ts`):
 *  - Pure and deterministic: no React, no Dexie runtime, no DOM. `LearningEvent` is a type-only
 *    import, the input is never mutated, and events may arrive in any order.
 *  - Evidence-bounded: only `isQualifyingAnswerEvent` rows count, so unreviewed / `no-credit` /
 *    practice-only rows never inflate a week; a share is `null` (never a number) below
 *    `TRAJECTORY_PRIVACY_FLOOR` attempts, and the trend reads as `insufficient` until at least two
 *    weeks are readable.
 *  - Counts only: nothing here carries question text, answers, learner identity, or a timestamp
 *    more precise than a `YYYY-MM-DD` (UTC) week boundary. The Family Learning Note built from a
 *    digest is therefore printable without a single student field on it.
 *  - Support evidence, never an assessment judgement: nothing here feeds mastery, rewards, FSRS,
 *    review scheduling, classroom receipts, or any AI provider.
 */

export const DAY_MS = 24 * 60 * 60 * 1000;
export const WEEK_MS = 7 * DAY_MS;
export const TRAJECTORY_WEEK_COUNT = 4;
/** The whole trajectory covers this many milliseconds ending at `now` (28 days). */
export const TRAJECTORY_WINDOW_MS = WEEK_MS * TRAJECTORY_WEEK_COUNT;
/** A weekly share built from fewer than this many attempts is hidden (noisy, and privacy-protective). */
export const TRAJECTORY_PRIVACY_FLOOR = 3;
/** Smallest earliest → latest change in independent share that counts as a direction (8 points). */
export const INDEPENDENCE_TREND_DELTA = 0.08;
/** Tolerates binary floating-point noise on ratios that land exactly on the delta (e.g. 0.60 → 0.68). */
const DELTA_EPSILON = 1e-9;

export type TrajectoryWeekIndex = 1 | 2 | 3 | 4;
export type IndependenceTrend = 'rising' | 'steady' | 'more-support' | 'insufficient';
export type GremlinTimelineStatus = 'quieting' | 'active' | 'emerging';
export type GentleHomeSuggestionKind = 'keep-echoes' | 'build-independence' | 'try-bridge' | 'start-calm';
export type TrajectoryLanguage = 'en' | 'zh';

export interface WeeklyTrajectoryBucket {
    /** 1 = oldest week (28..21 days ago), 4 = most recent 7 days. */
    weekIndex: TrajectoryWeekIndex;
    /** `YYYY-MM-DD` (UTC) of the (exclusive) start of the week. */
    startDateKey: string;
    /** `YYYY-MM-DD` (UTC) of the (inclusive) end of the week. */
    endDateKey: string;
    qualifyingAttempts: number;
    /** Attempted without a clue or tool (`independent`, `delayed-independent`, `transfer-independent`), whatever the outcome. */
    independentCount: number;
    /** Attempted with a clue, scaffold, or instruction (`supported`). */
    supportedCount: number;
    /** `independentCount / qualifyingAttempts`, or `null` below `TRAJECTORY_PRIVACY_FLOOR` attempts. */
    independentShare: number | null;
    delayedDay1Correct: number;
    delayedDay1Attempts: number;
    delayedDay7Correct: number;
    delayedDay7Attempts: number;
    transferCorrect: number;
    transferAttempts: number;
    repairCompletions: number;
    /** The Gremlin behind the most `wrong` answers this week (ties resolve in registry order), or `null`. */
    topGremlinId: GremlinId | null;
}

export interface RetentionStability {
    day1Correct: number;
    day1Attempts: number;
    day7Correct: number;
    day7Attempts: number;
    transferCorrect: number;
    transferAttempts: number;
}

export interface GremlinTimelineEntry {
    gremlinId: GremlinId;
    /** Slips in weeks 1–2. */
    earlierSlips: number;
    /** Slips in weeks 3–4. */
    recentSlips: number;
    status: GremlinTimelineStatus;
}

export interface GentleHomeSuggestion {
    kind: GentleHomeSuggestionKind;
    objectiveId?: LearningObjectiveId;
    gremlinId?: GremlinId;
}

export interface LongitudinalTrajectoryDigest {
    /** Always exactly four buckets, oldest → newest. */
    weeks: WeeklyTrajectoryBucket[];
    /** How many of the four weeks had at least one qualifying attempt. */
    activeWeeks: number;
    totalQualifyingAttempts: number;
    independenceTrend: IndependenceTrend;
    /** Memory Echo and fresh-context recall counts over the whole 28-day window. */
    retentionStability: RetentionStability;
    /** Gremlins with at least one slip, sorted by total slips (desc), then recent slips (desc), then registry order. */
    gremlinTimeline: GremlinTimelineEntry[];
    gentleHomeSuggestion: GentleHomeSuggestion;
}

const INDEPENDENT_STRENGTHS: ReadonlySet<string> = new Set(['independent', 'delayed-independent', 'transfer-independent']);
const ECHO_STAGES: ReadonlySet<string> = new Set(['day-1', 'day-7']);

/** `YYYY-MM-DD` of a timestamp in UTC. Week boundaries are reported in UTC so a printed note never leaks a local clock. */
export function trajectoryDateKey(timestamp: number): string {
    return new Date(timestamp).toISOString().slice(0, 10);
}

/** `Array.isArray` narrows a `readonly T[]` to an `any[]` intersection, so this guard keeps the element type precise. */
function isLearningEventList(value: unknown): value is readonly LearningEvent[] {
    return Array.isArray(value);
}

/** Chronological (oldest first). Ties keep the caller's relative order unless both rows carry a local Dexie id. */
function compareChronologically(a: LearningEvent, b: LearningEvent): number {
    if (a.timestamp !== b.timestamp) return a.timestamp < b.timestamp ? -1 : 1;
    const aId = typeof a.id === 'number' ? a.id : null;
    const bId = typeof b.id === 'number' ? b.id : null;
    if (aId !== null && bId !== null && aId !== bId) return aId < bId ? -1 : 1;
    return 0;
}

function emptyBucket(weekIndex: TrajectoryWeekIndex, now: number): WeeklyTrajectoryBucket {
    const end = now - (TRAJECTORY_WEEK_COUNT - weekIndex) * WEEK_MS;
    const start = end - WEEK_MS;
    return {
        weekIndex,
        startDateKey: trajectoryDateKey(start),
        endDateKey: trajectoryDateKey(end),
        qualifyingAttempts: 0,
        independentCount: 0,
        supportedCount: 0,
        independentShare: null,
        delayedDay1Correct: 0,
        delayedDay1Attempts: 0,
        delayedDay7Correct: 0,
        delayedDay7Attempts: 0,
        transferCorrect: 0,
        transferAttempts: 0,
        repairCompletions: 0,
        topGremlinId: null
    };
}

/**
 * Which of the four rolling weeks a timestamp falls in. Weeks are half-open `(start, end]` on
 * the timeline, so every instant belongs to exactly one week: week 4 is `(now − 7d, now]`,
 * week 1 is `(now − 28d, now − 21d]`. Anything 28 days old or older, or dated in the future
 * (clock skew), is outside the window and returns `0`.
 */
export function trajectoryWeekIndexFor(timestamp: number, now: number): 0 | TrajectoryWeekIndex {
    const age = now - timestamp;
    if (!Number.isFinite(age) || age < 0 || age >= TRAJECTORY_WINDOW_MS) return 0;
    return (TRAJECTORY_WEEK_COUNT - Math.floor(age / WEEK_MS)) as TrajectoryWeekIndex;
}

function bump<K extends string>(counter: Map<K, number>, key: K): void {
    counter.set(key, (counter.get(key) ?? 0) + 1);
}

/** The key with the highest count; ties resolve to the earliest first appearance (maps iterate in insertion order). */
function pickTop<K extends string>(counter: Map<K, number>): K | undefined {
    let best: { id: K; count: number } | undefined;
    counter.forEach((count, id) => {
        if (count > 0 && (!best || count > best.count)) best = { id, count };
    });
    return best?.id;
}

function statusFor(earlierSlips: number, recentSlips: number): GremlinTimelineStatus {
    if (earlierSlips === 0) return 'emerging';
    if (recentSlips < earlierSlips) return 'quieting';
    return 'active';
}

/**
 * Derives the four-week trajectory from raw learning events. Pure and total: `null`, `undefined`
 * and non-array input yield an all-zero digest with a `start-calm` suggestion, and the caller's
 * array is never mutated (`.filter` copies before the sort).
 */
export function deriveLongitudinalTrajectory(
    events: readonly LearningEvent[] | null | undefined,
    now = Date.now()
): LongitudinalTrajectoryDigest {
    const reference = Number.isFinite(now) ? now : Date.now();
    const weeks: WeeklyTrajectoryBucket[] = [];
    for (let weekIndex = 1; weekIndex <= TRAJECTORY_WEEK_COUNT; weekIndex += 1) {
        weeks.push(emptyBucket(weekIndex as TrajectoryWeekIndex, reference));
    }

    // Slips per Gremlin and per week, in registry order (so ties resolve deterministically).
    const slipsByGremlin = new Map<GremlinId, number[]>();
    const supportedByObjective = new Map<LearningObjectiveId, number>();
    const independentByObjective = new Map<LearningObjectiveId, number>();
    const day1CorrectByObjective = new Map<LearningObjectiveId, number>();
    const echoAttemptsByObjective = new Map<LearningObjectiveId, number>();

    const answers = (isLearningEventList(events) ? events : [])
        .filter((event) => isQualifyingAnswerEvent(event))
        .sort(compareChronologically);

    for (const event of answers) {
        const weekIndex = trajectoryWeekIndexFor(event.timestamp, reference);
        if (weekIndex === 0) continue;
        const bucket = weeks[weekIndex - 1];
        const strength = event.evidenceStrength as string;
        // Unknown objective ids are kept as `undefined`: the maps are keyed by the catalog id type.
        const objectiveId = typeof event.learningObjectiveId === 'string' ? event.learningObjectiveId as LearningObjectiveId : undefined;
        const correct = event.result === 'correct';

        bucket.qualifyingAttempts += 1;

        if (INDEPENDENT_STRENGTHS.has(strength)) {
            bucket.independentCount += 1;
            if (objectiveId) bump(independentByObjective, objectiveId);
            // A Memory Echo counts only as an unaided `delayed-independent` recall with a known stage;
            // a hinted echo is `supported` evidence, and an unstaged one cannot be split 24h / 7d.
            if (strength === 'delayed-independent' && typeof event.probeStage === 'string' && ECHO_STAGES.has(event.probeStage)) {
                if (event.probeStage === 'day-1') {
                    bucket.delayedDay1Attempts += 1;
                    if (correct) {
                        bucket.delayedDay1Correct += 1;
                        if (objectiveId) bump(day1CorrectByObjective, objectiveId);
                    }
                } else {
                    bucket.delayedDay7Attempts += 1;
                    if (correct) bucket.delayedDay7Correct += 1;
                }
                if (objectiveId) bump(echoAttemptsByObjective, objectiveId);
            } else if (strength === 'transfer-independent') {
                // Fresh-context transfer follows the evidence contract: only a reviewed, new-context, no-hint attempt counts.
                bucket.transferAttempts += 1;
                if (correct) bucket.transferCorrect += 1;
            }
        } else if (strength === 'supported') {
            bucket.supportedCount += 1;
            if (objectiveId) bump(supportedByObjective, objectiveId);
        }

        if (isRepairSuccessEvent(event)) bucket.repairCompletions += 1;

        if (event.result === 'wrong') {
            const gremlin = gremlinForCauseTag(event.causeTag) ?? (objectiveId ? gremlinForObjective(objectiveId) : undefined);
            if (gremlin) {
                const perWeek = slipsByGremlin.get(gremlin.id) ?? [0, 0, 0, 0];
                perWeek[weekIndex - 1] += 1;
                slipsByGremlin.set(gremlin.id, perWeek);
            }
        }
    }

    for (const bucket of weeks) {
        bucket.independentShare = bucket.qualifyingAttempts >= TRAJECTORY_PRIVACY_FLOOR
            ? bucket.independentCount / bucket.qualifyingAttempts
            : null;
        let top: GremlinId | null = null;
        let topCount = 0;
        for (const gremlin of GREMLINS) {
            const count = slipsByGremlin.get(gremlin.id)?.[bucket.weekIndex - 1] ?? 0;
            if (count > topCount) {
                top = gremlin.id;
                topCount = count;
            }
        }
        bucket.topGremlinId = top;
    }

    const activeWeeks = weeks.filter((bucket) => bucket.qualifyingAttempts > 0).length;
    const totalQualifyingAttempts = weeks.reduce((sum, bucket) => sum + bucket.qualifyingAttempts, 0);

    // The trend compares the earliest and latest *readable* weeks only; a single readable week, or none,
    // is `insufficient` so a tiny sample is never over-interpreted.
    const readable = weeks.filter((bucket) => bucket.independentShare !== null);
    let independenceTrend: IndependenceTrend = 'insufficient';
    if (readable.length >= 2) {
        const delta = (readable[readable.length - 1].independentShare as number) - (readable[0].independentShare as number);
        if (delta >= INDEPENDENCE_TREND_DELTA - DELTA_EPSILON) independenceTrend = 'rising';
        else if (delta <= -INDEPENDENCE_TREND_DELTA + DELTA_EPSILON) independenceTrend = 'more-support';
        else independenceTrend = 'steady';
    }

    const retentionStability: RetentionStability = weeks.reduce(
        (acc, bucket) => ({
            day1Correct: acc.day1Correct + bucket.delayedDay1Correct,
            day1Attempts: acc.day1Attempts + bucket.delayedDay1Attempts,
            day7Correct: acc.day7Correct + bucket.delayedDay7Correct,
            day7Attempts: acc.day7Attempts + bucket.delayedDay7Attempts,
            transferCorrect: acc.transferCorrect + bucket.transferCorrect,
            transferAttempts: acc.transferAttempts + bucket.transferAttempts
        }),
        { day1Correct: 0, day1Attempts: 0, day7Correct: 0, day7Attempts: 0, transferCorrect: 0, transferAttempts: 0 }
    );

    // Gremlin timeline: weeks 1–2 vs weeks 3–4. Built in registry order, then sorted stably so ties keep that order.
    const gremlinTimeline: GremlinTimelineEntry[] = [];
    for (const gremlin of GREMLINS) {
        const perWeek = slipsByGremlin.get(gremlin.id) ?? [0, 0, 0, 0];
        const earlierSlips = perWeek[0] + perWeek[1];
        const recentSlips = perWeek[2] + perWeek[3];
        if (earlierSlips + recentSlips === 0) continue;
        gremlinTimeline.push({ gremlinId: gremlin.id, earlierSlips, recentSlips, status: statusFor(earlierSlips, recentSlips) });
    }
    gremlinTimeline.sort((a, b) => (b.earlierSlips + b.recentSlips) - (a.earlierSlips + a.recentSlips) || b.recentSlips - a.recentSlips);

    // Window-wide slips per Gremlin in registry order, so the suggestion names a stable "most common" Gremlin.
    const windowSlipsByGremlin = new Map<GremlinId, number>();
    for (const gremlin of GREMLINS) {
        windowSlipsByGremlin.set(gremlin.id, (slipsByGremlin.get(gremlin.id) ?? [0, 0, 0, 0]).reduce((sum, count) => sum + count, 0));
    }

    const gentleHomeSuggestion = suggestHomeStep({
        totalQualifyingAttempts,
        independenceTrend,
        latestReadableShare: readable.length > 0 ? readable[readable.length - 1].independentShare : null,
        retentionStability,
        topGremlinId: pickTop(windowSlipsByGremlin),
        supportedObjectiveId: pickTop(supportedByObjective),
        day1CorrectObjectiveId: pickTop(day1CorrectByObjective),
        echoObjectiveId: pickTop(echoAttemptsByObjective),
        independentObjectiveId: pickTop(independentByObjective)
    });

    return {
        weeks,
        activeWeeks,
        totalQualifyingAttempts,
        independenceTrend,
        retentionStability,
        gremlinTimeline,
        gentleHomeSuggestion
    };
}

interface SuggestionInput {
    totalQualifyingAttempts: number;
    independenceTrend: IndependenceTrend;
    latestReadableShare: number | null;
    retentionStability: RetentionStability;
    topGremlinId: GremlinId | undefined;
    supportedObjectiveId: LearningObjectiveId | undefined;
    day1CorrectObjectiveId: LearningObjectiveId | undefined;
    echoObjectiveId: LearningObjectiveId | undefined;
    independentObjectiveId: LearningObjectiveId | undefined;
}

/**
 * One calm, evidence-bounded next step (never a score):
 *   1. nothing yet → `start-calm`;
 *   2. clues doing most of the work (share falling, or the latest readable week still below one half
 *      and not rising) → `build-independence`, naming the Gremlin and the objective where help is used;
 *   3. 24-hour echoes holding while 7-day or fresh-context evidence is still missing → `try-bridge`;
 *   4. otherwise → `keep-echoes`: keep the short Memory Echo rhythm going on the objective with the most echoes.
 */
function suggestHomeStep(input: SuggestionInput): GentleHomeSuggestion {
    if (input.totalQualifyingAttempts === 0) return { kind: 'start-calm' };

    const { independenceTrend, latestReadableShare, retentionStability } = input;
    const needsSupport = independenceTrend === 'more-support'
        || (independenceTrend !== 'rising' && latestReadableShare !== null && latestReadableShare < 0.5);
    if (needsSupport) {
        return {
            kind: 'build-independence',
            ...(input.topGremlinId ? { gremlinId: input.topGremlinId } : {}),
            ...(input.supportedObjectiveId ? { objectiveId: input.supportedObjectiveId } : {})
        };
    }

    if (retentionStability.day1Correct > 0 && (retentionStability.day7Attempts === 0 || retentionStability.transferAttempts === 0)) {
        return {
            kind: 'try-bridge',
            ...(input.day1CorrectObjectiveId ? { objectiveId: input.day1CorrectObjectiveId } : {})
        };
    }

    const objectiveId = input.echoObjectiveId ?? input.independentObjectiveId;
    return {
        kind: 'keep-echoes',
        ...(objectiveId ? { objectiveId } : {})
    };
}

/* ---------------------------------------------------------------------------------------------- */
/* Family Learning Note view-model                                                                 */
/* ---------------------------------------------------------------------------------------------- */

export interface FamilyLearningNoteWeekRow {
    weekIndex: TrajectoryWeekIndex;
    label: string;
    dateRange: string;
    attempts: number;
    /** `"67%"`, or `"—"` when hidden below the sample floor. */
    independentShare: string;
    /** `"2/3"` correct/attempts, or `"0/0"`. */
    echoes24h: string;
    echoes7d: string;
    repairs: number;
}

export interface FamilyLearningNoteGremlinRow {
    gremlinId: GremlinId;
    gremlinName: string;
    glyph: string;
    status: GremlinTimelineStatus;
    statusLabel: string;
    earlierSlips: number;
    recentSlips: number;
}

export interface FamilyLearningNoteRetentionRow {
    label: string;
    /** `"2/3"` correct/attempts, or `"0/0"`. */
    value: string;
}

/** The one 2-minute coaching takeaway on the paper: a fixed, authored script for one skill — never a generated text. */
export interface FamilyLearningNoteCoachingRow {
    title: string;
    askLabel: string;
    watchLabel: string;
    objectiveTitle: string;
    gremlinName: string;
    glyph: string;
    /** One gentle Socratic question to ask instead of correcting. */
    ask: string;
    /** The misconception clue to notice. A clue, never a label. */
    watchFor: string;
}

export interface FamilyLearningNoteModel {
    language: TrajectoryLanguage;
    /** Window title for the print view; anonymous by construction. */
    printTitle: string;
    eyebrow: string;
    title: string;
    subtitle: string;
    /** An anonymous seat label from the fixed seat catalog, or `null`. Never a name. */
    seatLabel: string | null;
    seatLine: string;
    windowLabel: string;
    /** The honest disclaimer. Always present, in both languages. */
    disclaimer: string;
    trend: { kind: IndependenceTrend; label: string; detail: string };
    tableCaption: string;
    columns: { week: string; attempts: string; independent: string; day1: string; day7: string; repairs: string };
    tableLegend: string;
    weeks: FamilyLearningNoteWeekRow[];
    retentionTitle: string;
    retention: FamilyLearningNoteRetentionRow[];
    gremlinsTitle: string;
    gremlinsHint: string;
    gremlinsEmpty: string;
    gremlins: FamilyLearningNoteGremlinRow[];
    suggestionTitle: string;
    suggestion: { kind: GentleHomeSuggestionKind; title: string; body: string };
    /** One 2-minute coaching idea for home or class. Always present, always fixed authored copy. */
    coaching: FamilyLearningNoteCoachingRow;
    basedOnTitle: string;
    basedOn: string[];
    neverTitle: string;
    never: string[];
    footer: string;
}

export interface FamilyLearningNoteOptions {
    language?: TrajectoryLanguage;
    /** Strictly an anonymous seat label (`Default Desk` / `Owl Seat` …); anything outside the fixed catalog is dropped. */
    seatLabel?: string | null;
    /**
     * The script printed as the one 2-minute coaching takeaway, normally the dashboard's top pick
     * (`selectPriorityCoachingScripts(...)[0]`). Only a script object from `EDUCATOR_COACHING_SCRIPTS`
     * itself is printed, so free text can never reach the paper; anything else, or nothing at all, prints
     * the first calm foundational starter.
     */
    coachingScript?: EducatorCoachingScript | null;
}

const ANONYMOUS_SEAT_LABELS: ReadonlySet<string> = new Set(
    LOCAL_SEAT_PROFILES.flatMap((profile) => [profile.label.en, profile.label.zh])
);

const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Formats a `YYYY-MM-DD` key without touching the local clock or `Intl` (deterministic across engines). */
function formatUtcDateKey(dateKey: string, language: TrajectoryLanguage): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
    if (!match) return dateKey;
    const month = Number(match[2]);
    const day = Number(match[3]);
    return language === 'zh' ? `${month}月${day}日` : `${EN_MONTHS[month - 1] ?? month} ${day}`;
}

function formatRange(startKey: string, endKey: string, language: TrajectoryLanguage): string {
    return language === 'zh'
        ? `${formatUtcDateKey(startKey, language)}至${formatUtcDateKey(endKey, language)}`
        : `${formatUtcDateKey(startKey, language)} – ${formatUtcDateKey(endKey, language)}`;
}

function formatShare(share: number | null): string {
    return share === null ? '—' : `${Math.round(share * 100)}%`;
}

function formatRatio(correct: number, attempts: number): string {
    return `${correct}/${attempts}`;
}

function fill(template: string, values: Record<string, string>): string {
    return Object.entries(values).reduce((text, [key, value]) => text.replace(`{${key}}`, value), template);
}

const TREND_COPY: Record<TrajectoryLanguage, Record<IndependenceTrend, { label: string; detail: string }>> = {
    en: {
        rising: { label: 'Independence Rising', detail: 'More answers were given without clues or tools than at the start of the window.' },
        steady: { label: 'Steady Rhythm', detail: 'The balance between independent and supported practice has stayed about the same.' },
        'more-support': { label: 'Using Helpful Clues', detail: 'Clues and tools were used a bit more often in recent weeks. That is support evidence, not a judgement.' },
        insufficient: { label: 'Building Baseline', detail: 'Not enough readable weeks yet to see a direction. A share appears once a week has 3 or more attempts.' }
    },
    zh: {
        rising: { label: '独立性上升', detail: '与窗口开始时相比，更多作答不依赖线索或工具。' },
        steady: { label: '节奏稳定', detail: '独立练习与支架练习的比例基本保持不变。' },
        'more-support': { label: '借助线索', detail: '最近几周使用线索和工具略多。这是辅助证据，不是评判。' },
        insufficient: { label: '正在建立基线', detail: '可读的周数还不够，暂时看不出方向。某周作答满 3 次后才会显示比例。' }
    }
};

const GREMLIN_STATUS_COPY: Record<TrajectoryLanguage, Record<GremlinTimelineStatus, string>> = {
    en: { quieting: 'Quieting down', active: 'Still active', emerging: 'New' },
    zh: { quieting: '正在安静', active: '仍然活跃', emerging: '新出现' }
};

/** Calm label + one-line explanation for a trend kind, shared by the dashboard card and the note. */
export function trajectoryTrendCopy(kind: IndependenceTrend, language: TrajectoryLanguage = 'en'): { label: string; detail: string } {
    return TREND_COPY[language][kind];
}

/** Calm label for a Gremlin timeline status, shared by the dashboard card and the note. */
export function gremlinTimelineStatusCopy(status: GremlinTimelineStatus, language: TrajectoryLanguage = 'en'): string {
    return GREMLIN_STATUS_COPY[language][status];
}

/** The only seat labels a Family Learning Note may ever print: the fixed anonymous catalog, in either language. */
export function isAnonymousSeatLabel(label: unknown): label is string {
    return typeof label === 'string' && ANONYMOUS_SEAT_LABELS.has(label);
}

interface NoteCopy {
    title: string;
    subtitle: string;
    eyebrow: string;
    seatLine: string;
    anonymousSeat: string;
    window: string;
    tableCaption: string;
    columns: FamilyLearningNoteModel['columns'];
    weekLabels: string[];
    tableLegend: string;
    retentionTitle: string;
    day1: string;
    day7: string;
    transfer: string;
    gremlinsTitle: string;
    gremlinsHint: string;
    gremlinsEmpty: string;
    suggestionTitle: string;
    suggestions: Record<GentleHomeSuggestionKind, { title: string; body: string; bodyWithGremlin: string; bodyWithObjective: string }>;
    disclaimer: string;
    basedOnTitle: string;
    basedOn: string[];
    neverTitle: string;
    never: string[];
    footer: string;
}

const NOTE_COPY: Record<TrajectoryLanguage, NoteCopy> = {
    en: {
        title: 'Family Learning Note',
        subtitle: 'A calm four-week look at learning habits on this device.',
        eyebrow: 'Word Quest · Local practice summary',
        seatLine: 'Seat: {seat}',
        anonymousSeat: 'Anonymous seat',
        window: 'Last 4 weeks · {start} to {end}',
        tableCaption: 'One row per week, oldest first. Independent share = answers given without clues or tools, whatever the outcome.',
        columns: { week: 'Week', attempts: 'Attempts', independent: 'Independent share', day1: '24h echo', day7: '7d echo', repairs: 'Repairs' },
        weekLabels: ['Week 1', 'Week 2', 'Week 3', 'Week 4'],
        tableLegend: '“—” = hidden, because that week had fewer than 3 attempts. Echoes show correct/attempts.',
        retentionTitle: 'Memory Echoes & fresh context · whole window',
        day1: '24-hour echo',
        day7: '7-day echo',
        transfer: 'New Story (fresh context)',
        gremlinsTitle: 'Misconception Gremlins',
        gremlinsHint: 'Slips in weeks 1–2 → weeks 3–4. Fewer slips can also simply mean fewer attempts.',
        gremlinsEmpty: 'No slips recorded in these four weeks.',
        suggestionTitle: 'One gentle idea for home',
        suggestions: {
            'start-calm': {
                title: 'Start calm',
                body: 'Do one local 10-minute quest together this week. No AI key is needed, and nothing leaves this device.',
                bodyWithGremlin: '',
                bodyWithObjective: ''
            },
            'build-independence': {
                title: 'Build independence',
                body: 'Try one or two items without a hint, then check together afterwards. Clues are fine when stuck — aim for one more solo try each week.',
                bodyWithGremlin: 'Try one or two items without a hint, then check together afterwards. {gremlin} is the most common slip so far — name the trick before answering.',
                bodyWithObjective: ''
            },
            'try-bridge': {
                title: 'Try a bridge',
                body: '24-hour echoes are holding. Next, try a fresh-context item or a 7-day Memory Echo to see the skill travel.',
                bodyWithGremlin: '',
                bodyWithObjective: '24-hour echoes are holding. Next, try a fresh-context item or a 7-day Memory Echo on {objective} to see the skill travel.'
            },
            'keep-echoes': {
                title: 'Keep the echoes',
                body: 'Keep the short Memory Echo rhythm — next day, then a week later. A minute of recall is enough.',
                bodyWithGremlin: '',
                bodyWithObjective: 'Keep the short Memory Echo rhythm — next day, then a week later — on {objective}. A minute of recall is enough.'
            }
        },
        disclaimer: 'Support summary from local practice on this device — not a test score or formal assessment.',
        basedOnTitle: 'Based on',
        basedOn: [
            'Counts of qualifying practice answers, one row per week',
            'Whether each answer was given with or without clues',
            'Delayed Memory Echo and fresh-context recall counts',
            'Which Misconception Gremlins caused slips'
        ],
        neverTitle: 'Never includes',
        never: [
            'Any learner’s name, photo, or contact details',
            'Question text, answers, or study material',
            'Letter marks, rankings, or ability labels',
            'Exact times — only week-level date ranges (UTC)'
        ],
        footer: 'Generated on this device from local practice records. Nothing was uploaded.'
    },
    zh: {
        title: '家庭学习单',
        subtitle: '一份平静的四周回顾，看看本机上的学习习惯。',
        eyebrow: 'Word Quest · 本地练习摘要',
        seatLine: '席位：{seat}',
        anonymousSeat: '匿名席位',
        window: '最近 4 周 · {start} 至 {end}',
        tableCaption: '每周一行，最早的一周在前。独立比例 = 不依赖线索或工具的作答，不论对错。',
        columns: { week: '周次', attempts: '作答', independent: '独立比例', day1: '24 小时回声', day7: '7 天回声', repairs: '修复' },
        weekLabels: ['第 1 周', '第 2 周', '第 3 周', '第 4 周'],
        tableLegend: '“—” = 已隐藏，因为该周作答少于 3 次。回声显示为 答对/作答。',
        retentionTitle: '记忆回声与新语境 · 整个窗口',
        day1: '24 小时回声',
        day7: '7 天回声',
        transfer: '新故事（新语境）',
        gremlinsTitle: '误解捣蛋鬼',
        gremlinsHint: '第 1–2 周 → 第 3–4 周的失误数。失误变少也可能只是作答变少。',
        gremlinsEmpty: '这四周没有记录到失误。',
        suggestionTitle: '给家庭的一个温和建议',
        suggestions: {
            'start-calm': {
                title: '从容开始',
                body: '本周一起完成一次 10 分钟的本地任务。无需 AI 密钥，数据不会离开本机。',
                bodyWithGremlin: '',
                bodyWithObjective: ''
            },
            'build-independence': {
                title: '建立独立',
                body: '先不看提示尝试一两题，之后再一起核对。卡住时用线索没关系——目标是每周多一次独立尝试。',
                bodyWithGremlin: '先不看提示尝试一两题，之后再一起核对。目前最常见的失误来自{gremlin}——作答前先说出它的把戏。',
                bodyWithObjective: ''
            },
            'try-bridge': {
                title: '尝试进阶',
                body: '24 小时记忆回声保持得不错。下一步尝试新语境题目或 7 天记忆回声，看看技能能否迁移。',
                bodyWithGremlin: '',
                bodyWithObjective: '24 小时记忆回声保持得不错。下一步在{objective}上尝试新语境题目或 7 天记忆回声，看看技能能否迁移。'
            },
            'keep-echoes': {
                title: '保持回声',
                body: '保持简短的记忆回声节奏——第二天，再一周后。一分钟的回忆就够了。',
                bodyWithGremlin: '',
                bodyWithObjective: '在{objective}上保持简短的记忆回声节奏——第二天，再一周后。一分钟的回忆就够了。'
            }
        },
        disclaimer: '本机本地练习的辅助摘要——不是测验分数，也不是正式评估。',
        basedOnTitle: '依据',
        basedOn: [
            '合格练习作答的计数，每周一行',
            '每次作答是否借助线索',
            '延迟记忆回声与新语境提取的计数',
            '哪些误解捣蛋鬼造成了失误'
        ],
        neverTitle: '绝不包含',
        never: [
            '任何学习者的姓名、照片或联系方式',
            '题目文本、答案或学习材料',
            '等级标记、排名或能力标签',
            '精确时间——只有按周划分的日期范围（UTC）'
        ],
        footer: '由本机根据本地练习记录生成。未上传任何内容。'
    }
};

/**
 * Pure view-model builder for the printable one-page Family Learning Note.
 *
 * Non-negotiable guardrails, enforced here rather than trusted to the caller:
 *  - there is no student-name field, no letter mark, no percentile and no ability judgement;
 *  - the honest disclaimer (`disclaimer`) is always present;
 *  - `seatLabel` survives only if it is one of the fixed anonymous seat labels, so free text can
 *    never become PII on paper;
 *  - every date is a week-level `YYYY-MM-DD` bucket (UTC) or a label formatted from it.
 */
export function buildFamilyLearningNoteModel(
    digest: LongitudinalTrajectoryDigest,
    options: FamilyLearningNoteOptions = {}
): FamilyLearningNoteModel {
    const language: TrajectoryLanguage = options.language === 'zh' ? 'zh' : 'en';
    const copy = NOTE_COPY[language];
    const seatLabel = isAnonymousSeatLabel(options.seatLabel) ? options.seatLabel : null;
    // A digest always carries four weeks; the fallbacks only keep a hand-built (malformed) digest from throwing.
    const first = digest.weeks[0] ?? emptyBucket(1, 0);
    const last = digest.weeks[digest.weeks.length - 1] ?? first;
    const trend = trajectoryTrendCopy(digest.independenceTrend, language);

    const weeks: FamilyLearningNoteWeekRow[] = digest.weeks.map((bucket, index) => ({
        weekIndex: bucket.weekIndex,
        label: copy.weekLabels[index] ?? `${bucket.weekIndex}`,
        dateRange: formatRange(bucket.startDateKey, bucket.endDateKey, language),
        attempts: bucket.qualifyingAttempts,
        independentShare: formatShare(bucket.independentShare),
        echoes24h: formatRatio(bucket.delayedDay1Correct, bucket.delayedDay1Attempts),
        echoes7d: formatRatio(bucket.delayedDay7Correct, bucket.delayedDay7Attempts),
        repairs: bucket.repairCompletions
    }));

    const { retentionStability } = digest;
    const retention: FamilyLearningNoteRetentionRow[] = [
        { label: copy.day1, value: formatRatio(retentionStability.day1Correct, retentionStability.day1Attempts) },
        { label: copy.day7, value: formatRatio(retentionStability.day7Correct, retentionStability.day7Attempts) },
        { label: copy.transfer, value: formatRatio(retentionStability.transferCorrect, retentionStability.transferAttempts) }
    ];

    const gremlins: FamilyLearningNoteGremlinRow[] = digest.gremlinTimeline.map((entry) => {
        const profile = getGremlin(entry.gremlinId);
        return {
            gremlinId: entry.gremlinId,
            gremlinName: profile ? gremlinName(profile, language) : entry.gremlinId,
            glyph: profile?.glyph ?? '',
            status: entry.status,
            statusLabel: gremlinTimelineStatusCopy(entry.status, language),
            earlierSlips: entry.earlierSlips,
            recentSlips: entry.recentSlips
        };
    });

    const step = digest.gentleHomeSuggestion;
    const suggestionCopy = copy.suggestions[step.kind];
    let suggestionBody = suggestionCopy.body;
    if (step.kind === 'build-independence' && step.gremlinId && suggestionCopy.bodyWithGremlin) {
        const profile = getGremlin(step.gremlinId);
        suggestionBody = fill(suggestionCopy.bodyWithGremlin, { gremlin: profile ? gremlinName(profile, language) : '' }).replace(/\s{2,}/g, ' ');
    } else if ((step.kind === 'try-bridge' || step.kind === 'keep-echoes') && step.objectiveId && suggestionCopy.bodyWithObjective) {
        suggestionBody = fill(suggestionCopy.bodyWithObjective, { objective: objectiveTitle(step.objectiveId, language) });
    }

    // One 2-minute coaching takeaway. The caller's pick must be one of the seven authored scripts (an unknown
    // objective id cannot get here, because only a script object can be passed); without one, the calm starter.
    const coachingScript = options.coachingScript && getCoachingScript(options.coachingScript.objectiveId) === options.coachingScript
        ? options.coachingScript
        : getCoachingScript(COACHING_FALLBACK_ORDER[0]);
    const coachingView = coachingScript ? coachingScriptView(coachingScript, language) : undefined;
    const coachingCopy = COACHING_NOTE_COPY[language];
    const coaching: FamilyLearningNoteCoachingRow = coachingView ? {
        title: coachingCopy.title,
        askLabel: coachingCopy.askLabel,
        watchLabel: coachingCopy.watchLabel,
        objectiveTitle: coachingView.objectiveTitle,
        gremlinName: coachingView.gremlinName,
        glyph: coachingView.glyph,
        ask: coachingView.sayThisInstead,
        watchFor: coachingView.watchFor
    } : { title: coachingCopy.title, askLabel: coachingCopy.askLabel, watchLabel: coachingCopy.watchLabel, objectiveTitle: '', gremlinName: '', glyph: '', ask: '', watchFor: '' };

    return {
        language,
        printTitle: language === 'zh'
            ? `Word Quest 家庭学习单 · ${seatLabel ?? copy.anonymousSeat} · ${last.endDateKey}`
            : `Word Quest Family Learning Note · ${seatLabel ?? copy.anonymousSeat} · 4 weeks to ${last.endDateKey}`,
        eyebrow: copy.eyebrow,
        title: copy.title,
        subtitle: copy.subtitle,
        seatLabel,
        seatLine: fill(copy.seatLine, { seat: seatLabel ?? copy.anonymousSeat }),
        windowLabel: fill(copy.window, { start: formatUtcDateKey(first.startDateKey, language), end: formatUtcDateKey(last.endDateKey, language) }),
        disclaimer: copy.disclaimer,
        trend: { kind: digest.independenceTrend, label: trend.label, detail: trend.detail },
        tableCaption: copy.tableCaption,
        columns: copy.columns,
        tableLegend: copy.tableLegend,
        weeks,
        retentionTitle: copy.retentionTitle,
        retention,
        gremlinsTitle: copy.gremlinsTitle,
        gremlinsHint: copy.gremlinsHint,
        gremlinsEmpty: copy.gremlinsEmpty,
        gremlins,
        suggestionTitle: copy.suggestionTitle,
        suggestion: { kind: step.kind, title: suggestionCopy.title, body: suggestionBody },
        coaching,
        basedOnTitle: copy.basedOnTitle,
        basedOn: [...copy.basedOn],
        neverTitle: copy.neverTitle,
        never: [...copy.never],
        footer: copy.footer
    };
}
