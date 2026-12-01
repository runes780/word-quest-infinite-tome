import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

    describe('storybook trail and kid-friendly copy', () => {
        const KID_LABELS_EN = ['Clue Warm-Up', 'Solo Challenge', 'Bug Fixer', 'Memory Echo', 'New Story Quest', 'Memory Map', 'Story Finale'];

        it('renders a winding trail with one stepping stone per stage and marks the current stage', () => {
            render(<LearningRunMap />);

            expect(screen.getByTestId('winding-trail')).toBeInTheDocument();
            expect(screen.getByTestId('winding-trail')).toHaveAttribute('aria-hidden', 'true');
            expect(screen.getByTestId('trail-stone-0')).toHaveAttribute('data-state', 'current');
            expect(screen.getByTestId('trail-stone-1')).toHaveAttribute('data-state', 'upcoming');
            expect(screen.getByTestId('trail-stone-2')).toHaveAttribute('data-state', 'upcoming');
            expect(screen.getByText('You are here')).toBeInTheDocument();
        });

        it('advances the trail stones as stages complete without touching the stage sections', () => {
            mockRun = completeRun();
            render(<LearningRunMap />);

            // Complete phase shows the summary instead of the map.
            expect(screen.queryByTestId('winding-trail')).not.toBeInTheDocument();

            mockRun = applyNodeSelection(createLearningRun(plan, { seed: 'map', now: 100 }), selectableLearningRunNodes(createLearningRun(plan, { seed: 'map', now: 100 }))[0].id, 110);
            mockRun = completeLearningRunEncounter(mockRun, successfulResult, 120);
            mockRun = applyStrategy(mockRun, mockRun.strategyOfferIds[0], 130);
            cleanup();
            render(<LearningRunMap />);

            expect(screen.getByTestId('trail-stone-0')).toHaveAttribute('data-state', 'completed');
            expect(screen.getByTestId('trail-stone-1')).toHaveAttribute('data-state', 'current');
            expect(screen.getByTestId('trail-stone-2')).toHaveAttribute('data-state', 'upcoming');
            expect(screen.getByRole('heading', { name: 'Adapt the route', level: 2 })).toBeInTheDocument();
        });

        it('shows kid-friendly labels next to the transparent evidence labels on every node card', () => {
            render(<LearningRunMap />);

            const kidLabels = screen.getAllByTestId(/^node-kid-label-/);
            expect(kidLabels.length).toBeGreaterThanOrEqual(2);
            kidLabels.forEach((label) => {
                expect(KID_LABELS_EN).toContain(label.textContent);
            });
            // Academic labels stay for adults and existing tooling (scoped to node cards;
            // the stage-3 heading is also called "Evidence checkpoint").
            const academicLabels = screen
                .getAllByText(/Supported practice|Independent recall|Scheduled review|Error repair|Fresh-context transfer|Evidence checkpoint/)
                .filter((element) => element.closest('article'));
            expect(academicLabels).toHaveLength(kidLabels.length);
            expect(screen.getAllByText('Evidence boundary')).toHaveLength(2);
        });

        it('lets Lumi guide the route with a curious nudge before choosing', () => {
            render(<LearningRunMap />);

            const companion = screen.getByTestId('run-map-companion').firstElementChild as HTMLElement;
            expect(companion).toHaveAttribute('data-mood', 'curious');
            expect(screen.getByRole('status')).toHaveTextContent('Pick a path. Every path counts as practice, and a slip only opens a repair route.');
        });

        it('labels strategy choices with kid copy while keeping the academic strategy titles', () => {
            const selected = applyNodeSelection(mockRun, selectableLearningRunNodes(mockRun)[0].id, 110);
            mockRun = completeLearningRunEncounter(selected, successfulResult, 120);

            render(<LearningRunMap />);

            const badges = screen.getAllByTestId(/^strategy-kid-/);
            expect(badges).toHaveLength(2);
            const badgeText = badges.map((badge) => badge.textContent);
            expect(['Clue Lantern', 'Solo Compass', 'Memory Map']).toEqual(expect.arrayContaining(badgeText));
            expect(screen.getAllByRole('button')).toHaveLength(2);
            screen.getAllByRole('button').forEach((button) => {
                expect(button.textContent).toMatch(/Reflection Kit|Recall Compass|Spacing Map/);
            });
        });

        it('celebrates effort with a proud Lumi in the summary without declaring mastery', () => {
            mockRun = completeRun();

            render(<LearningRunMap />);

            const companion = screen.getByTestId('run-complete-companion').firstElementChild as HTMLElement;
            expect(companion).toHaveAttribute('data-mood', 'proud');
            expect(screen.getByRole('status')).toHaveTextContent('Page restored! You checked 3 clues.');
            expect(screen.getByRole('status')).not.toHaveTextContent('mastered');
            expect(screen.getByText(/mastery still requires qualified independent/i)).toBeInTheDocument();
        });

        it('renders the trail and kid labels in Chinese', () => {
            mockLanguage = 'zh';

            render(<LearningRunMap />);

            expect(screen.getByText('你在这里')).toBeInTheDocument();
            expect(screen.getByText('第 1 段')).toBeInTheDocument();
            const kidLabels = screen.getAllByTestId(/^node-kid-label-/).map((label) => label.textContent);
            expect(kidLabels.length).toBeGreaterThanOrEqual(2);
            kidLabels.forEach((label) => expect(label).toMatch(/[\u3400-\u9FFF]/));
            expect(screen.getByRole('status')).toHaveTextContent('选一条路线吧');
        });
    });
});
