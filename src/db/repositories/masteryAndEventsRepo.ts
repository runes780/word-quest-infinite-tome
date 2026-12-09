import { db } from '../schema';
import type {
    LearningEvent,
    LearningEventAttemptKind,
    LearningEventMode,
    LearningEventResult,
    LearningEventSupportLevel,
    MasteryAggregateSkillRow,
    MasteryAggregateSnapshot,
    MasteryState,
    ObjectiveAttemptsByMode,
    ObjectiveMasteryAggregateDomainRow,
    ObjectiveMasteryAggregateObjectiveRow,
    ObjectiveMasteryAggregateSnapshot,
    ObjectiveMasteryRecord,
    SkillMasteryRecord,
    StoredQuestionType
} from '../schema';
import {
    canonicalizeLearningObjective,
    getLearningObjective,
    type LearningObjectiveDomain,
    type ObjectiveClassificationStatus
} from '@/lib/data/learningObjectives';
import {
    evidenceStrengthForAttempt,
    isIndependentEvidence,
    resolveAssessmentRole,
    type AssessmentRole,
    type ContentReviewerStatus,
    type EvidenceStrength
} from '@/lib/data/learningEvidenceContract';
import { clamp, DAY_MS } from './sharedRepoHelpers';
import { syncWeeklyLearningTasks } from './profileAndTasksRepo';

/**
 * Learning-event logging, skill and objective mastery (pure updaters + DB
 * updaters + seeding), review risk, recent-mistake intensity and the mastery
 * aggregate snapshots.
 *
 * Dependency direction: `../schema`, `./sharedRepoHelpers` and
 * `./profileAndTasksRepo` (only `syncWeeklyLearningTasks`, called by
 * `logLearningEvent`). Must never import from `telemetryRepo` or
 * `fsrsAndCacheRepo`; FSRS cards are read through the `db` singleton.
 */

export async function logLearningEvent(event: Omit<LearningEvent, 'id' | 'timestamp'> & { timestamp?: number }): Promise<void> {
    const payload: LearningEvent = {
        ...event,
        timestamp: event.timestamp ?? Date.now()
    };
    await db.learningEvents.add(payload);
    if (payload.eventType === 'answer' || payload.eventType === 'session_complete') {
        try {
            await syncWeeklyLearningTasks(payload.timestamp);
        } catch (error) {
            console.error('syncWeeklyLearningTasks error', error);
        }
    }
}

function masteryStateFromScore(score: number, attempts: number, accuracy: number): MasteryState {
    if (attempts < 3) return 'new';
    if (score >= 86 && attempts >= 10 && accuracy >= 0.86) return 'mastered';
    if (score >= 68 && attempts >= 6 && accuracy >= 0.72) return 'consolidated';
    if (score >= 35) return 'learning';
    return 'new';
}

function smoothAccuracy(correct: number, attempts: number): number {
    // Beta prior (alpha=2,beta=2) to reduce volatility for low-sample skills.
    return (correct + 2) / (attempts + 4);
}

function transitionMasteryState(
    previousState: MasteryState,
    score: number,
    attempts: number,
    smoothedAccuracy: number
): MasteryState {
    if (attempts < 3) return 'new';

    if (previousState === 'mastered') {
        if (score < 74 || smoothedAccuracy < 0.72) return 'consolidated';
        return 'mastered';
    }

    if (previousState === 'consolidated') {
        if (score >= 86 && attempts >= 10 && smoothedAccuracy >= 0.86) return 'mastered';
        if (score < 52 || smoothedAccuracy < 0.58) return 'learning';
        return 'consolidated';
    }

    if (previousState === 'learning') {
        if (score >= 68 && attempts >= 6 && smoothedAccuracy >= 0.72) return 'consolidated';
        if (score < 22 && attempts >= 4) return 'new';
        return 'learning';
    }

    if (score >= 35 && attempts >= 3) return 'learning';
    return 'new';
}

export function computeMasteryUpdate(input: {
    previousScore: number;
    previousState: MasteryState;
    attempts: number;
    correct: number;
    result: LearningEventResult;
}): { score: number; state: MasteryState; smoothedAccuracy: number; } {
    const { previousScore, previousState, attempts, correct, result } = input;
    const smoothed = smoothAccuracy(correct, attempts);
    const targetScore = Math.round(smoothed * 100);
    const weight = attempts < 8 ? 0.35 : 0.55;
    const resultBias = result === 'correct' ? 4 : -5;
    const score = clamp(Math.round(previousScore * (1 - weight) + targetScore * weight + resultBias), 0, 100);
    const state = transitionMasteryState(previousState, score, attempts, smoothed);
    return {
        score,
        state,
        smoothedAccuracy: smoothed
    };
}

