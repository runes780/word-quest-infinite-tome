import {
    db,
    resetActiveSeatData,
    switchActiveSeat,
    type GlobalPlayerProfile,
    type LearningEvent,
    type MistakeRecord,
    type ObjectiveMasteryRecord
} from '@/db/db';
import {
    DEFAULT_SEAT_ID,
    getActiveSeatId,
    type LocalSeatId
} from '@/lib/offline/seatProfiles';
import {
    buildClassroomReceipt,
    validateClassroomReceipt,
    type ClassroomReceipt
} from './classroomReceipt';
import { GOLDEN_UNIT_PACK, GOLDEN_UNIT_PACK_ID } from './goldenUnitPack';
import type { LearningObjectiveId } from './learningObjectives';
import { dateKeyFromTimestamp } from './storyCodex';
import type { UnitPackItem } from './unitPack';

/**
 * 60-Second Interactive Synthetic Evaluator Sandbox · Open Pedagogy Standards V5 / S03.
 *
 * Lets educators, IRB reviewers, grant evaluators, and OSS contributors walk through the full
 * 4-week Word Quest loop (Memory Echoes, Bronze -> Silver -> Gold Seals, Gremlin Casebook with
 * authored bilingual Trap cues, 4-Week Learning Rhythm Digest, Family Learning Note, and a
 * 12-receipt Class Heatmap + IRB Cohort Export) in 60 seconds with:
 *
 * - 100% synthetic, deterministic datasets drawn from built-in starter curriculum items;
 * - zero real student names, school identifiers, emails, phones, or API calls;
 * - strict seat isolation: every sandbox persona runs exclusively on `SANDBOX_SEAT_ID`
 *   (`seat-turtle`, `WordQuestDB__seat-turtle`) and NEVER modifies `seat-default` (`WordQuestDB`)
 *   or any other seat;
 * - zero Dexie schema version bumps (`src/db/schema.ts` untouched);
 * - explicit `SYNTHETIC DEMO DATA — ZERO REAL STUDENT RECORDS` stamping and mandatory
 *   `dataOrigin: 'synthetic-simulation'` when exporting sandbox cohort tables.
 */

export const SANDBOX_SEAT_ID: LocalSeatId = 'seat-turtle';
export const SANDBOX_STATE_STORAGE_KEY = 'word-quest-evaluator-sandbox-state';
export const SANDBOX_RECEIPTS_STORAGE_KEY = 'word-quest-evaluator-sandbox-receipts';
export const SANDBOX_STATE_CHANGED_EVENT = 'wordquest:sandbox-state-changed';
export const SANDBOX_OPEN_DASHBOARD_EVENT = 'wordquest:open-guardian-dashboard';

export const SYNTHETIC_DEMO_STAMP_EN = 'SYNTHETIC DEMO DATA — ZERO REAL STUDENT RECORDS';
export const SYNTHETIC_DEMO_STAMP_ZH = '模拟演示数据 — 不含任何真实学生记录';

export const SANDBOX_PERSONA_IDS = [
    'day-1-fresh',
    'day-8-gold-echo',
    'classroom-12-cohort'
] as const;

export type SandboxPersonaId = (typeof SANDBOX_PERSONA_IDS)[number];

export type SandboxDestination = 'desk' | 'dashboard' | 'classroom';

export interface SandboxPersonaMeta {
    readonly id: SandboxPersonaId;
    readonly badge: string;
    readonly title: string;
    readonly titleZh: string;
    readonly subtitle: string;
    readonly subtitleZh: string;
    readonly durationHint: string;
    readonly durationHintZh: string;
    readonly highlights: readonly string[];
    readonly highlightsZh: readonly string[];
    readonly recommendedDestination: SandboxDestination;
}

