import type { Monster, QuestionMode } from '@/store/gameStore';
import type { LearningEventSource, SkillMasteryRecord } from '@/db/db';
import {
    modeForSupportLevel,
    selectSupportLevelForMastery,
    type AttemptKind,
    type SupportLevel
} from '@/lib/data/learningObjectives';
import { canonicalizeObjectiveForQuestion } from '@/lib/data/learningTaskContract';
import { buildBossGateVariants } from './bossGateVariants';
import type { AdaptiveScaffoldDecision } from '@/lib/data/adaptiveScaffolding';
import {
    buildLearningEvidenceMetadata,
    resolveAssessmentRole
} from '@/lib/data/learningEvidenceContract';

export type QuestionInput = Partial<Monster> & {
    id: number;
    type: Monster['type'];
    question: string;
    options: string[];
    correct_index: number;
    explanation: string;
};

export type SkillStatsMap = Record<string, { correct: number; total: number }>;

const MASTERY_STATE_RANK: Record<SkillMasteryRecord['state'], number> = {
    new: 0,
    learning: 1,
    consolidated: 2,
    mastered: 3
};

export const defaultModeForIndex = (index: number): QuestionMode => {
    const bucket = index % 10;
    if (bucket < 5) return 'choice';
    if (bucket < 8) return 'typing';
    return 'fill-blank';
};

export const applyQuestionDefaults = (
    question: QuestionInput,
    index = 0
): Monster => {
    const safeCorrectIndex = question.correct_index >= 0 && question.correct_index < question.options.length
        ? question.correct_index
        : 0;
    const canonical = canonicalizeObjectiveForQuestion({
        suggestedObjectiveId: question.learningObjectiveId,
        skillTag: question.skillTag,
        type: question.type,
        question: question.question,
        sourceContextSpan: question.sourceContextSpan,
        learningTask: question.learningTask
    });
    const objectiveId = canonical.objectiveId;
    const supportLevel = question.supportLevel ?? 3;
    const mode = question.questionMode || modeForSupportLevel(supportLevel) || defaultModeForIndex(index);
    const fallbackCorrect = question.options[safeCorrectIndex] || '';
    const providedAnswer = question.correctAnswer?.trim();
    const correctAnswer = providedAnswer || fallbackCorrect;
    const evidenceMetadata = buildLearningEvidenceMetadata({
        ...question,
        learningObjectiveId: objectiveId,
        objectiveClassificationStatus: canonical.status,
        objectiveCatalogVersion: canonical.catalogVersion,
        assessmentRole: resolveAssessmentRole(question)
    });

    return {
        ...question,
        correct_index: safeCorrectIndex,
        skillTag: question.skillTag || `${question.type}_core`,
        difficulty: question.difficulty || 'medium',
        questionMode: mode,
        correctAnswer,
        learningObjectiveId: objectiveId,
        objectiveConfidence: question.objectiveConfidence ?? canonical.confidence,
        ...evidenceMetadata,
        supportLevel,
        attemptKind: question.attemptKind,
        causeTag: question.causeTag,
        hp: question.isBoss ? 3 : 1,
        maxHp: question.isBoss ? 3 : 1,
        element: question.type === 'grammar' ? 'water' : question.type === 'vocab' ? 'fire' : 'grass',
        sourceContextSpan: question.sourceContextSpan || 'mission'
    } as Monster;
};

export const attemptKindForQuestion = (
    source: LearningEventSource,
    question: Monster,
    supportLevel: SupportLevel
): AttemptKind => {
    if (source === 'srs') return 'review';
    if (question.attemptKind) return question.attemptKind;
    if (question.sourceContextSpan === 'diagnostic') return 'diagnostic';
    if (supportLevel === 0 || question.isBoss) return 'transfer';
    return 'practice';
};

