import type { StateCreator } from 'zustand';
import type { PracticePlan } from '@/lib/data/dailyPracticePlan';
import {
    abandonLearningRun as abandonRun,
    chooseLearningRunStrategy as chooseStrategy,
    createLearningRun,
    selectLearningRunNode as selectNode,
    type LearningRunNode,
    type LearningRunState,
    type LearningRunStrategyId
} from '@/lib/data/learningRunEngine';
import {
    clearLearningRunSnapshot,
    loadLearningRunSnapshot,
    saveLearningRunSnapshot
} from '@/lib/data/learningRunPersistence';
import type { GameState, LearningRunStartOptions } from '@/store/types';

// `LearningRunStartOptions` is declared in `@/store/types` (it is part of `GameState`).
export type { LearningRunStartOptions };

export type LearningRunSlice = Pick<
    GameState,
    | 'activeLearningRun'
    | 'learningRunHydrated'
    | 'hydrateLearningRun'
    | 'startLearningRun'
    | 'selectLearningRunNode'
    | 'chooseLearningRunStrategy'
    | 'returnToLearningRunMap'
    | 'finishLearningRun'
    | 'abandonLearningRun'
>;

function persist(state: LearningRunState, now: number) {
    saveLearningRunSnapshot(state, now);
    return state;
}

export const createLearningRunSlice: StateCreator<GameState, [], [], LearningRunSlice> = (set, get) => ({
    activeLearningRun: null,
    learningRunHydrated: false,

    hydrateLearningRun: () => {
        const activeLearningRun = loadLearningRunSnapshot();
        set({ activeLearningRun, learningRunHydrated: true });
        return activeLearningRun;
    },

    startLearningRun: (plan: PracticePlan, options?: LearningRunStartOptions) => {
        const now = options?.now ?? Date.now();
        const seed = options?.seed ?? `${plan.planId}:${new Date(now).toISOString().slice(0, 10)}`;
        const activeLearningRun = persist(createLearningRun(plan, { seed, now }), now);
        set({
            activeLearningRun,
            learningRunHydrated: true,
            questions: [],
            currentIndex: 0,
            isGameOver: false,
            isVictory: false,
            userAnswers: [],
            skillStats: {},
            activePracticePlanRun: null,
            activePracticePlanStepId: null
        });
        return activeLearningRun;
    },

    selectLearningRunNode: (nodeId: string, now = Date.now()): LearningRunNode | null => {
        const current = get().activeLearningRun;
        if (!current) return null;
        const activeLearningRun = selectNode(current, nodeId, now);
        if (activeLearningRun === current) return null;
        persist(activeLearningRun, now);
        set({ activeLearningRun });
        return activeLearningRun.stages
            .flatMap((stage) => stage.nodes)
            .find((node) => node.id === nodeId) || null;
    },

    chooseLearningRunStrategy: (strategyId: LearningRunStrategyId, now = Date.now()) => {
        const current = get().activeLearningRun;
        if (!current) return;
        const activeLearningRun = chooseStrategy(current, strategyId, now);
        if (activeLearningRun === current) return;
        persist(activeLearningRun, now);
        set({ activeLearningRun });
    },

    returnToLearningRunMap: () => {
        set({
            questions: [],
            currentIndex: 0,
            isGameOver: false,
            isVictory: false,
            currentMonsterHp: 1,
            userAnswers: [],
            skillStats: {},
            pendingRewards: [],
            showRewardScreen: false,
            clarityEffect: null,
            masteryCelebrations: [],
            runObjectiveBonuses: []
        });
    },

    finishLearningRun: () => {
        clearLearningRunSnapshot();
        set({
            activeLearningRun: null,
            questions: [],
            currentIndex: 0,
            isGameOver: false,
            isVictory: false,
            userAnswers: [],
            skillStats: {}
        });
    },

    abandonLearningRun: (now = Date.now()) => {
        const current = get().activeLearningRun;
        if (current) abandonRun(current, now);
        clearLearningRunSnapshot();
        set({
            activeLearningRun: null,
            questions: [],
            currentIndex: 0,
            isGameOver: false,
            isVictory: false,
            userAnswers: [],
            skillStats: {}
        });
    }
});