export const SANDBOX_PERSONAS: readonly SandboxPersonaMeta[] = Object.freeze([
    Object.freeze({
        id: 'day-1-fresh',
        badge: '01',
        title: 'Day 1 · Fresh Learner Desk',
        titleZh: '第 1 天 · 全新学习者书桌',
        subtitle: 'A clean Turtle Seat with zero history — try Foundations Ch 1 or Bridge Ch 5–6 as a brand-new student.',
        subtitleZh: '完全空白的海龟席位——像第一天打开应用的学生一样体验基础第 1 章或衔接第 5–6 章。',
        durationHint: '~20s · Cold-start learner flow',
        durationHintZh: '约 20 秒 · 冷启动学生流程',
        highlights: Object.freeze([
            'Zero prior attempts, zero API key required',
            'All 6 built-in chapters ready offline on the Storybook Shelf'
        ]),
        highlightsZh: Object.freeze([
            '零历史记录、无需任何 API Key',
            '故事书架全部 6 个内置章节离线可玩'
        ]),
        recommendedDestination: 'desk'
    }),
    Object.freeze({
        id: 'day-8-gold-echo',
        badge: '02',
        title: 'Day 8 · Memory Echoes, Gold Seals & 4-Week Digest',
        titleZh: '第 8 天 · 记忆回声、金章与四周轨迹',
        subtitle: 'Four synthetic weeks of rising independence, 2 due Memory Echoes (24h & 7d), Gold Seals, Gremlin Casebook traps, and a printable Family Learning Note.',
        subtitleZh: '四周合成成长轨迹、2 条已到期的 24h/7d 记忆回声、真实金章、双语小怪兽错题陷阱与可打印一页家庭学习单。',
        durationHint: '~30s · Retention + Guardian digest',
        durationHintZh: '约 30 秒 · 保持证据 + 家长/教师总览',
        highlights: Object.freeze([
            'Due 24h & 7d Memory Echo card ready for 1-tap zero-support launch',
            '4 readable weeks (rising trend), 2 Gold Seals, 3 authentic Gremlin Casebook traps'
        ]),
        highlightsZh: Object.freeze([
            '桌面直接点亮 24h/7d 记忆回声卡，一键开启零提示复测',
            '4 个可读学习周（独立度上升）、2 枚金章、3 道真实错题本陷阱'
        ]),
        recommendedDestination: 'dashboard'
    }),
    Object.freeze({
        id: 'classroom-12-cohort',
        badge: '03',
        title: 'Classroom · 12-Receipt Heatmap & IRB Cohort Export',
        titleZh: '课堂视图 · 12 份匿名回执热图与 IRB 导出',
        subtitle: 'Preloads 12 strictly 8-key synthetic classroom receipts into the Class Heatmap with IRB-ready CSV/JSONL export unlocked (`synthetic-simulation`).',
        subtitleZh: '向班级热图预载 12 份严格 8 字段合成匿名回执，立即解锁 IRB 合规 CSV/JSONL 导出（明确标注 synthetic-simulation）。',
        durationHint: '~20s · Teacher & IRB researcher flow',
        durationHintZh: '约 20 秒 · 教师备课与 IRB 研究者流程',
        highlights: Object.freeze([
            '12 validated 8-key anonymous receipts across 6 objectives & top Gremlins',
            'Unlocks IRB CSV/JSONL export stamped `synthetic-simulation` (never real pilot data)'
        ]),
        highlightsZh: Object.freeze([
            '12 份通过校验的 8 字段匿名回执，覆盖 6 项学习目标与高频小怪兽',
            '立即解锁 IRB CSV/JSONL 导出，强制标记为 synthetic-simulation'
        ]),
        recommendedDestination: 'classroom'
    })
]);

export function getSandboxPersonaMeta(personaId: SandboxPersonaId): SandboxPersonaMeta {
    return SANDBOX_PERSONAS.find((entry) => entry.id === personaId) ?? SANDBOX_PERSONAS[0];
}

export function isValidSandboxPersonaId(value: unknown): value is SandboxPersonaId {
    return typeof value === 'string' && (SANDBOX_PERSONA_IDS as readonly string[]).includes(value);
}

export interface SandboxDataset {
    readonly personaId: SandboxPersonaId;
    readonly synthetic: true;
    readonly generatedAt: number;
    readonly learningEvents: Omit<LearningEvent, 'id'>[];
    readonly objectiveMastery: ObjectiveMasteryRecord[];
    readonly mistakes: Omit<MistakeRecord, 'id'>[];
    readonly playerProfile: Omit<GlobalPlayerProfile, 'id'>;
    readonly classroomReceipts: ClassroomReceipt[];
}

export interface ActiveSandboxState {
    readonly active: true;
    readonly synthetic: true;
    readonly personaId: SandboxPersonaId;
    readonly seatId: LocalSeatId;
    readonly activatedAt: number;
}