function emptyAttemptsByMode(): ObjectiveAttemptsByMode {
    return { choice: 0, 'fill-blank': 0, typing: 0 };
}

function objectiveModeWeight(mode?: LearningEventMode): number {
    if (mode === 'typing') return 1.08;
    if (mode === 'fill-blank') return 0.92;
    return 0.68;
}

function objectiveStateFromEvidence(input: {
    previousState: MasteryState;
    score: number;
    qualifiedAttempts: number;
    qualifiedAccuracy: number;
    independentAttempts: number;
    delayedProbeAttempts: number;
    delayedProbeAccuracy: number;
    transferAttempts: number;
    transferAccuracy: number;
    confidence: number;
}): MasteryState {
    const {
        previousState,
        score,
        qualifiedAttempts,
        qualifiedAccuracy,
        independentAttempts,
        delayedProbeAttempts,
        delayedProbeAccuracy,
        transferAttempts,
        transferAccuracy,
        confidence
    } = input;
    if (qualifiedAttempts < 3 || confidence < 0.18) return 'new';

    if (previousState === 'mastered') {
        if (score < 74 || qualifiedAccuracy < 0.7 || confidence < 0.5) return 'consolidated';
        return 'mastered';
    }

    if (score >= 86 && qualifiedAttempts >= 10 && independentAttempts >= 3 && qualifiedAccuracy >= 0.84 &&
        delayedProbeAttempts >= 2 && delayedProbeAccuracy >= 0.75 && transferAttempts >= 2 &&
        transferAccuracy >= 0.75 && confidence >= 0.68) {
        return 'mastered';
    }
    if (score >= 68 && qualifiedAttempts >= 6 && independentAttempts >= 3 && qualifiedAccuracy >= 0.68 && confidence >= 0.42) {
        return 'consolidated';
    }
    if (score >= 32 || previousState === 'learning') return 'learning';
    return 'new';
}

