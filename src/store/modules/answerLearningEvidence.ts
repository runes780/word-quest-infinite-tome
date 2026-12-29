import type {
    LearningEventResult,
    LearningEventSelfConfidence,
    LearningEventSource,
    logLearningEvent,
    reviewCard,
    updateObjectiveMastery
} from '@/db/db';
import type { LogMistakeArgs } from '@/lib/data/mistakes';
import type { LearningProgressReward } from '@/lib/data/learningProgressRewards';
import type { Monster, UserAnswer } from '@/store/types';
import type { AdaptiveScaffoldDecision } from '@/lib/data/adaptiveScaffolding';
import {
    buildLearningEvidenceMetadata,
    evidenceStrengthForAttempt,
    resolveAssessmentRole
} from '@/lib/data/learningEvidenceContract';
import { applyTaskContractToEvidenceStrength, canUpdateObjectiveMastery } from '@/lib/data/learningTaskContract';
import type { LinguisticStrategyId } from '@/lib/data/linguisticStrategies';
import { lookupBilingualDistractorFeedback } from '@/lib/data/distractorFeedback';
import { gremlinForObjective } from '@/lib/data/gremlins';

type LearningEventInput = Parameters<typeof logLearningEvent>[0];
type ObjectiveMasteryInput = Parameters<typeof updateObjectiveMastery>[0];
type ReviewRating = Parameters<typeof reviewCard>[1];
type ReviewQuestionData = NonNullable<Parameters<typeof reviewCard>[2]>;

interface AnswerIdentityInput {
    question: Monster;
    selectedOption: string;
    result: LearningEventResult;
    selfConfidence?: LearningEventSelfConfidence;
    questionHash: string;
    progressReward?: LearningProgressReward | null;
    hintUsed?: boolean;
    /**
     * Strategy Pouch tool opened before this answer (P06). Defense in depth: a strategy is a
     * guided clue, so it forces `hintUsed` wherever evidence strength is derived.
     */
    strategyUsed?: LinguisticStrategyId;
    scaffoldDecision?: AdaptiveScaffoldDecision;
    /** Answers already recorded in this session, used to detect answer exposure. */
    priorAnswers?: UserAnswer[];
}

/**
 * A Strategy Pouch tool counts as a hint for every evidence derivation: the store already
 * forces `hintUsed` when a strategy was used, and this keeps the evidence builder honest even
 * when a caller forgets to.
 */
export function effectiveHintUsed(hintUsed?: boolean, strategyUsed?: LinguisticStrategyId): boolean {
    return Boolean(hintUsed || strategyUsed);
}

interface AnswerLearningEvidenceInput extends AnswerIdentityInput {
    responseLatencyMs: number;
    source: LearningEventSource;
    isCritical: boolean;
}

export interface AnswerLearningEvidence {
    learningEvent: LearningEventInput;
    /**
     * Undefined when the question's task contract marks it practice-only (or
     * misaligned with its objective): such answers are still recorded as
     * events, review cards, and mistakes, but never reach the objective
     * mastery updater.
     */
    objectiveMastery?: ObjectiveMasteryInput;
    review: {
        questionHash: string;
        rating: ReviewRating;
        questionData: ReviewQuestionData;
    };
    masteryResult: LearningEventResult;
    mistake?: LogMistakeArgs;
}

/**
 * True when the learner already answered another item of the same target
 * family earlier in this session, which exposes the answer for later
 * same-source items. Only meaningful for contract-carrying questions.
 */
export function priorAnswerForSameTarget(
    question: Monster,
    priorAnswers: UserAnswer[] = []
): boolean {
    if (!question.learningTask) return false;
    const familyId = buildLearningEvidenceMetadata({
        ...question,
        assessmentRole: resolveAssessmentRole({
            assessmentRole: question.assessmentRole,
            attemptKind: question.attemptKind,
            isImmediateRepair: question.isImmediateRepair
        })
    }).itemFamilyId;
    return priorAnswers.some((answer) => answer.itemFamilyId === familyId);
}