export interface SandboxApplyResult {
    readonly personaId: SandboxPersonaId;
    readonly seatId: LocalSeatId;
    readonly eventCount: number;
    readonly mistakeCount: number;
    readonly receiptCount: number;
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function findGoldenItem(itemId: string): UnitPackItem {
    const found = GOLDEN_UNIT_PACK.items.find((item) => item.id === itemId);
    if (!found) {
        throw new Error(`Evaluator sandbox missing expected Golden Pack item: ${itemId}`);
    }
    return found;
}

function makeBaseProfile(now: number, overrides: Partial<Omit<GlobalPlayerProfile, 'id'>> = {}): Omit<GlobalPlayerProfile, 'id'> {
    return {
        totalXp: 0,
        globalLevel: 1,
        totalGold: 0,
        dailyStreak: 0,
        lastActiveDate: dateKeyFromTimestamp(now),
        dailyXpGoal: 100,
        dailyXpEarned: 0,
        wordsLearned: 0,
        lessonsCompleted: 0,
        totalStudyMinutes: 0,
        perfectLessons: 0,
        vocabMastery: 0,
        grammarMastery: 0,
        readingMastery: 0,
        ownedRelics: [],
        createdAt: now - 26 * DAY_MS,
        updatedAt: now,
        ...overrides
    };
}

function makeAnswerEvent(
    item: UnitPackItem,
    timestamp: number,
    options: {
        result: 'correct' | 'wrong';
        evidenceStrength: LearningEvent['evidenceStrength'];
        assessmentRole?: LearningEvent['assessmentRole'];
        attemptKind?: LearningEvent['attemptKind'];
        supportLevel?: LearningEvent['supportLevel'];
        hintUsed?: boolean;
        source?: LearningEvent['source'];
        probeStage?: LearningEvent['probeStage'];
        transferDistance?: LearningEvent['transferDistance'];
        causeTag?: string;
        progressRewardKind?: LearningEvent['progressRewardKind'];
        strategyUsed?: LearningEvent['strategyUsed'];
        isTwinRepairCheck?: boolean;
        contextId?: string;
    }
): Omit<LearningEvent, 'id'> {
    return {
        eventType: 'answer',
        questionHash: `sandbox_${item.id}_${timestamp}`,
        skillTag: item.skillTag,
        learningObjectiveId: item.learningObjectiveId,
        objectiveConfidence: 0.95,
        objectiveCatalogVersion: 2,
        objectiveClassificationStatus: 'canonical',
        evidenceContractVersion: 1,
        itemFamilyId: item.itemFamilyId,
        contextId: options.contextId ?? item.contextId,
        equivalenceGroup: item.equivalenceGroup,
        assessmentRole: options.assessmentRole ?? item.assessmentRole,
        transferDistance: options.transferDistance ?? item.transferDistance ?? 'same-context',
        reviewerStatus: 'system-reviewed',
        evidenceStrength: options.evidenceStrength,
        probeStage: options.probeStage,
        sourceContextSpan: item.sourceContextSpan,
        attemptKind: options.attemptKind ?? 'practice',
        supportLevel: options.supportLevel ?? (options.hintUsed ? 2 : 0),
        causeTag: options.causeTag,
        mode: item.questionMode === 'typing' ? 'typing' : 'choice',
        result: options.result,
        hintUsed: options.hintUsed ?? false,
        latencyMs: 3600,
        progressRewardKind: options.progressRewardKind,
        rewardXp: options.result === 'correct' ? 20 : 0,
        rewardGold: options.result === 'correct' ? 10 : 0,
        rewardCounted: options.result === 'correct',
        strategyUsed: options.strategyUsed,
        isTwinRepairCheck: options.isTwinRepairCheck,
        source: options.source ?? 'battle',
        timestamp
    };
}

function makeMasteryRecord(
    objectiveId: LearningObjectiveId,
    now: number,
    overrides: Partial<ObjectiveMasteryRecord>
): ObjectiveMasteryRecord {
    return {
        objectiveId,
        score: 70,
        state: 'learning',
        attempts: 3,
        correct: 2,
        qualifiedAttempts: 3,
        qualifiedCorrect: 2,
        independentAttempts: 2,
        attemptsByMode: { choice: 1, typing: 2, 'fill-blank': 0 },
        transferAttempts: 0,
        transferCorrect: 0,
        delayedProbeAttempts: 0,
        delayedProbeCorrect: 0,
        hintCount: 1,
        hintRate: 0.33,
        lastReviewedAt: now - DAY_MS,
        nextReviewAt: now + 2 * DAY_MS,
        confidence: 0.78,
        updatedAt: now,
        evidenceModelVersion: 1,
        ...overrides
    };
}

function buildDay8Dataset(now: number): SandboxDataset {
    const pastVisited = findGoldenItem('past-visited-spot-fix');
    const pastWent = findGoldenItem('past-went-spot-fix');
    const pastDay1 = findGoldenItem('past-visited-day-1');
    const pastDay7 = findGoldenItem('past-visited-day-7');
    const prepAt = findGoldenItem('prep-at-spot-fix');
    const prepIn = findGoldenItem('prep-in-month-evidence');
    const presentWalks = findGoldenItem('present-walks-spot-fix');
    const pronounShe = findGoldenItem('pronoun-she-evidence');
    const detailOwl = findGoldenItem('detail-owl-evidence');
    const inferPassage = findGoldenItem('infer-passage-evidence');
    const vocabPolished = findGoldenItem('vocab-polished-listen');

    const learningEvents: Omit<LearningEvent, 'id'>[] = [
        // --- Week 1 (25..22 days ago): 4 attempts, 1 independent (25%), 1 repair ---
        makeAnswerEvent(pastWent, now - 25 * DAY_MS, {
            result: 'wrong',
            evidenceStrength: 'supported',
            supportLevel: 1,
            hintUsed: true,
            causeTag: 'distractor_trap',
            strategyUsed: 'time-lens'
        }),
        makeAnswerEvent(pastWent, now - 25 * DAY_MS + 4 * 60 * 1000, {
            result: 'correct',
            evidenceStrength: 'supported',
            assessmentRole: 'immediate-repair',
            supportLevel: 2,
            hintUsed: true,
            progressRewardKind: 'repair-success',
            strategyUsed: 'time-lens'
        }),
        makeAnswerEvent(prepAt, now - 24 * DAY_MS, {
            result: 'correct',
            evidenceStrength: 'supported',
            supportLevel: 1,
            hintUsed: true,
            strategyUsed: 'time-lens'
        }),
        makeAnswerEvent(pastVisited, now - 23 * DAY_MS, {
            result: 'correct',
            evidenceStrength: 'independent',
            supportLevel: 0,
            hintUsed: false,
            progressRewardKind: 'independent-success'
        }),

        // --- Week 2 (18..15 days ago): 4 attempts, 2 independent (50%), 1 day-1 echo, 1 repair ---
        makeAnswerEvent(pastDay1, now - 18 * DAY_MS, {
            result: 'correct',
            evidenceStrength: 'delayed-independent',
            assessmentRole: 'delayed-probe',
            attemptKind: 'review',
            probeStage: 'day-1',
            supportLevel: 0,
            hintUsed: false,
            source: 'srs',
            progressRewardKind: 'delayed-recall',
            contextId: 'sandbox_past_visited_day1_ctx'
        }),
        makeAnswerEvent(prepAt, now - 17 * DAY_MS, {
            result: 'wrong',
            evidenceStrength: 'supported',
            supportLevel: 1,
            hintUsed: true,
            causeTag: 'preposition_place_time'
        }),
        makeAnswerEvent(prepAt, now - 17 * DAY_MS + 3 * 60 * 1000, {
            result: 'correct',
            evidenceStrength: 'supported',
            assessmentRole: 'immediate-repair',
            supportLevel: 2,
            hintUsed: true,
            progressRewardKind: 'repair-success',
            isTwinRepairCheck: true
        }),
        makeAnswerEvent(detailOwl, now - 16 * DAY_MS, {
            result: 'correct',
            evidenceStrength: 'independent',
            supportLevel: 0,
            hintUsed: false,
            progressRewardKind: 'independent-success'
        }),

        // --- Week 3 (11..8 days ago): 5 attempts, 4 independent (80%), day-7 echo + transfer (2 Gold Seals!) ---
        makeAnswerEvent(pastDay7, now - 11 * DAY_MS, {
            result: 'correct',
            evidenceStrength: 'delayed-independent',
            assessmentRole: 'delayed-probe',
            attemptKind: 'review',
            probeStage: 'day-7',
            supportLevel: 0,
            hintUsed: false,
            source: 'srs',
            progressRewardKind: 'delayed-recall',
            contextId: 'sandbox_past_visited_day7_ctx'
        }),
        makeAnswerEvent(prepIn, now - 10 * DAY_MS, {
            result: 'correct',
            evidenceStrength: 'transfer-independent',
            assessmentRole: 'transfer',
            attemptKind: 'transfer',
            transferDistance: 'near',
            supportLevel: 0,
            hintUsed: false,
            progressRewardKind: 'transfer-success',
            contextId: 'sandbox_prep_transfer_ctx'
        }),
        // Pronoun baseline at now - 8.5d + day-1 completed at now - 7.2d -> triggers DUE `day-7` Memory Echo now!
        makeAnswerEvent(pronounShe, now - 8 * DAY_MS - 12 * HOUR_MS, {
            result: 'correct',
            evidenceStrength: 'independent',
            supportLevel: 0,
            hintUsed: false,
            progressRewardKind: 'independent-success'
        }),
        makeAnswerEvent(pronounShe, now - 7 * DAY_MS - 4 * HOUR_MS, {
            result: 'correct',
            evidenceStrength: 'delayed-independent',
            assessmentRole: 'delayed-probe',
            attemptKind: 'review',
            probeStage: 'day-1',
            supportLevel: 0,
            hintUsed: false,
            source: 'srs',
            progressRewardKind: 'delayed-recall',
            contextId: 'sandbox_pronoun_day1_ctx'
        }),
        makeAnswerEvent(presentWalks, now - 9 * DAY_MS, {
            result: 'wrong',
            evidenceStrength: 'supported',
            supportLevel: 1,
            hintUsed: true,
            causeTag: 'spelling_or_form'
        }),

        // --- Week 4 (4 days..30h ago): 4 attempts, 4 independent (100%) ---
        // Present simple baseline at now - 30h -> triggers DUE `day-1` Memory Echo now!
        makeAnswerEvent(presentWalks, now - 30 * HOUR_MS, {
            result: 'correct',
            evidenceStrength: 'independent',
            supportLevel: 0,
            hintUsed: false,
            progressRewardKind: 'independent-success',
            isTwinRepairCheck: true
        }),
        makeAnswerEvent(pastWent, now - 3 * DAY_MS, {
            result: 'correct',
            evidenceStrength: 'independent',
            supportLevel: 0,
            hintUsed: false,
            progressRewardKind: 'independent-success',
            isTwinRepairCheck: true
        }),
        makeAnswerEvent(inferPassage, now - 2 * DAY_MS, {
            result: 'correct',
            evidenceStrength: 'independent',
            supportLevel: 0,
            hintUsed: false,
            progressRewardKind: 'independent-success'
        }),
        makeAnswerEvent(vocabPolished, now - 36 * HOUR_MS, {
            result: 'correct',
            evidenceStrength: 'independent',
            supportLevel: 0,
            hintUsed: false,
            progressRewardKind: 'independent-success'
        })
    ];

    const objectiveMastery: ObjectiveMasteryRecord[] = [
        makeMasteryRecord('past_tense_basic', now, {
            score: 91,
            state: 'mastered',
            attempts: 6,
            correct: 5,
            qualifiedAttempts: 6,
            qualifiedCorrect: 5,
            independentAttempts: 4,
            delayedProbeAttempts: 2,
            delayedProbeCorrect: 2,
            hintCount: 2,
            hintRate: 0.33,
            confidence: 0.92,
            lastReviewedAt: now - 3 * DAY_MS,
            nextReviewAt: now + 7 * DAY_MS
        }),
        makeMasteryRecord('preposition_place_time', now, {
            score: 86,
            state: 'mastered',
            attempts: 4,
            correct: 3,
            qualifiedAttempts: 4,
            qualifiedCorrect: 3,
            independentAttempts: 1,
            transferAttempts: 1,
            transferCorrect: 1,
            hintCount: 3,
            hintRate: 0.75,
            confidence: 0.85,
            lastReviewedAt: now - 10 * DAY_MS,
            nextReviewAt: now + 5 * DAY_MS
        }),
        makeMasteryRecord('present_simple', now, {
            score: 74,
            state: 'consolidated',
            attempts: 2,
            correct: 1,
            qualifiedAttempts: 2,
            qualifiedCorrect: 1,
            independentAttempts: 1,
            hintCount: 1,
            hintRate: 0.5,
            confidence: 0.72,
            lastReviewedAt: now - 30 * HOUR_MS,
            nextReviewAt: now - 6 * HOUR_MS
        }),
        makeMasteryRecord('pronoun_reference', now, {
            score: 82,
            state: 'consolidated',
            attempts: 2,
            correct: 2,
            qualifiedAttempts: 2,
            qualifiedCorrect: 2,
            independentAttempts: 2,
            delayedProbeAttempts: 1,
            delayedProbeCorrect: 1,
            hintCount: 0,
            hintRate: 0,
            confidence: 0.81,
            lastReviewedAt: now - 7 * DAY_MS,
            nextReviewAt: now - 12 * HOUR_MS
        })
    ];

    // 3 authentic Gremlin Casebook records backed by real Golden Pack stems & options (zero Option 1 junk).
    const mistakes: Omit<MistakeRecord, 'id'>[] = [
        {
            questionId: 9101,
            questionText: pastWent.question,
            wrongAnswer: 'goed',
            correctAnswer: pastWent.correctAnswer,
            explanation: pastWent.explanation,
            options: [...pastWent.options],
            correctIndex: pastWent.correctIndex,
            type: pastWent.type,
            skillTag: pastWent.skillTag,
            timestamp: now - 3 * DAY_MS - HOUR_MS,
            mentorCauseTag: 'distractor_trap'
        },
        {
            questionId: 9102,
            questionText: prepAt.question,
            wrongAnswer: 'in',
            correctAnswer: prepAt.correctAnswer,
            explanation: prepAt.explanation,
            options: [...prepAt.options],
            correctIndex: prepAt.correctIndex,
            type: prepAt.type,
            skillTag: prepAt.skillTag,
            timestamp: now - 5 * DAY_MS,
            mentorCauseTag: 'preposition'
        },
        {
            questionId: 9103,
            questionText: presentWalks.question,
            wrongAnswer: 'walk',
            correctAnswer: presentWalks.correctAnswer,
            explanation: presentWalks.explanation,
            options: [...presentWalks.options],
            correctIndex: presentWalks.correctIndex,
            type: presentWalks.type,
            skillTag: presentWalks.skillTag,
            timestamp: now - 2 * DAY_MS - HOUR_MS,
            mentorCauseTag: 'spelling_or_form'
        }
    ];

    const playerProfile = makeBaseProfile(now, {
        totalXp: 420,
        globalLevel: 3,
        totalGold: 185,
        dailyStreak: 5,
        dailyXpEarned: 80,
        wordsLearned: 18,
        lessonsCompleted: 6,
        totalStudyMinutes: 42,
        perfectLessons: 2,
        vocabMastery: 78,
        grammarMastery: 84,
        readingMastery: 80
    });

    return {
        personaId: 'day-8-gold-echo',
        synthetic: true,
        generatedAt: now,
        learningEvents,
        objectiveMastery,
        mistakes,
        playerProfile,
        classroomReceipts: []
    };
}

function buildSyntheticClassroomReceipts(now: number): ClassroomReceipt[] {
    const pastVisited = findGoldenItem('past-visited-spot-fix');
    const pastWent = findGoldenItem('past-went-spot-fix');
    const presentWalks = findGoldenItem('present-walks-spot-fix');
    const prepAt = findGoldenItem('prep-at-spot-fix');
    const pronounShe = findGoldenItem('pronoun-she-evidence');
    const detailOwl = findGoldenItem('detail-owl-evidence');
    const inferPassage = findGoldenItem('infer-passage-evidence');

    const receipts: ClassroomReceipt[] = [];
    for (let seatIdx = 0; seatIdx < 12; seatIdx += 1) {
        // Spread across 3 recent UTC day buckets so the Class Heatmap shows realistic multi-day activity.
        const dayOffset = seatIdx % 3;
        const bucketNow = now - dayOffset * DAY_MS;
        const pastCorrect = seatIdx % 3 !== 0;
        const prepCorrect = seatIdx % 4 !== 0;
        const presentCorrect = seatIdx % 2 === 0;
        const pronounCorrect = seatIdx % 5 !== 0;
        const detailCorrect = seatIdx % 4 !== 1;
        const inferCorrect = seatIdx % 3 !== 2;

        const seatEvents: LearningEvent[] = [
            makeAnswerEvent(pastWent, bucketNow - 40 * 60 * 1000, {
                result: pastCorrect ? 'correct' : 'wrong',
                evidenceStrength: seatIdx % 4 === 0 ? 'supported' : 'independent',
                hintUsed: seatIdx % 4 === 0,
                causeTag: pastCorrect ? undefined : (seatIdx % 2 === 0 ? 'distractor_trap' : 'tense_confusion')
            }),
            makeAnswerEvent(pastVisited, bucketNow - 35 * 60 * 1000, {
                result: 'correct',
                evidenceStrength: seatIdx % 3 === 0 ? 'delayed-independent' : 'independent',
                assessmentRole: seatIdx % 3 === 0 ? 'delayed-probe' : 'practice',
                probeStage: seatIdx % 3 === 0 ? 'day-1' : undefined,
                hintUsed: false
            }),
            makeAnswerEvent(prepAt, bucketNow - 30 * 60 * 1000, {
                result: prepCorrect ? 'correct' : 'wrong',
                evidenceStrength: seatIdx % 3 === 1 ? 'supported' : 'independent',
                hintUsed: seatIdx % 3 === 1,
                causeTag: prepCorrect ? undefined : 'preposition_place_time'
            }),
            makeAnswerEvent(presentWalks, bucketNow - 25 * 60 * 1000, {
                result: presentCorrect ? 'correct' : 'wrong',
                evidenceStrength: seatIdx % 5 === 0 ? 'supported' : 'independent',
                hintUsed: seatIdx % 5 === 0,
                causeTag: presentCorrect ? undefined : 'spelling_or_form'
            }),
            makeAnswerEvent(pronounShe, bucketNow - 20 * 60 * 1000, {
                result: pronounCorrect ? 'correct' : 'wrong',
                evidenceStrength: 'independent',
                hintUsed: false,
                causeTag: pronounCorrect ? undefined : 'pronoun_reference'
            }),
            makeAnswerEvent(detailOwl, bucketNow - 15 * 60 * 1000, {
                result: detailCorrect ? 'correct' : 'wrong',
                evidenceStrength: seatIdx % 4 === 2 ? 'transfer-independent' : 'independent',
                assessmentRole: seatIdx % 4 === 2 ? 'transfer' : 'practice',
                transferDistance: seatIdx % 4 === 2 ? 'near' : 'same-context',
                hintUsed: false
            }),
            makeAnswerEvent(inferPassage, bucketNow - 10 * 60 * 1000, {
                result: inferCorrect ? 'correct' : 'wrong',
                evidenceStrength: 'independent',
                hintUsed: false,
                causeTag: inferCorrect ? undefined : 'inference_gap'
            })
        ];

        const receipt = buildClassroomReceipt({
            events: seatEvents,
            packId: GOLDEN_UNIT_PACK_ID,
            now: bucketNow
        });
        const checked = validateClassroomReceipt(receipt);
        if (!checked) {
            throw new Error('Synthetic sandbox classroom receipt failed validation');
        }
        receipts.push(checked);
    }
    return receipts;
}

function buildClassroomCohortDataset(now: number): SandboxDataset {
    const pastVisited = findGoldenItem('past-visited-spot-fix');
    const prepAt = findGoldenItem('prep-at-spot-fix');
    const detailOwl = findGoldenItem('detail-owl-evidence');
    const learningEvents: Omit<LearningEvent, 'id'>[] = [
        makeAnswerEvent(pastVisited, now - 2 * DAY_MS, {
            result: 'correct',
            evidenceStrength: 'independent',
            supportLevel: 0,
            hintUsed: false,
            progressRewardKind: 'independent-success'
        }),
        makeAnswerEvent(prepAt, now - DAY_MS, {
            result: 'correct',
            evidenceStrength: 'supported',
            supportLevel: 1,
            hintUsed: true
        }),
        makeAnswerEvent(detailOwl, now - 6 * HOUR_MS, {
            result: 'correct',
            evidenceStrength: 'independent',
            supportLevel: 0,
            hintUsed: false,
            progressRewardKind: 'independent-success'
        })
    ];

    return {
        personaId: 'classroom-12-cohort',
        synthetic: true,
        generatedAt: now,
        learningEvents,
        objectiveMastery: [
            makeMasteryRecord('past_tense_basic', now, { score: 80, state: 'consolidated', attempts: 3, correct: 3 })
        ],
        mistakes: [],
        playerProfile: makeBaseProfile(now, {
            totalXp: 120,
            globalLevel: 2,
            totalGold: 60,
            dailyStreak: 2,
            lessonsCompleted: 2,
            totalStudyMinutes: 15
        }),
        classroomReceipts: buildSyntheticClassroomReceipts(now)
    };
}

/**
 * Pure, deterministic builder for any of the three Evaluator Sandbox personas.
 * Accepts an explicit `now` timestamp so tests and reviews are 100% reproducible.
 */
export function buildSandboxDataset(personaId: SandboxPersonaId, now: number = Date.now()): SandboxDataset {
    if (personaId === 'day-1-fresh') {
        return {
            personaId: 'day-1-fresh',
            synthetic: true,
            generatedAt: now,
            learningEvents: [],
            objectiveMastery: [],
            mistakes: [],
            playerProfile: makeBaseProfile(now),
            classroomReceipts: []
        };
    }
    if (personaId === 'day-8-gold-echo') {
        return buildDay8Dataset(now);
    }
    return buildClassroomCohortDataset(now);
}

// --- Local persistence for active sandbox state & synthetic receipts (seat-turtle only) ---

function readStorage(key: string): string | null {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    try {
        return window.localStorage.getItem(key);
    } catch {
        return null;
    }
}

function writeStorage(key: string, value: string): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
        window.localStorage.setItem(key, value);
    } catch {
        // Private browsing or quota full — fail soft without breaking the app.
    }
}