export function computeObjectiveMasteryUpdate(input: {
    previousScore: number;
    previousState: MasteryState;
    attempts: number;
    correct: number;
    qualifiedAttempts?: number;
    qualifiedCorrect?: number;
    independentAttempts?: number;
    attemptsByMode: ObjectiveAttemptsByMode;
    transferAttempts: number;
    transferCorrect: number;
    delayedProbeAttempts?: number;
    delayedProbeCorrect?: number;
    hintCount: number;
    result: LearningEventResult;
    mode?: LearningEventMode;
    attemptKind?: LearningEventAttemptKind;
    supportLevel?: LearningEventSupportLevel;
    latencyMs?: number;
    evidenceStrength?: EvidenceStrength;
}): { score: number; state: MasteryState; confidence: number; hintRate: number; nextReviewDelayMs: number; } {
    const smoothed = smoothAccuracy(input.correct, input.attempts);
    const qualifiedAttempts = input.qualifiedAttempts ?? input.attempts;
    const qualifiedCorrect = input.qualifiedCorrect ?? input.correct;
    const qualifiedAccuracy = smoothAccuracy(qualifiedCorrect, qualifiedAttempts);
    const independentAttempts = input.independentAttempts ?? qualifiedAttempts;
    const delayedProbeAttempts = input.delayedProbeAttempts ?? 0;
    const delayedProbeCorrect = input.delayedProbeCorrect ?? 0;
    const delayedProbeAccuracy = delayedProbeAttempts > 0 ? delayedProbeCorrect / delayedProbeAttempts : 0;
    const evidenceStrength = input.evidenceStrength || (
        input.hintCount > 0 || (input.supportLevel ?? 3) >= 2
            ? 'supported'
            : input.attemptKind === 'transfer'
                ? 'transfer-independent'
                : 'independent'
    );
    const independentEvidence = isIndependentEvidence(evidenceStrength);
    const modeWeight = objectiveModeWeight(input.mode);
    const isTransfer = input.attemptKind === 'transfer';
    const transferAccuracy = input.transferAttempts > 0 ? input.transferCorrect / input.transferAttempts : 0;
    const transferBoost = isTransfer && input.result === 'correct' ? 7 : transferAccuracy * 8;
    const supportPenalty = typeof input.supportLevel === 'number' ? (input.supportLevel / 3) * 7 : 3;
    const hintRate = input.attempts > 0 ? input.hintCount / input.attempts : 0;
    const hintPenalty = Math.min(12, hintRate * 24);
    const latencyPenalty = input.latencyMs && input.latencyMs > 20_000 ? 5 : input.latencyMs && input.latencyMs > 12_000 ? 2 : 0;
    const resultBias = input.result === 'correct' ? 4 * modeWeight : -7;
    const evidenceAccuracy = independentEvidence ? qualifiedAccuracy : smoothed;
    const targetScore = clamp(Math.round((evidenceAccuracy * 100 * modeWeight) + transferBoost - supportPenalty - hintPenalty - latencyPenalty), 0, 100);
    const baseWeight = qualifiedAttempts < 8 ? 0.34 : 0.5;
    const weight = independentEvidence ? baseWeight : Math.min(0.16, baseWeight);
    const rawScore = clamp(Math.round(input.previousScore * (1 - weight) + targetScore * weight + resultBias * (independentEvidence ? 1 : 0.35)), 0, 100);
    const score = independentEvidence ? rawScore : Math.min(67, rawScore);

    const productiveAttempts = (input.attemptsByMode.typing || 0) + (input.attemptsByMode['fill-blank'] || 0);
    const productiveRatio = input.attempts > 0 ? productiveAttempts / input.attempts : 0;
    const transferRatio = input.attempts > 0 ? input.transferAttempts / input.attempts : 0;
    const confidence = clamp(
        Number((Math.min(1, qualifiedAttempts / 10) * 0.35 +
            productiveRatio * 0.25 +
            transferRatio * 0.25 +
            Math.min(1, qualifiedAccuracy) * 0.2 -
            hintRate * 0.18 -
            ((input.supportLevel || 0) / 3) * 0.08).toFixed(3)),
        0.05,
        0.98
    );

    const state = objectiveStateFromEvidence({
        previousState: input.previousState,
        score,
        qualifiedAttempts,
        qualifiedAccuracy,
        independentAttempts,
        delayedProbeAttempts,
        delayedProbeAccuracy,
        transferAttempts: input.transferAttempts,
        transferAccuracy,
        confidence
    });

    const nextReviewDelayMs = confidence >= 0.72 && score >= 80
        ? 6 * DAY_MS
        : confidence >= 0.42 && score >= 60
            ? 3 * DAY_MS
            : DAY_MS;

    return { score, state, confidence, hintRate, nextReviewDelayMs };
}