export const applyLearningMetadataForSource = (
    question: Monster,
    source: LearningEventSource,
    mastery?: SkillMasteryRecord
): Monster => {
    const baseSupport = question.supportLevel ?? selectSupportLevelForMastery(mastery);
    const supportLevel = question.sourceContextSpan === 'revenge'
        ? Math.min(3, baseSupport + 1) as SupportLevel
        : baseSupport;
    const canonical = canonicalizeObjectiveForQuestion({
        suggestedObjectiveId: question.learningObjectiveId,
        skillTag: question.skillTag,
        type: question.type,
        question: question.question,
        sourceContextSpan: question.sourceContextSpan,
        learningTask: question.learningTask
    });
    const learningObjectiveId = canonical.objectiveId;
    const attemptKind = attemptKindForQuestion(source, question, supportLevel);
    const evidenceMetadata = buildLearningEvidenceMetadata({
        ...question,
        learningObjectiveId,
        objectiveClassificationStatus: canonical.status,
        objectiveCatalogVersion: canonical.catalogVersion,
        assessmentRole: resolveAssessmentRole({
            assessmentRole: question.assessmentRole,
            attemptKind,
            isImmediateRepair: question.isImmediateRepair
        })
    });
    return {
        ...question,
        learningObjectiveId,
        objectiveConfidence: question.objectiveConfidence ?? canonical.confidence,
        ...evidenceMetadata,
        supportLevel,
        attemptKind,
        questionMode: question.questionMode || modeForSupportLevel(supportLevel),
        correctAnswer: question.correctAnswer || question.options[question.correct_index] || ''
    };
};

export const buildImmediateRepairQuestion = (
    question: Monster,
    selectedOption: string,
    index = 0
): Monster => {
    const correctAnswer = question.correctAnswer || question.options[question.correct_index] || '';
    const supportLevel = Math.min(3, Math.max(2, (question.supportLevel ?? 2) + 1)) as SupportLevel;
    const distractors = question.options
        .filter((option) => option && option !== correctAnswer && option !== selectedOption)
        .slice(0, 3);
    const options = Array.from(new Set([correctAnswer, selectedOption, ...distractors].filter(Boolean)));
    const safeOptions = options.length >= 2 ? options : [correctAnswer, selectedOption || 'Not this answer'].filter(Boolean);

    return applyQuestionDefaults({
        id: question.id + 1000000 + index,
        type: question.type,
        question: buildRepairQuestionText(question),
        options: safeOptions,
        correct_index: 0,
        explanation: question.explanation,
        hint: question.hint || (correctAnswer ? `Start with "${correctAnswer.slice(0, 1)}".` : undefined),
        skillTag: question.skillTag,
        difficulty: question.difficulty,
        correctAnswer,
        learningObjectiveId: question.learningObjectiveId,
        objectiveConfidence: question.objectiveConfidence,
        supportLevel,
        attemptKind: 'practice',
        causeTag: question.causeTag,
        isImmediateRepair: true,
        // Preserve the construct identity (P04): when this repair succeeds, the
        // Twin Verification Check picker needs the exact equivalence group and the
        // original context to avoid, so the twin is a strictly new instance.
        equivalenceGroup: question.equivalenceGroup,
        itemFamilyId: question.itemFamilyId,
        contextId: question.contextId,
        sourceContextSpan: repairSourceContextSpan(question),
        learningRunId: question.learningRunId,
        learningRunNodeId: question.learningRunNodeId,
        learningRunEncounterType: question.learningRunEncounterType,
        learningRunStrategyId: question.learningRunStrategyId,
        // A mechanic item re-renders its own content from the interaction payload, so the
        // repair round stays the same authentic task (with more support) instead of
        // collapsing into a text-only cloze.
        interactionPayload: question.interactionPayload,
        // Mechanic items keep the renderer their interaction needs (Evidence Highlight answers
        // through the choice grid); the raised support level is the scaffold, not a mode change.
        ...(question.interactionPayload ? { questionMode: question.questionMode } : {}),
        // The repair round keeps the diagnostic coaching, keyed as it is by option text: if the
        // learner falls for the same trap again, Lumi can still name exactly why it tempted them.
        distractorFeedback: question.distractorFeedback,
        // A repair re-asks the same construct with more support; keep the
        // contract so a practice-only form task cannot leak into mastery here.
        learningTask: question.learningTask
            ? { ...question.learningTask, encounterRole: 'repair' }
            : undefined
    }, index);
};