function removeStorage(key: string): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
        window.localStorage.removeItem(key);
    } catch {
        // Ignore storage errors.
    }
}

function dispatchSandboxChanged(): void {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent(SANDBOX_STATE_CHANGED_EVENT));
}

export function requestOpenGuardianDashboard(tab: 'overview' | 'studio' | 'classroom' = 'overview'): void {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent(SANDBOX_OPEN_DASHBOARD_EVENT, { detail: { tab } }));
}

/**
 * Returns the active Evaluator Sandbox state ONLY when the active seat is `SANDBOX_SEAT_ID`
 * (`seat-turtle`). Switching back to `Default Desk` or any other seat immediately hides the
 * sandbox state so real learners never see synthetic demo stamps.
 */
export function getActiveSandboxState(): ActiveSandboxState | null {
    if (getActiveSeatId() !== SANDBOX_SEAT_ID) return null;
    const raw = readStorage(SANDBOX_STATE_STORAGE_KEY);
    if (!raw) return null;
    try {
        const parsed = JSON.parse(raw) as Partial<ActiveSandboxState>;
        if (parsed.active !== true || parsed.synthetic !== true || !isValidSandboxPersonaId(parsed.personaId)) {
            return null;
        }
        return {
            active: true,
            synthetic: true,
            personaId: parsed.personaId,
            seatId: SANDBOX_SEAT_ID,
            activatedAt: typeof parsed.activatedAt === 'number' ? parsed.activatedAt : Date.now()
        };
    } catch {
        return null;
    }
}

