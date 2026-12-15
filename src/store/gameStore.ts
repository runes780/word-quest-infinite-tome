/**
 * Game store barrel for Word Quest (`@/store/gameStore`).
 *
 * The former 1,420-line monolith is split into focused modules. This file wires
 * the zustand store and re-exports the complete public surface so every existing
 * import, test and `jest.mock('@/store/gameStore', ...)` factory keeps working.
 *
 * Dependency direction is strictly top-down (no cycles, type-only included):
 *   ./types                           – shared store types (leaf; imports nothing from the store)
 *   ./modules/achievementBridge       – achievement stats writer + pending-unlock queue
 *   ./modules/answerPersistence       – post-answer evidence writes + mastery-upgrade reward
 *   ./modules/answerSubmission        – the `answerQuestion` transition (pure planners + orchestrator)
 *   ./modules/sessionLifecycle        – start / hydrate / complete / restore / autosave a session
 *   ./slices/*                        – zustand slice creators (combat, learning, learning run, economy)
 *
 * Behaviour changes belong in the relevant module with focused tests next to the
 * domain logic; this file only wires and re-exports.
 */
import { create } from 'zustand';
import { getCurrentBlessingEffect } from '@/components/InputSection';
import { hashQuestion, logLearningEvent, updatePlayerProfile, upsertStudyActionExecution } from '@/db/db';
import { findWeakSkill, formatSkillLabel, getSkillKey } from '@/store/modules/questionFlow';
import {
    completeCurrentPracticePlanStep,
    currentPracticePlanStep,
    markPracticePlanRunStepComplete
} from '@/lib/data/practicePlanRunner';
import { persistRevengeQueue } from '@/store/modules/revengeQueue';
import {
    RELICS,
    applyGoldBonus,
    applyProgressionReward,
    buildBossRewardBundle,
    craftRelic
} from '@/store/modules/economyRewards';
import { updateAchievementStats } from '@/store/modules/achievementBridge';
import { notifyLearningEvidenceUpdated } from '@/store/modules/answerPersistence';
import { submitAnswer } from '@/store/modules/answerSubmission';
import {
    buildSessionCompleteEvent,
    buildSessionStartState,
    buildStudyActionCompletion,
    completeActiveEncounter,
    hydrateSessionMastery,
    loadSavedGameSession,
    prepareSessionQueue,
    restoreSavedSession,
    subscribeGameStateAutosave,
    summarizeRunMastery
} from '@/store/modules/sessionLifecycle';
import { clearSavedGameStateSnapshot } from '@/store/modules/sessionRecovery';
import { clearLearningRunSnapshot, saveLearningRunSnapshot } from '@/lib/data/learningRunPersistence';
import { createCombatSlice } from '@/store/slices/combatSlice';
import { createLearningSlice } from '@/store/slices/learningSlice';
import { createEconomySlice } from '@/store/slices/economySlice';
import { createLearningRunSlice } from '@/store/slices/learningRunSlice';
import type { GameState, Item, KnowledgeCard, KnowledgeCardReward, Reward } from '@/store/types';

// ---------------------------------------------------------------------------
// Public surface: types (see ./types), constants and re-exported module values
// ---------------------------------------------------------------------------
export type {
    MonsterDifficulty,
    QuestionMode,
    Verb,
    SupportLevel,
    AttemptKind,
    QuestionInteractionPayload,
    Monster,
    QuestionInput,
    RevengeEntry,
    StartGameOptions,
    LearningRunStartOptions,
    PlayerStats,
    ItemType,
    Item,
    Reward,
    KnowledgeCardReward,
    KnowledgeCard,
    UserAnswer,
    AnswerQuestionMeta,
    MasteryCelebration,
    RunObjectiveBonus,
    GameState,
    StoreGet,
    StoreSet,
    AnswerQuestionResult
} from '@/store/types';
export { RELICS };
export { BOSS_COMBO_THRESHOLD } from '@/store/modules/combatResolution';
export { computeSkillPriority } from '@/store/modules/questionFlow';
export { getPendingAchievements } from '@/store/modules/achievementBridge';
export const CRAFT_THRESHOLD = 5;