const GENERIC_SOURCE_CONTEXT_SPAN_REGEX = /^(?:mission|daily_plan|srs|battle|revenge|diagnostic|immediate_repair|sanitized_fallback|boss_gate_(?:recognition|application|transfer))$/i;

const repairSourceContextSpan = (question: Monster) => {
    const span = question.sourceContextSpan?.trim().replace(/\s+/g, ' ');
    if (!span || GENERIC_SOURCE_CONTEXT_SPAN_REGEX.test(span)) return 'immediate_repair';
    return span;
};

const buildRepairQuestionText = (question: Monster) => {
    const originalQuestion = shortQuestionText(question.question);
    // Mechanic items keep their authored stem: the interaction component renders the
    // passage / tokens / tiles itself, and the authored stem is already self-contained
    // for the text-only SRS re-serve path.
    if (question.interactionPayload) return originalQuestion;
    const sourceContextSpan = repairSourceContextSpan(question);
    const correctAnswer = question.correctAnswer || question.options[question.correct_index] || '';

    if (sourceContextSpan !== 'immediate_repair' && (question.type === 'reading' || question.learningObjectiveId?.startsWith('reading'))) {
        if (/^read\s*:/i.test(originalQuestion)) {
            return `Try again: ${originalQuestion}`;
        }
        return `Read: "${sourceContextSpan}" ${originalQuestion}`;
    }

    if (sourceContextSpan !== 'immediate_repair' && correctAnswer) {
        const target = repairBlankTarget(question, correctAnswer, sourceContextSpan);
        if (target) {
            const cloze = sourceContextSpan.replace(quoteRegex(target), '___');
            return `Try this clue: Read: "${cloze}" Choose the missing answer.`;
        }
    }

    if (/^read\s*:/i.test(originalQuestion)) {
        return `Try again: ${originalQuestion}`;
    }

    return `Try again: ${originalQuestion}`;
};