export async function updateObjectiveMastery(input: {
    objectiveId?: string | null;
    skillTag?: string | null;
    type?: StoredQuestionType;
    question?: string | null;
    result: LearningEventResult;
    mode?: LearningEventMode;
    attemptKind?: LearningEventAttemptKind;
    supportLevel?: LearningEventSupportLevel;
    hintUsed?: boolean;
    latencyMs?: number;
    evidenceStrength?: EvidenceStrength;
    assessmentRole?: AssessmentRole;
    reviewerStatus?: ContentReviewerStatus;
    objectiveClassificationStatus?: ObjectiveClassificationStatus;
    questionHash?: string;
    dedupeWithinMs?: number;
    now?: number;
}): Promise<ObjectiveMasteryRecord | null> {
    const now = input.now ?? Date.now();
    const objectiveId = getLearningObjective(input.objectiveId)?.objectiveId || canonicalizeLearningObjective({
        suggestedObjectiveId: input.objectiveId,
        skillTag: input.skillTag,
        type: input.type,
        question: input.question
    }).objectiveId;
    if (!objectiveId) return null;
    const assessmentRole = resolveAssessmentRole({
        assessmentRole: input.assessmentRole,
        attemptKind: input.attemptKind
    });
    const evidenceStrength = input.evidenceStrength || evidenceStrengthForAttempt({
        learningObjectiveId: objectiveId,
        objectiveClassificationStatus: input.objectiveClassificationStatus || 'canonical',
        assessmentRole,
        reviewerStatus: input.reviewerStatus || 'unreviewed',
        supportLevel: input.supportLevel,
        hintUsed: input.hintUsed,
        transferDistance: assessmentRole === 'transfer' ? 'near' : 'same-context'
    });
    if (evidenceStrength === 'no-credit') return null;
    const existing = await db.objectiveMastery.where('objectiveId').equals(objectiveId).first();
    const dedupeWithinMs = Math.min(
        7 * DAY_MS,
        Math.max(0, Number.isFinite(input.dedupeWithinMs) ? Number(input.dedupeWithinMs) : 0)
    );
    if (existing &&
        input.questionHash &&
        dedupeWithinMs > 0) {
        const cutoff = now - dedupeWithinMs;
        const duplicate = await db.learningEvents
            .where('questionHash')
            .equals(input.questionHash)
            .and((event) =>
                event.eventType === 'answer' &&
                event.learningObjectiveId === objectiveId &&
                event.timestamp >= cutoff &&
                event.timestamp <= now &&
                event.evidenceStrength !== undefined &&
                event.evidenceStrength !== 'no-credit'
            )
            .first();
        if (duplicate) return existing;
    }
    const attemptsByMode = { ...(existing?.attemptsByMode || emptyAttemptsByMode()) };
    const mode = input.mode || 'choice';
    attemptsByMode[mode] = (attemptsByMode[mode] || 0) + 1;

    const attempts = (existing?.attempts || 0) + 1;
    const correct = (existing?.correct || 0) + (input.result === 'correct' ? 1 : 0);
    const independentEvidence = isIndependentEvidence(evidenceStrength);
    const qualifiedAttempts = (existing?.qualifiedAttempts || 0) + (independentEvidence ? 1 : 0);
    const qualifiedCorrect = (existing?.qualifiedCorrect || 0) + (independentEvidence && input.result === 'correct' ? 1 : 0);
    const independentAttempts = (existing?.independentAttempts || 0) + (evidenceStrength === 'independent' ? 1 : 0);
    const isTransfer = evidenceStrength === 'transfer-independent';
    const transferAttempts = (existing?.transferAttempts || 0) + (isTransfer ? 1 : 0);
    const transferCorrect = (existing?.transferCorrect || 0) + (isTransfer && input.result === 'correct' ? 1 : 0);
    const isDelayedProbe = evidenceStrength === 'delayed-independent';
    const delayedProbeAttempts = (existing?.delayedProbeAttempts || 0) + (isDelayedProbe ? 1 : 0);
    const delayedProbeCorrect = (existing?.delayedProbeCorrect || 0) + (isDelayedProbe && input.result === 'correct' ? 1 : 0);
    const hintCount = (existing?.hintCount || 0) + (input.hintUsed ? 1 : 0);

    const update = computeObjectiveMasteryUpdate({
        previousScore: existing?.score ?? 20,
        previousState: existing?.state || 'new',
        attempts,
        correct,
        qualifiedAttempts,
        qualifiedCorrect,
        independentAttempts,
        attemptsByMode,
        transferAttempts,
        transferCorrect,
        delayedProbeAttempts,
        delayedProbeCorrect,
        hintCount,
        result: input.result,
        mode,
        attemptKind: input.attemptKind,
        supportLevel: input.supportLevel,
        latencyMs: input.latencyMs,
        evidenceStrength
    });

    const nextRecord: ObjectiveMasteryRecord = {
        id: existing?.id,
        objectiveId,
        score: update.score,
        state: update.state,
        attempts,
        correct,
        qualifiedAttempts,
        qualifiedCorrect,
        independentAttempts,
        attemptsByMode,
        transferAttempts,
        transferCorrect,
        delayedProbeAttempts,
        delayedProbeCorrect,
        hintCount,
        hintRate: update.hintRate,
        lastReviewedAt: now,
        nextReviewAt: now + update.nextReviewDelayMs,
        confidence: update.confidence,
        updatedAt: now,
        evidenceModelVersion: 1
    };

    if (existing?.id) {
        await db.objectiveMastery.update(existing.id, nextRecord);
        return nextRecord;
    }

    const id = await db.objectiveMastery.add(nextRecord);
    return { ...nextRecord, id };
}

export async function updateSkillMastery(skillTag: string, result: LearningEventResult): Promise<SkillMasteryRecord> {
    const now = Date.now();
    const existing = await db.skillMastery.where('skillTag').equals(skillTag).first();

    const attempts = (existing?.attempts || 0) + 1;
    const correct = (existing?.correct || 0) + (result === 'correct' ? 1 : 0);
    const previousScore = existing?.score ?? 20;
    const previousState = existing?.state || 'new';
    const { score, state } = computeMasteryUpdate({
        previousScore,
        previousState,
        attempts,
        correct,
        result
    });

    const nextRecord: SkillMasteryRecord = {
        id: existing?.id,
        skillTag,
        score,
        state,
        attempts,
        correct,
        lastReviewedAt: now,
        updatedAt: now
    };

    if (existing?.id) {
        await db.skillMastery.update(existing.id, nextRecord);
        return nextRecord;
    }

    const id = await db.skillMastery.add(nextRecord);
    return { ...nextRecord, id };
}