export const useGameStore = create<GameState>()((set, get, store) => ({
    ...createCombatSlice(set, get, store),
    ...createLearningSlice(set, get, store),
    ...createLearningRunSlice(set, get, store),
    ...createEconomySlice({ updateAchievementStats })(set, get, store),

    startGame: (questions, context, source = 'battle', practicePlanRun = null, options) => {
        // Learning-run nodes must keep encounter content identical to the node's
        // reported evidence, so they opt out of the standard revenge-queue merge.
        // The queue is left intact for the next ordinary battle.
        const includeRevengeQueue = options?.includeRevengeQueue !== false;
        const revengeEntries = includeRevengeQueue ? [...get().revengeQueue] : [];
        const combined = prepareSessionQueue({ questions, revengeEntries, source });

        set(buildSessionStartState({ combined, context, source, practicePlanRun, includeRevengeQueue }));
        // Unconditional, as before: the persisted queue is cleared on every session start.
        persistRevengeQueue([]);

        hydrateSessionMastery({ questions: combined, source, set });
    },

    answerQuestion: (optionIndex, meta) => submitAnswer(
        { get, set, readBlessingEffect: getCurrentBlessingEffect },
        optionIndex,
        meta
    ),

    resetGame: () => {
        clearLearningRunSnapshot();
        set((state) => ({
            questions: [],
            health: 3,
            score: 0,
            currentIndex: 0,
            isGameOver: false,
            isVictory: false,
            pendingRewards: [],
            showRewardScreen: false,
            bossShieldProgress: 0,
            clarityEffect: null,
            knowledgeCards: state.knowledgeCards,
            rootFragments: state.rootFragments,
            sessionSource: 'battle',
            questionStartedAt: Date.now(),
            masteryCelebrations: [],
            runObjectiveBonuses: [],
            activePracticePlanRun: null,
            activePracticePlanStepId: null,
            activeLearningRun: null
        }));
    },

    generateRewards: (type) => {
        const { playerStats, inventory, skillStats } = get();
        let rewards: Reward[] = [];

        if (type === 'boss') {
            rewards = buildBossRewardBundle(inventory, skillStats);
        } else {
            const baseGold = type === 'elite' ? 50 : 20;
            const goldAmount = applyGoldBonus(baseGold, inventory);
            rewards.push({
                id: `gold_${Date.now()}`,
                type: 'gold',
                value: goldAmount,
                icon: '💰',
                label: `${goldAmount} Gold`,
                description: 'Guaranteed mission payout.'
            });

            const weakSkill = findWeakSkill(skillStats);
            if (weakSkill && playerStats.streak >= 2) {
                rewards.push({
                    id: `card_${Date.now()}`,
                    type: 'card',
                    value: { skillTag: weakSkill, hint: formatSkillLabel(weakSkill) },
                    icon: '📘',
                    label: `Knowledge Card: ${formatSkillLabel(weakSkill)}`,
                    description: 'Targeted practice reward for current weakness.'
                });
            }

            rewards.push({
                id: `fragment_${Date.now()}`,
                type: 'fragment',
                value: playerStats.streak >= 3 ? 2 : 1,
                icon: '🪨',
                label: `Root Fragment x${playerStats.streak >= 3 ? 2 : 1}`,
                description: 'Guaranteed progression drop.'
            });

            if (playerStats.streak >= 3) {
                rewards.push({
                    id: `potion_${Date.now()}`,
                    type: 'potion',
                    value: 'potion_health',
                    icon: '❤️',
                    label: 'Health Potion',
                    description: 'Streak guarantee reward.'
                });
            }
        }

        set({ pendingRewards: rewards, showRewardScreen: true });
    },

    claimReward: (rewardId) => {
        const { pendingRewards, playerStats, inventory } = get();
        const reward = pendingRewards.find(r => r.id === rewardId);
        if (!reward) return;

        if (reward.type === 'gold') {
            const goldValue = Number(reward.value || 0);
            set({ playerStats: { ...playerStats, gold: playerStats.gold + goldValue } });
            updateAchievementStats({ totalGoldEarned: goldValue });
            updatePlayerProfile({ totalGold: goldValue }).catch(console.error);
        } else if (reward.type === 'relic') {
            const relic = RELICS.find(r => r.id === reward.value);
            if (relic) {
                set({ inventory: [...inventory, { ...relic, id: `${relic.id}_${Date.now()}` }] });
                const uniqueRelics = new Set(
                    [...inventory, relic]
                        .filter((entry) => entry.type.startsWith('relic_'))
                        .map((entry) => entry.type)
                ).size;
                updateAchievementStats({ relicsOwned: uniqueRelics });
            }
        } else if (reward.type === 'potion') {
            const potionType = reward.value === 'potion_clarity' ? 'potion_clarity' : 'potion_health';
            const potionName = potionType === 'potion_clarity' ? 'Clarity Potion' : 'Health Potion';
            const potionDescription = potionType === 'potion_clarity' ? 'Hides wrong options once' : 'Restores 1 Heart';
            const potion: Item = {
                id: `potion_${Date.now()}`,
                type: potionType,
                name: potionName,
                description: potionDescription,
                cost: 50,
                icon: potionType === 'potion_clarity' ? '💎' : '❤️'
            };
            set({ inventory: [...inventory, potion] });
        } else if (reward.type === 'card') {
            const knowledgeValue = reward.value as KnowledgeCardReward;
            const card: KnowledgeCard = {
                id: reward.id,
                skillTag: knowledgeValue.skillTag,
                hint: knowledgeValue.hint,
                createdAt: Date.now()
            };
            set((state) => ({ knowledgeCards: [...state.knowledgeCards, card] }));
            const question = get().questions.find((q) => getSkillKey(q) === knowledgeValue.skillTag);
            if (question) {
                get().addToRevengeQueue(question);
            }
        } else if (reward.type === 'fragment') {
            const fragmentsToAdd = Number(reward.value || 0);
            set((state) => {
                let newFragments = state.rootFragments + fragmentsToAdd;
                let newInventory = [...state.inventory];
                const extraRewards: Reward[] = [];

                while (newFragments >= CRAFT_THRESHOLD) {
                    newFragments -= CRAFT_THRESHOLD;
                    const crafted = craftRelic(newInventory);
                    if (crafted) {
                        newInventory = [...newInventory, crafted];
                        const uniqueRelics = new Set(
                            newInventory
                                .filter((entry) => entry.type.startsWith('relic_'))
                                .map((entry) => entry.type)
                        ).size;
                        updateAchievementStats({ relicsOwned: uniqueRelics });
                        extraRewards.push({
                            id: `crafted_${crafted.id}`,
                            type: 'relic',
                            value: crafted.type,
                            icon: crafted.icon,
                            label: `Crafted ${crafted.name}`,
                            description: 'Automatic relic crafted from root fragments.'
                        });
                    } else {
                        break;
                    }
                }

                const pending = extraRewards.length > 0 ? [...state.pendingRewards, ...extraRewards] : state.pendingRewards;

                return {
                    rootFragments: newFragments,
                    inventory: newInventory,
                    pendingRewards: pending,
                    showRewardScreen: extraRewards.length > 0 ? true : state.showRewardScreen
                };
            });
        } else if (reward.type === 'objective') {
            const objectiveRewards = {
                weakness_breakthrough: { xp: 24, gold: 18 }
            } as const;
            const payload = objectiveRewards[String(reward.value) as keyof typeof objectiveRewards];
            if (payload) {
                set((state) => ({
                    playerStats: applyProgressionReward(state.playerStats, payload.xp, payload.gold)
                }));
                updateAchievementStats({
                    totalGoldEarned: payload.gold,
                    totalXpEarned: payload.xp
                });
                updatePlayerProfile({
                    totalXp: payload.xp,
                    totalGold: payload.gold,
                    dailyXpEarned: payload.xp
                }).catch(console.error);
            }
        }

        // Remove claimed reward from latest state
        set((state) => {
            const remaining = state.pendingRewards.filter(r => r.id !== rewardId);
            return {
                pendingRewards: remaining,
                showRewardScreen: state.showRewardScreen && remaining.length > 0
            };
        });
    },

    recordHintUsed: () => {
        const state = get();
        if (!state.activeLearningRun) {
            updateAchievementStats({ hintsUsed: 1 });
        }
        const currentQuestion = state.questions[state.currentIndex];
        if (!currentQuestion) return;
        logLearningEvent({
            eventType: 'hint',
            questionId: currentQuestion.id,
            questionHash: hashQuestion(currentQuestion.question),
            skillTag: currentQuestion.skillTag,
            learningObjectiveId: currentQuestion.learningObjectiveId,
            objectiveConfidence: currentQuestion.objectiveConfidence,
            sourceContextSpan: currentQuestion.sourceContextSpan,
            attemptKind: currentQuestion.attemptKind,
            supportLevel: currentQuestion.supportLevel,
            causeTag: currentQuestion.causeTag,
            mode: currentQuestion.questionMode,
            hintUsed: true,
            ...(currentQuestion.learningRunId
                ? {
                    learningRunId: currentQuestion.learningRunId,
                    learningRunNodeId: currentQuestion.learningRunNodeId,
                    learningRunEncounterType: currentQuestion.learningRunEncounterType,
                    learningRunStrategyId: currentQuestion.learningRunStrategyId
                }
                : {}),
            source: state.sessionSource
        }).catch(console.error);
    },
    recordRunCompletion: () => {
        const state = get();
        const { totalAnswers, totalCorrect, isPerfect, vocabMastered, grammarMastered } =
            summarizeRunMastery(state.userAnswers, state.skillStats);
        if (!state.activeLearningRun) {
            updateAchievementStats({
                levelsCompleted: 1,
                perfectRuns: isPerfect ? 1 : 0,
                vocabMastered,
                grammarMastered
            });
        }
        // Per-answer progress rewards already account for review, repair and
        // transfer evidence. Do not grant a second end-of-run payout for the
        // same evidence.
        set({ runObjectiveBonuses: [] });
        const activeStep = currentPracticePlanStep(state.activePracticePlanRun);
        if (state.activePracticePlanRun && activeStep?.id === state.activePracticePlanStepId) {
            set({
                activePracticePlanRun: completeCurrentPracticePlanStep(state.activePracticePlanRun),
                activePracticePlanStepId: null
            });
            markPracticePlanRunStepComplete(state.activePracticePlanRun.planId, activeStep.id, [
                {
                    label: 'Session complete',
                    value: `${totalCorrect}/${Math.max(1, totalAnswers)} correct`,
                    source: 'mastery'
                }
            ]).catch(console.error);
        }
        const now = Date.now();
        const completedRun = completeActiveEncounter(state, now);
        if (completedRun) {
            saveLearningRunSnapshot(completedRun, now);
            set({ activeLearningRun: completedRun });
        }
        const studyActionCompletion = buildStudyActionCompletion(state.questions);
        if (studyActionCompletion) {
            upsertStudyActionExecution(studyActionCompletion).catch(console.error);
        }
        logLearningEvent(buildSessionCompleteEvent(state))
            .then(notifyLearningEvidenceUpdated)
            .catch(console.error);
    },
    // Error Recovery Methods
    hasSavedGame: () => {
        const saved = loadSavedGameSession();
        return saved !== null && saved.questions.length > 0 && saved.currentIndex < saved.questions.length;
    },

    resumeGame: () => restoreSavedSession({ set }),

    clearSavedGame: () => {
        clearSavedGameStateSnapshot();
    }
}));

// Auto-save game state after every action that modifies important state
if (typeof window !== 'undefined') {
    subscribeGameStateAutosave(useGameStore);
}
