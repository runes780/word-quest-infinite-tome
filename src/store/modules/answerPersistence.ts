import {
    logLearningEvent,
    reviewCard,
    updateObjectiveMastery,
    updatePlayerProfile,
    updateSkillMastery,
    type MasteryState,
    type SkillMasteryRecord
} from '@/db/db';
import { logMistake } from '@/lib/data/mistakes';
import type { LearningRunState } from '@/lib/data/learningRunEngine';
import { applyProgressionReward } from '@/store/modules/economyRewards';
import { isMasteryUpgrade } from '@/store/modules/questionFlow';
import type { AnswerLearningEvidence } from '@/store/modules/answerLearningEvidence';
import { updateAchievementStats } from '@/store/modules/achievementBridge';
import type { MasteryCelebration, StoreSet } from '@/store/types';

/**
 * Learning-evidence persistence for answered questions.
 *
 * Every write here is fire-and-forget on purpose: the battle flow never waits
 * on IndexedDB. The order inside a single answer is load-bearing and must not
 * be reordered:
 *   1. `logMistake` (wrong answers only, unawaited, as before)
 *   2. `reviewCard` schedules the FSRS card
 *   3. `updateObjectiveMastery` runs BEFORE `logLearningEvent`, because run-mode
 *      objective deduplication inspects prior events; a `finally` keeps the
 *      observable event even when the mastery write fails
 *   4. `updateSkillMastery` drives mastery celebrations and the upgrade reward
 */

/** In-session learning runs collapse repeated evidence of the same item within one day. */
export const LEARNING_RUN_DUPLICATE_EVIDENCE_WINDOW_MS = 24 * 60 * 60 * 1000;

export const masteryBonusByState: Record<MasteryState, { xp: number; gold: number }> = {
    new: { xp: 0, gold: 0 },
    learning: { xp: 8, gold: 6 },
    consolidated: { xp: 16, gold: 12 },
    mastered: { xp: 24, gold: 20 }
};

export function persistAnswerLearningEvidence(
    evidence: AnswerLearningEvidence,
    args: { activeLearningRun: LearningRunState | null; questionHash: string }
): void {
    const { activeLearningRun, questionHash } = args;
    if (evidence.mistake) {
        void logMistake(evidence.mistake);
    }
    reviewCard(
        evidence.review.questionHash,
        evidence.review.rating,
        evidence.review.questionData
    ).catch(console.error);
    // Run-mode objective deduplication inspects prior events, so update the
    // objective aggregate before appending the current observable event.
    // Practice-only form tasks stay out of the objective mastery updater.
    void (async () => {
        try {
            if (evidence.objectiveMastery) {
                await updateObjectiveMastery({
                    ...evidence.objectiveMastery,
                    ...(activeLearningRun
                        ? {
                            questionHash,
                            dedupeWithinMs: LEARNING_RUN_DUPLICATE_EVIDENCE_WINDOW_MS
                        }
                        : {})
                });
            }
        } finally {
            await logLearningEvent(evidence.learningEvent);
        }
    })().catch(console.error);
}

export interface MasteryUpgradeReward {
    previousState: MasteryState;
    /** Bonus XP/gold for a real upgrade outside a learning run; otherwise null. */
    reward: { xp: number; gold: number } | null;
    celebration: MasteryCelebration | null;
}

/**
 * Decides whether a skill-mastery transition is rewarded. The legacy skill record
 * drives celebrations and adaptive priority, but a learning run never pays the
 * bonus (its evidence is reported through the encounter summary instead).
 */
export function planMasteryUpgradeReward(args: {
    skillKey: string;
    previousState: MasteryState;
    nextState: MasteryState;
    isCorrect: boolean;
    activeLearningRun: LearningRunState | null;
    now: number;
}): MasteryUpgradeReward {
    const { skillKey, previousState, nextState, isCorrect, activeLearningRun, now } = args;
    const upgraded = isCorrect && isMasteryUpgrade(previousState, nextState);
    const reward = !activeLearningRun && upgraded ? masteryBonusByState[nextState] : null;
    const celebration: MasteryCelebration | null = reward
        ? {
            id: `mastery_${skillKey}_${now}`,
            skillTag: skillKey,
            fromState: previousState,
            toState: nextState,
            bonusXp: reward.xp,
            bonusGold: reward.gold,
            timestamp: now
        }
        : null;
    return { previousState, reward, celebration };
}

/**
 * Writes the skill-mastery record back to the store and applies the upgrade
 * reward when `planMasteryUpgradeReward` grants one. No-op for practice-only
 * form tasks, which never reach the mastery updaters.
 */
export function applySkillMasteryResult(
    evidence: AnswerLearningEvidence,
    args: {
        skillKey: string;
        isCorrect: boolean;
        activeLearningRun: LearningRunState | null;
        masteryBySkill: Record<string, SkillMasteryRecord>;
        set: StoreSet;
    }
): void {
    const { skillKey, isCorrect, activeLearningRun, masteryBySkill, set } = args;
    if (!evidence.objectiveMastery) return;

    updateSkillMastery(skillKey, evidence.masteryResult)
        .then((record) => {
            const { reward, celebration } = planMasteryUpgradeReward({
                skillKey,
                previousState: masteryBySkill[skillKey]?.state || 'new',
                nextState: record.state,
                isCorrect,
                activeLearningRun,
                now: Date.now()
            });

            set((state) => ({
                masteryBySkill: {
                    ...state.masteryBySkill,
                    [skillKey]: record
                },
                ...(reward && celebration
                    ? {
                        playerStats: applyProgressionReward(state.playerStats, reward.xp, reward.gold),
                        masteryCelebrations: [...state.masteryCelebrations, celebration]
                    }
                    : {})
            }));
            if (reward) {
                updateAchievementStats({
                    totalGoldEarned: reward.gold,
                    totalXpEarned: reward.xp
                });
                updatePlayerProfile({
                    totalXp: reward.xp,
                    totalGold: reward.gold,
                    dailyXpEarned: reward.xp
                }).catch(console.error);
            }
        })
        .catch(console.error);
}

/**
 * Tells local dashboards that fresh learning evidence exists. Must only fire
 * after the evidence is durably written, which is why callers chain it off the
 * event write rather than calling it directly.
 */
export function notifyLearningEvidenceUpdated(): void {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('wordquest:learning-evidence-updated'));
    }
}