const repairBlankTarget = (question: Monster, correctAnswer: string, sourceContextSpan: string) => {
    if (quoteRegex(correctAnswer).test(sourceContextSpan)) return correctAnswer;
    const quotedTarget = question.question.match(/["']([A-Za-z][A-Za-z'-]*)["']/)?.[1];
    if (quotedTarget && quoteRegex(quotedTarget).test(sourceContextSpan)) return quotedTarget;
    return undefined;
};

const shortQuestionText = (question: string) => {
    const trimmed = question.trim().replace(/\s+/g, ' ');
    if (trimmed.length <= 120) return trimmed;
    return `${trimmed.slice(0, 117)}...`;
};

const quoteRegex = (value: string): RegExp =>
    new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');

export function expandBossGateQuestions(questions: Monster[]): Monster[] {
    return questions.flatMap((question) => {
        if (!question.isBoss || question.bossTotalStages) return [question];
        return buildBossGateVariants(question);
    });
}

export const getSkillKey = (question: Monster) => question.skillTag || `${question.type}_${question.difficulty || 'medium'}`;

const accuracyFor = (stats: SkillStatsMap, question: Monster) => {
    const key = getSkillKey(question);
    const data = stats[key];
    if (!data || data.total === 0) return 0;
    return data.correct / data.total;
};

const masteryPressure = (mastery?: SkillMasteryRecord) => {
    if (!mastery) return 2.5;
    if (mastery.state === 'new') return 2.8;
    if (mastery.state === 'learning') return 2.2;
    if (mastery.state === 'consolidated') return 1.2;
    return 0.5;
};

export function computeSkillPriority(
    question: Monster,
    stats: SkillStatsMap,
    masteryBySkill: Record<string, SkillMasteryRecord>,
    reviewRiskBySkill: Record<string, number>,
    recentMistakeBySkill: Record<string, number>
): number {
    const key = getSkillKey(question);
    const accuracy = accuracyFor(stats, question);
    const accuracyPressure = 1 - accuracy;
    const mastery = masteryBySkill[key];
    const masteryScore = masteryPressure(mastery);
    const reviewRisk = Math.min(3, reviewRiskBySkill[key] || 0);
    const recentMistakes = Math.min(3, recentMistakeBySkill[key] || 0);
    const difficultyWeight = question.difficulty === 'hard' ? 0.8 : question.difficulty === 'medium' ? 0.4 : 0.1;
    return masteryScore + accuracyPressure + reviewRisk + recentMistakes + difficultyWeight;
}

const sameTargetFamily = (a: Monster, b: Monster): boolean =>
    Boolean(a.learningTask && b.learningTask && a.itemFamilyId && a.itemFamilyId === b.itemFamilyId);

/**
 * After priority sorting, two items of the same contract-carrying target can
 * end up adjacent (same skill tag sorts together), including across the
 * answered-head boundary. Move the later item to the first conflict-free
 * slot. Only applies to questions that carry a task contract, so legacy
 * question ordering is unchanged.
 */
function spreadAdjacentSameTarget(tail: Monster[], preceding?: Monster): Monster[] {
    const next = [...tail];
    const conflictAt = (index: number): boolean => {
        const left = index === 0 ? preceding : next[index - 1];
        return Boolean(left && next[index] && sameTargetFamily(left, next[index]));
    };

    let index = 0;
    while (index < next.length) {
        if (!conflictAt(index)) {
            index += 1;
            continue;
        }
        const family = next[index].itemFamilyId as string;
        const [moved] = next.splice(index, 1);
        let insertAt = -1;
        for (let p = index; p <= next.length; p += 1) {
            const leftOk = p === 0
                ? (!preceding || preceding.itemFamilyId !== family)
                : next[p - 1].itemFamilyId !== family;
            const rightOk = p === next.length || next[p].itemFamilyId !== family;
            if (leftOk && rightOk) {
                insertAt = p;
                break;
            }
        }
        if (insertAt === -1) {
            // No conflict-free slot exists; keep the original adjacency.
            next.splice(index, 0, moved);
            index += 1;
        } else {
            next.splice(insertAt, 0, moved);
            // Stay at this index: the item that slid into it may also conflict.
        }
    }
    return next;
}

/**
 * Twin Verification Checks (P04) are scheduled at a fixed delay from the repair
 * they verify, so priority sorting must leave them anchored at their index.
 * Their positions are captured before anything moves; the other upcoming items
 * are sorted and spread into the remaining slots.
 */
function anchorTwinRepairChecks(
    tail: Monster[],
    head: Monster[],
    compare: (a: Monster, b: Monster) => number
): Monster[] {
    const anchored = new Map<number, Monster>();
    tail.forEach((question, index) => {
        if (question.isTwinRepairCheck) anchored.set(index, question);
    });

    const movable = tail.filter((question) => !question.isTwinRepairCheck);
    movable.sort(compare);
    const sorted = spreadAdjacentSameTarget(movable, head[head.length - 1]);

    const next: Monster[] = [];
    let cursor = 0;
    for (let index = 0; index < tail.length; index += 1) {
        const twin = anchored.get(index);
        next.push(twin ?? sorted[cursor++]);
    }
    return next;
}

export const reorderQuestionsBySkill = (
    questions: Monster[],
    currentIndex: number,
    stats: SkillStatsMap,
    masteryBySkill: Record<string, SkillMasteryRecord>,
    reviewRiskBySkill: Record<string, number>,
    recentMistakeBySkill: Record<string, number>
) => {
    if (currentIndex >= questions.length - 1) return questions;
    const head = questions.slice(0, currentIndex + 1);
    const tail = [...questions.slice(currentIndex + 1)];
    const byPriorityDesc = (a: Monster, b: Monster) =>
        computeSkillPriority(b, stats, masteryBySkill, reviewRiskBySkill, recentMistakeBySkill) -
        computeSkillPriority(a, stats, masteryBySkill, reviewRiskBySkill, recentMistakeBySkill);
    if (tail.some((question) => question.isTwinRepairCheck)) {
        return [...head, ...anchorTwinRepairChecks(tail, head, byPriorityDesc)];
    }
    tail.sort(byPriorityDesc);
    return [...head, ...spreadAdjacentSameTarget(tail, head[head.length - 1])];
};

const hasSameLearningTarget = (candidate: Monster, source: Monster) => {
    if (candidate.learningObjectiveId && source.learningObjectiveId) {
        return candidate.learningObjectiveId === source.learningObjectiveId;
    }
    return getSkillKey(candidate) === getSkillKey(source);
};

const modeForAdaptiveSupport = (question: Monster, supportLevel: SupportLevel): QuestionMode => {
    if (supportLevel === 3) return 'choice';
    if (supportLevel === 2) {
        return /_{2,}|\bblank\b/i.test(question.question) ? 'fill-blank' : 'choice';
    }
    return 'typing';
};

/**
 * Applies a decision only to a future item for the same learning target.
 * Transfer is never manufactured by relabelling a source-context practice item;
 * an existing reviewed transfer item is promoted instead.
 */
export function applyAdaptiveScaffoldDecision(
    questions: Monster[],
    currentIndex: number,
    currentQuestion: Monster,
    decision: AdaptiveScaffoldDecision
): Monster[] {
    if (
        currentIndex >= questions.length - 1 ||
        decision.reason === 'collect-more-evidence' ||
        decision.reason === 'transfer-confirmed' ||
        decision.transition === 'repair'
    ) {
        return questions;
    }

    const futureStart = currentIndex + 1;
    if (decision.transition === 'transfer') {
        const transferIndex = questions.findIndex((question, index) =>
            index >= futureStart &&
            !question.isBoss &&
            !question.isImmediateRepair &&
            !question.isTwinRepairCheck &&
            hasSameLearningTarget(question, currentQuestion) &&
            (question.attemptKind === 'transfer' || question.supportLevel === 0)
        );
        if (transferIndex < 0) return questions;
        if (transferIndex === futureStart) return questions;

        const next = [...questions];
        const [transferQuestion] = next.splice(transferIndex, 1);
        // A Twin Verification Check keeps its scheduled delay; the promoted item goes after it.
        let insertAt = futureStart;
        while (next[insertAt]?.isTwinRepairCheck) insertAt += 1;
        next.splice(insertAt, 0, transferQuestion);
        return next;
    }

    // A Twin Verification Check keeps its reviewed support level 1: it is a fixed
    // verification probe, not a candidate for fading or stepping up support.
    const targetIndex = questions.findIndex((question, index) =>
        index >= futureStart &&
        !question.isBoss &&
        !question.isImmediateRepair &&
        !question.isTwinRepairCheck &&
        question.attemptKind !== 'transfer' &&
        question.supportLevel !== 0 &&
        hasSameLearningTarget(question, currentQuestion)
    );
    if (targetIndex < 0) return questions;

    const target = questions[targetIndex];
    const next = [...questions];
    next[targetIndex] = {
        ...target,
        supportLevel: decision.nextSupportLevel,
        attemptKind: decision.nextAttemptKind,
        questionMode: modeForAdaptiveSupport(target, decision.nextSupportLevel)
    };
    return next;
}

export const formatSkillLabel = (skill: string) => skill.replace(/_/g, ' ');

export const isMasteryUpgrade = (fromState: SkillMasteryRecord['state'], toState: SkillMasteryRecord['state']) =>
    MASTERY_STATE_RANK[toState] > MASTERY_STATE_RANK[fromState];

export const findWeakSkill = (stats: SkillStatsMap) => {
    const sorted = Object.entries(stats)
        .filter(([, value]) => value.total >= 1)
        .sort((a, b) => (a[1].correct / a[1].total) - (b[1].correct / b[1].total));
    return sorted[0]?.[0];
};

export const getSkillSnapshot = (stats: SkillStatsMap, skillTag?: string) => {
    if (!skillTag) return null;
    const row = stats[skillTag];
    if (!row || row.total <= 0) return null;
    return {
        skillTag,
        attempts: row.total,
        accuracy: row.correct / row.total
    };
};

export const findBreakthroughSkill = (stats: SkillStatsMap) => {
    const weakest = findWeakSkill(stats);
    const snapshot = getSkillSnapshot(stats, weakest);
    if (!snapshot) return null;
    if (snapshot.attempts < 4 || snapshot.accuracy < 0.75) return null;
    return snapshot;
};