/**
 * Reads validated synthetic receipts staged by the `classroom-12-cohort` sandbox persona.
 * Returns `[]` whenever the active seat is not `seat-turtle`, or if stored data is invalid.
 */
export function getSandboxSyntheticReceipts(): ClassroomReceipt[] {
    if (getActiveSeatId() !== SANDBOX_SEAT_ID) return [];
    const raw = readStorage(SANDBOX_RECEIPTS_STORAGE_KEY);
    if (!raw) return [];
    try {
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        const valid: ClassroomReceipt[] = [];
        for (const candidate of parsed) {
            const checked = validateClassroomReceipt(candidate);
            if (checked) {
                valid.push(checked);
            }
        }
        return valid;
    } catch {
        return [];
    }
}

export function clearSandboxSyntheticReceipts(): void {
    removeStorage(SANDBOX_RECEIPTS_STORAGE_KEY);
    dispatchSandboxChanged();
}

export function clearActiveSandboxState(): void {
    removeStorage(SANDBOX_STATE_STORAGE_KEY);
    removeStorage(SANDBOX_RECEIPTS_STORAGE_KEY);
    dispatchSandboxChanged();
}

/**
 * Raised when `seat-turtle` already holds non-sandbox learner records and the caller
 * did not pass `{ confirmReplaceRealTurtleSeat: true }` (Red-Team P0-2 guard).
 */