/**
 * The misconception tag recorded for one answer (Red-Team P0-1 · CauseTag plumbing).
 *
 * A correct answer stays clean: it carries only an explicitly authored question-level tag, never a
 * diagnosis it did not earn. A wrong answer resolves, in order:
 *
 *   1. `question.causeTag` — an authored or mentor-assigned tag always wins (unchanged contract);
 *   2. the bilingual `distractorFeedback` entry for the exact wrong option the learner chose, so an
 *      authored trap (`goed` -> `distractor_trap`) reaches the learning event with zero AI mentor
 *      calls and zero manual tag injection;
 *   3. the first canonical `causeTags` entry of the Gremlin owning the item's objective, so an
 *      un-coached miss on a reviewed objective still lands on its Gremlin instead of being dropped
 *      from classroom heatmaps and Casebooks.
 *
 * Pure: no storage, no AI, no normalization beyond what the sanitized coaching map already carries.
 */
export function resolveAnswerCauseTag(
    question: Monster,
    selectedOption: string,
    result: LearningEventResult
): string | undefined {
    if (result !== 'wrong') return question.causeTag;
    return question.causeTag
        ?? lookupBilingualDistractorFeedback(question.distractorFeedback, selectedOption)?.causeTag
        ?? gremlinForObjective(question.learningObjectiveId)?.causeTags[0];
}

export function buildUserAnswer({
    question,
    selectedOption,
    result,
    selfConfidence,
    questionHash,
    progressReward,
    hintUsed,
    strategyUsed,
    scaffoldDecision,
    priorAnswers
}: AnswerIdentityInput): UserAnswer {
    const supported = effectiveHintUsed(hintUsed, strategyUsed);
    const evidenceMetadata = buildLearningEvidenceMetadata({
        ...question,
        assessmentRole: resolveAssessmentRole({
            assessmentRole: question.assessmentRole,
            attemptKind: question.attemptKind,
            isImmediateRepair: question.isImmediateRepair
        })
    });
    const evidenceStrength = applyTaskContractToEvidenceStrength(
        evidenceStrengthForAttempt({
            learningObjectiveId: question.learningObjectiveId,
            ...evidenceMetadata,
            supportLevel: question.supportLevel,
            hintUsed: supported
        }),
        question,
        { priorAnswerForSameTarget: priorAnswerForSameTarget(question, priorAnswers) }
    );
    return {
        questionId: question.id,
        questionText: question.question,
        userChoice: selectedOption,
        correctChoice: question.options[question.correct_index],
        isCorrect: result === 'correct',
        learningObjectiveId: question.learningObjectiveId,
        itemFamilyId: evidenceMetadata.itemFamilyId,
        assessmentRole: evidenceMetadata.assessmentRole,
        evidenceStrength,
        attemptKind: question.attemptKind,
        supportLevel: question.supportLevel,
        causeTag: resolveAnswerCauseTag(question, selectedOption, result),
        selfConfidence,
        questionHash,
        ...(supported ? { hintUsed: true } : {}),
        ...(scaffoldDecision
            ? {
                scaffoldTransition: scaffoldDecision.transition,
                scaffoldReason: scaffoldDecision.reason,
                nextSupportLevel: scaffoldDecision.nextSupportLevel,
                nextAttemptKind: scaffoldDecision.nextAttemptKind
            }
            : {}),
        ...(question.isImmediateRepair ? { isImmediateRepair: true } : {}),
        ...(question.learningRunId
            ? {
                learningRunId: question.learningRunId,
                learningRunNodeId: question.learningRunNodeId,
                learningRunEncounterType: question.learningRunEncounterType,
                learningRunStrategyId: question.learningRunStrategyId
            }
            : {}),
        ...(progressReward ? { progressReward } : {})
    };
}