export async function getSkillMasteryMap(skillTags?: string[]): Promise<Record<string, SkillMasteryRecord>> {
    const rows = skillTags && skillTags.length > 0
        ? await db.skillMastery.where('skillTag').anyOf(skillTags).toArray()
        : await db.skillMastery.toArray();

    return rows.reduce((acc, row) => {
        acc[row.skillTag] = row;
        return acc;
    }, {} as Record<string, SkillMasteryRecord>);
}

export async function seedSkillMasteryFromLearningEvents(): Promise<number> {
    const existingCount = await db.skillMastery.count();
    if (existingCount > 0) return 0;

    const events = await db.learningEvents
        .where('eventType')
        .equals('answer')
        .toArray();

    const grouped = new Map<string, { attempts: number; correct: number; lastTs: number }>();
    events.forEach((event) => {
        if (!event.skillTag || !event.result) return;
        const bucket = grouped.get(event.skillTag) || { attempts: 0, correct: 0, lastTs: 0 };
        bucket.attempts += 1;
        bucket.correct += event.result === 'correct' ? 1 : 0;
        bucket.lastTs = Math.max(bucket.lastTs, event.timestamp);
        grouped.set(event.skillTag, bucket);
    });

    const now = Date.now();
    const records: SkillMasteryRecord[] = Array.from(grouped.entries()).map(([skillTag, value]) => {
        const accuracy = smoothAccuracy(value.correct, value.attempts);
        const score = clamp(Math.round(accuracy * 100), 0, 100);
        return {
            skillTag,
            attempts: value.attempts,
            correct: value.correct,
            score,
            state: masteryStateFromScore(score, value.attempts, accuracy),
            lastReviewedAt: value.lastTs || now,
            updatedAt: now
        };
    });

    if (records.length > 0) {
        await db.skillMastery.bulkPut(records);
    }
    return records.length;
}

export async function getSkillReviewRiskMap(skillTags: string[]): Promise<Record<string, number>> {
    if (!skillTags.length) return {};
    const now = Date.now();
    const dueCards = await db.fsrsCards
        .where('due')
        .belowOrEqual(now)
        .toArray();

    const riskMap: Record<string, number> = {};
    dueCards.forEach((card) => {
        if (!card.skillTag || !skillTags.includes(card.skillTag)) return;
        const overdueDays = Math.max(0, (now - card.due) / (24 * 60 * 60 * 1000));
        const weight = 1 + Math.min(2, overdueDays / 3);
        riskMap[card.skillTag] = (riskMap[card.skillTag] || 0) + weight;
    });

    return riskMap;
}

export async function getRecentMistakeIntensity(skillTags: string[], windowDays = 14): Promise<Record<string, number>> {
    if (!skillTags.length) return {};
    const cutoff = Date.now() - (windowDays * 24 * 60 * 60 * 1000);
    const rows = await db.mistakes
        .where('timestamp')
        .aboveOrEqual(cutoff)
        .toArray();

    const result: Record<string, number> = {};
    rows.forEach((row) => {
        const key = row.skillTag;
        if (!key || !skillTags.includes(key)) return;
        result[key] = (result[key] || 0) + 1;
    });
    return result;
}

