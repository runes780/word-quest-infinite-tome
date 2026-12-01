import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { PracticePlan } from '@/lib/data/dailyPracticePlan';
import {
    chooseLearningRunStrategy as applyStrategy,
    completeLearningRunEncounter,
    createLearningRun,
    selectLearningRunNode as applyNodeSelection,
    selectableLearningRunNodes,
    type LearningRunState
} from '@/lib/data/learningRunEngine';
import { LearningRunMap } from './LearningRunMap';

const mockStartGame = jest.fn();
const mockSelectNode = jest.fn();
const mockChooseStrategy = jest.fn();
const mockFinishRun = jest.fn();
const mockAbandonRun = jest.fn();
const mockLoadLaunch = jest.fn();
let mockRun: LearningRunState;
let mockLanguage: 'en' | 'zh' = 'en';

jest.mock('@/store/gameStore', () => {
    const hook = () => ({
        activeLearningRun: mockRun,
        selectLearningRunNode: mockSelectNode,
        chooseLearningRunStrategy: mockChooseStrategy,
        startGame: mockStartGame,
        finishLearningRun: mockFinishRun,
        abandonLearningRun: mockAbandonRun
    });
    hook.getState = () => ({ activeLearningRun: mockRun });
    return { useGameStore: hook };
});

jest.mock('@/store/settingsStore', () => ({
    useSettingsStore: () => ({ language: mockLanguage })
}));

jest.mock('@/lib/data/learningRunAdapter', () => ({
    loadLearningRunNodeLaunch: (...args: unknown[]) => mockLoadLaunch(...args)
}));

const plan: PracticePlan = {
    planId: 'map-test',
    title: 'Map test',
    estimatedMinutes: 9,
    generatedAt: 100,
    rationale: 'Synthetic public-safe test plan',
    evidence: [],
    steps: [{
        id: 'practice',
        type: 'practice',
        title: 'Practice context clues',
        objectiveId: 'vocab_context_meaning',
        skillTag: 'vocab_context',
        estimatedMinutes: 3,
        questionCount: 1,
        supportLevel: 2,
        attemptKind: 'practice',
        assessmentRole: 'practice',
        rationale: 'Synthetic practice',
        evidence: []
    }]
};

const successfulResult = {
    correct: 1,
    total: 1,
    hintUses: 0,
    supportedAttempts: 0,
    independentAttempts: 1,
    delayedAttempts: 0,
    transferAttempts: 0,
    repairAttempts: 0,
    highConfidenceErrors: 0
};

function completeRun(): LearningRunState {
    let run = createLearningRun(plan, { seed: 'complete-map', now: 100 });
    run = applyNodeSelection(run, selectableLearningRunNodes(run)[0].id, 110);
    run = completeLearningRunEncounter(run, successfulResult, 120);
    run = applyStrategy(run, run.strategyOfferIds[0], 130);
    run = applyNodeSelection(run, selectableLearningRunNodes(run)[0].id, 140);
    run = completeLearningRunEncounter(run, successfulResult, 150);
    run = applyNodeSelection(run, selectableLearningRunNodes(run)[0].id, 160);
    return completeLearningRunEncounter(run, successfulResult, 170);
}

describe('LearningRunMap', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockLanguage = 'en';
        mockRun = createLearningRun(plan, { seed: 'map', now: 100 });
        mockSelectNode.mockImplementation((nodeId: string) => {
            mockRun = applyNodeSelection(mockRun, nodeId, 110);
            return mockRun.stages.flatMap((stage) => stage.nodes).find((node) => node.id === nodeId);
        });
        mockLoadLaunch.mockResolvedValue({
            monsters: [{ id: 1, question: 'Synthetic question' }],
            context: 'Evidence Expedition',
            source: 'battle',
            usedFallback: false
        });
    });

    it('shows two meaningful route choices and launches the selected encounter', async () => {
        render(<LearningRunMap />);

        const routeButtons = screen.getAllByRole('button', { name: /choose route/i });
        expect(routeButtons).toHaveLength(2);
        expect(screen.getAllByText('Evidence boundary')).toHaveLength(2);

        fireEvent.click(routeButtons[0]);

        await waitFor(() => expect(mockLoadLaunch).toHaveBeenCalledWith(
            expect.objectContaining({ phase: 'encounter' }),
            expect.any(String)
        ));
        expect(mockStartGame).toHaveBeenCalledWith(
            expect.any(Array),
            'Evidence Expedition',
            'battle',
            null,
            // Encounter content must equal the node's reported evidence, so the
            // standard revenge-queue merge is explicitly skipped.
            { includeRevengeQueue: false }
        );
    });

    it('presents strategy choice after the first encounter', () => {
        const selected = applyNodeSelection(mockRun, selectableLearningRunNodes(mockRun)[0].id, 110);
        mockRun = completeLearningRunEncounter(selected, successfulResult, 120);

        render(<LearningRunMap />);

        expect(screen.getByText('Choose how you want to learn next')).toBeInTheDocument();
        expect(screen.getAllByRole('button')).toHaveLength(2);
    });

    it('summarizes evidence without declaring mastery', () => {
        mockRun = completeRun();

        render(<LearningRunMap />);

        expect(screen.getByText('What learning evidence did you collect?')).toBeInTheDocument();
        expect(screen.getByText(/mastery still requires qualified independent/i)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /save evidence and finish/i })).toBeInTheDocument();
    });

    it('renders the route decision and evidence boundary in Chinese', () => {
        mockLanguage = 'zh';

        render(<LearningRunMap />);

        expect(screen.getByRole('heading', { name: '选择起始路线', level: 2 })).toBeInTheDocument();
        expect(screen.getAllByText('证据边界')).toHaveLength(2);
        expect(screen.getAllByRole('button', { name: /选择路线/ })).toHaveLength(2);
    });

    it('requires confirmation before clearing an unfinished route', () => {
        render(<LearningRunMap />);

        fireEvent.click(screen.getByRole('button', { name: 'Leave this expedition' }));
        expect(mockAbandonRun).not.toHaveBeenCalled();
        expect(screen.getByText(/clears the current route snapshot/i)).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Leave and clear route' }));
        expect(mockAbandonRun).toHaveBeenCalledTimes(1);
    });
});