export class SandboxSeatOccupiedError extends Error {
    readonly existingRecordCount: number;
    constructor(existingRecordCount: number) {
        super(`Turtle Seat already contains ${existingRecordCount} non-sandbox learner record(s). Confirm replacement before loading a sandbox persona.`);
        this.name = 'SandboxSeatOccupiedError';
        this.existingRecordCount = existingRecordCount;
    }
}

/**
 * Switches the desk to the isolated `seat-turtle` sandbox database, wipes ONLY `seat-turtle`,
 * seeds the chosen 100%-synthetic persona dataset, and refreshes listeners.
 * NEVER reads, modifies, or clears `seat-default` (`WordQuestDB`) or seats B–E.
 *
 * Red-Team P0-2 guard: if `seat-turtle` is NOT currently marked as an active sandbox seat and
 * already contains non-sandbox learner records, refuses to wipe it unless
 * `options.confirmReplaceRealTurtleSeat` is explicitly `true` (and restores the previous seat).
 */
export async function applySandboxPersona(
    personaId: SandboxPersonaId,
    options: { now?: number; confirmReplaceRealTurtleSeat?: boolean } = {}
): Promise<SandboxApplyResult> {
    const now = options.now ?? Date.now();
    const dataset = buildSandboxDataset(personaId, now);
    const previousSeatId = getActiveSeatId();
    const alreadySandbox = getActiveSandboxState()?.seatId === SANDBOX_SEAT_ID;

    // 1. Hand off to `seat-turtle` BEFORE resetting or writing anything, so `seat-default` is untouched.
    await switchActiveSeat(SANDBOX_SEAT_ID);

    if (!alreadySandbox && !options.confirmReplaceRealTurtleSeat) {
        const [eventCount, historyCount, mistakeCount] = await Promise.all([
            db.learningEvents.count(),
            db.history.count(),
            db.mistakes.count()
        ]);
        const existingCount = eventCount + historyCount + mistakeCount;
        if (existingCount > 0) {
            if (previousSeatId !== SANDBOX_SEAT_ID) {
                await switchActiveSeat(previousSeatId);
            }
            throw new SandboxSeatOccupiedError(existingCount);
        }
    }

    await resetActiveSeatData();

    // 2. Seed synthetic Dexie records exclusively inside `WordQuestDB__seat-turtle`.
    if (dataset.learningEvents.length > 0) {
        await db.learningEvents.bulkAdd(dataset.learningEvents);
    }
    if (dataset.objectiveMastery.length > 0) {
        await db.objectiveMastery.bulkPut(dataset.objectiveMastery);
    }
    if (dataset.mistakes.length > 0) {
        await db.mistakes.bulkAdd(dataset.mistakes);
    }
    await db.playerProfile.put({ ...dataset.playerProfile, id: 1 });

    // 3. Record active synthetic sandbox metadata and optional 12 validated synthetic receipts.
    const state: ActiveSandboxState = {
        active: true,
        synthetic: true,
        personaId,
        seatId: SANDBOX_SEAT_ID,
        activatedAt: now
    };
    writeStorage(SANDBOX_STATE_STORAGE_KEY, JSON.stringify(state));
    if (dataset.classroomReceipts.length > 0) {
        writeStorage(SANDBOX_RECEIPTS_STORAGE_KEY, JSON.stringify(dataset.classroomReceipts));
    } else {
        removeStorage(SANDBOX_RECEIPTS_STORAGE_KEY);
    }

    dispatchSandboxChanged();
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('wordquest:learning-evidence-updated'));
    }

    return {
        personaId,
        seatId: SANDBOX_SEAT_ID,
        eventCount: dataset.learningEvents.length,
        mistakeCount: dataset.mistakes.length,
        receiptCount: dataset.classroomReceipts.length
    };
}

/**
 * Exits the Evaluator Sandbox: clears synthetic sandbox metadata (and wipes `seat-turtle` by
 * default), then switches back to `seat-default` without touching any Default Desk records.
 */
export async function exitSandboxToDefaultDesk(options: { clearSandboxSeat?: boolean } = {}): Promise<void> {
    const { clearSandboxSeat = true } = options;
    removeStorage(SANDBOX_STATE_STORAGE_KEY);
    removeStorage(SANDBOX_RECEIPTS_STORAGE_KEY);

    if (clearSandboxSeat) {
        await switchActiveSeat(SANDBOX_SEAT_ID);
        await resetActiveSeatData();
    }

    await switchActiveSeat(DEFAULT_SEAT_ID);
    dispatchSandboxChanged();
}