export function buildAnswerLearningEvidence({
    question,
    selectedOption,
    result,
    questionHash,
    responseLatencyMs,
    source,
    isCritical,
    selfConfidence,
    progressReward,
    hintUsed,
    strategyUsed,
    scaffoldDecision,
    priorAnswers
}: AnswerLearningEvidenceInput): AnswerLearningEvidence {
    const supported = effectiveHintUsed(hintUsed, strategyUsed);
    const evidenceMetadata = buildLearningEvidenceMetadata({
        ...question,
        assessmentRole: resolveAssessmentRole({
            assessmentRole: question.assessmentRole,
            attemptKind: question.attemptKind,
            isImmediateRepair: question.isImmediateRepair
        })
    });
    const evidenceStrength = applyTaskContractToEvidenceStrength(
        evidenceStrengthForAttempt({
            learningObjectiveId: question.learningObjectiveId,
            ...evidenceMetadata,
            supportLevel: question.supportLevel,
            hintUsed: supported
        }),
        question,
        { priorAnswerForSameTarget: priorAnswerForSameTarget(question, priorAnswers) }
    );
    const sharedLearningMetadata = {
        skillTag: question.skillTag,
        learningObjectiveId: question.learningObjectiveId,
        objectiveConfidence: question.objectiveConfidence,
        ...evidenceMetadata,
        evidenceStrength,
        ...(question.learningTask ? { learningTask: question.learningTask } : {}),
        sourceContextSpan: question.sourceContextSpan,
        attemptKind: question.attemptKind,
        supportLevel: question.supportLevel,
        causeTag: resolveAnswerCauseTag(question, selectedOption, result),
        mode: question.questionMode,
        selfConfidence,
        progressRewardKind: progressReward?.kind,
        rewardXp: progressReward?.xp,
        rewardGold: progressReward?.gold,
        rewardCounted: progressReward?.counted,
        rewardProtectionReason: progressReward?.protectionReason,
        scaffoldTransition: scaffoldDecision?.transition,
        scaffoldReason: scaffoldDecision?.reason,
        nextSupportLevel: scaffoldDecision?.nextSupportLevel,
        nextAttemptKind: scaffoldDecision?.nextAttemptKind,
        ...(question.learningRunId
            ? {
                learningRunId: question.learningRunId,
                learningRunNodeId: question.learningRunNodeId,
                learningRunEncounterType: question.learningRunEncounterType,
                learningRunStrategyId: question.learningRunStrategyId
            }
            : {})
    };
    const questionData: ReviewQuestionData = {
        question: question.question,
        options: question.options,
        correct_index: question.correct_index,
        type: question.type,
        explanation: question.explanation,
        hint: question.hint,
        skillTag: question.skillTag,
        learningObjectiveId: question.learningObjectiveId,
        ...evidenceMetadata,
        sourceContextSpan: question.sourceContextSpan,
        questionMode: question.questionMode,
        correctAnswer: question.correctAnswer,
        // Kept on the FSRS card so an SRS re-serve of a practice-only form
        // item cannot later leak into objective mastery.
        ...(question.learningTask ? { learningTask: question.learningTask } : {})
    };

    return {
        learningEvent: {
            eventType: 'answer',
            questionId: question.id,
            questionHash,
            ...sharedLearningMetadata,
            result,
            hintUsed: supported,
            latencyMs: responseLatencyMs,
            source,
            // Local-only P06 telemetry (never on the review card, mistake record, or objective
            // mastery updater, and never in receipts/exports): which tool was opened, and
            // whether this was a delayed Twin Verification Check.
            ...(strategyUsed ? { strategyUsed } : {}),
            ...(question.isTwinRepairCheck ? { isTwinRepairCheck: true } : {})
        },
        ...(canUpdateObjectiveMastery(question)
            ? {
                objectiveMastery: {
                    objectiveId: question.learningObjectiveId,
                    skillTag: question.skillTag,
                    type: question.type,
                    question: question.question,
                    result,
                    mode: question.questionMode,
                    attemptKind: question.attemptKind,
                    supportLevel: question.supportLevel,
                    hintUsed: supported,
                    latencyMs: responseLatencyMs,
                    evidenceStrength,
                    assessmentRole: evidenceMetadata.assessmentRole,
                    reviewerStatus: evidenceMetadata.reviewerStatus,
                    objectiveClassificationStatus: evidenceMetadata.objectiveClassificationStatus
                }
            }
            : {}),
        review: {
            questionHash,
            rating: result === 'wrong' ? 'again' : isCritical ? 'easy' : 'good',
            questionData
        },
        masteryResult: result,
        ...(result === 'wrong'
            ? {
                mistake: {
                    questionId: question.id,
                    questionText: question.question,
                    wrongAnswer: selectedOption,
                    correctAnswer: question.options[question.correct_index],
                    explanation: question.explanation,
                    options: question.options,
                    correctIndex: question.correct_index,
                    type: question.type,
                    skillTag: question.skillTag
                }
            }
            : {})
    };
}