export async function getMasteryAggregateSnapshot(windowDays = 7): Promise<MasteryAggregateSnapshot> {
    const cutoff = Date.now() - (windowDays * 24 * 60 * 60 * 1000);
    const [events, masteryRows] = await Promise.all([
        db.learningEvents
            .where('timestamp')
            .aboveOrEqual(cutoff)
            .and((row) => row.eventType === 'answer')
            .toArray(),
        db.skillMastery.toArray()
    ]);

    const bucket = new Map<string, { attempts: number; correct: number }>();
    events.forEach((event) => {
        if (!event.skillTag || !event.result) return;
        const row = bucket.get(event.skillTag) || { attempts: 0, correct: 0 };
        row.attempts += 1;
        row.correct += event.result === 'correct' ? 1 : 0;
        bucket.set(event.skillTag, row);
    });

    const masteryMap = masteryRows.reduce((acc, row) => {
        acc[row.skillTag] = row;
        return acc;
    }, {} as Record<string, SkillMasteryRecord>);

    const bySkill: MasteryAggregateSkillRow[] = Array.from(bucket.entries())
        .map(([skillTag, row]) => {
            const mastery = masteryMap[skillTag];
            return {
                skillTag,
                attempts: row.attempts,
                correct: row.correct,
                smoothedAccuracy: smoothAccuracy(row.correct, row.attempts),
                currentState: mastery?.state || 'new',
                currentScore: mastery?.score ?? 20
            };
        })
        .sort((a, b) => {
            if (b.attempts !== a.attempts) return b.attempts - a.attempts;
            return b.currentScore - a.currentScore;
        });

    const totalAttempts = bySkill.reduce((sum, row) => sum + row.attempts, 0);
    const totalCorrect = bySkill.reduce((sum, row) => sum + row.correct, 0);
    const stateCounts: Record<MasteryState, number> = {
        new: 0,
        learning: 0,
        consolidated: 0,
        mastered: 0
    };
    masteryRows.forEach((row) => {
        stateCounts[row.state] += 1;
    });

    return {
        windowDays,
        totalAttempts,
        totalCorrect,
        bySkill,
        stateCounts
    };
}

export function computeObjectiveMasteryAggregateFromRows(
    rows: ObjectiveMasteryRecord[],
    windowDays = 14,
    now = Date.now()
): ObjectiveMasteryAggregateSnapshot {
    const byObjective: ObjectiveMasteryAggregateObjectiveRow[] = rows
        .map((row) => {
            const objective = getLearningObjective(row.objectiveId);
            return {
                objectiveId: row.objectiveId,
                title: objective?.title || row.objectiveId,
                domain: objective?.domain || 'vocab',
                score: row.score,
                state: row.state,
                attempts: row.attempts,
                correct: row.correct,
                qualifiedAttempts: row.qualifiedAttempts || 0,
                independentAttempts: row.independentAttempts || 0,
                confidence: row.confidence,
                transferAttempts: row.transferAttempts,
                delayedProbeAttempts: row.delayedProbeAttempts || 0,
                evidenceStatus: row.state === 'mastered'
                    ? 'retained' as const
                    : (row.independentAttempts || 0) >= (objective?.evidenceRequirements.minimumIndependentAttempts || 3)
                        ? 'developing' as const
                        : 'insufficient' as const,
                nextReviewAt: row.nextReviewAt
            };
        })
        .sort((a, b) => {
            if (a.state !== b.state) return a.score - b.score;
            return a.nextReviewAt - b.nextReviewAt;
        });

    const domainMap = new Map<LearningObjectiveDomain, ObjectiveMasteryAggregateDomainRow & { totalScore: number }>();
    byObjective.forEach((row) => {
        const existing = domainMap.get(row.domain) || {
            domain: row.domain,
            averageScore: 0,
            objectiveCount: 0,
            masteredCount: 0,
            learningCount: 0,
            totalScore: 0
        };
        existing.objectiveCount += 1;
        existing.totalScore += row.score;
        if (row.state === 'mastered') existing.masteredCount += 1;
        if (row.state === 'new' || row.state === 'learning') existing.learningCount += 1;
        existing.averageScore = Math.round(existing.totalScore / existing.objectiveCount);
        domainMap.set(row.domain, existing);
    });

    const stateCounts: Record<MasteryState, number> = {
        new: 0,
        learning: 0,
        consolidated: 0,
        mastered: 0
    };
    rows.forEach((row) => {
        stateCounts[row.state] += 1;
    });

    const averageScore = byObjective.length > 0
        ? Math.round(byObjective.reduce((sum, row) => sum + row.score, 0) / byObjective.length)
        : 0;

    return {
        windowDays,
        generatedAt: now,
        averageScore,
        byObjective,
        byDomain: Array.from(domainMap.values()).map(({ totalScore, ...row }) => {
            void totalScore;
            return row;
        }),
        stateCounts
    };
}

export async function getObjectiveMasteryAggregateSnapshot(windowDays = 14, now = Date.now()): Promise<ObjectiveMasteryAggregateSnapshot> {
    const cutoff = now - (windowDays * DAY_MS);
    const rows = await db.objectiveMastery
        .where('updatedAt')
        .aboveOrEqual(cutoff)
        .toArray();
    return computeObjectiveMasteryAggregateFromRows(rows, windowDays, now);
}
