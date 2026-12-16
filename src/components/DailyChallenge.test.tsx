import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { DailyChallenge } from './DailyChallenge';
import type { LearningEvent } from '@/db/db';
import { logMissionHistory } from '@/lib/data/history';
import { lookupDistractorFeedback } from '@/lib/data/distractorFeedback';
import { buildDailyWarmupQueue, dailyWarmupGremlin, isMemoryEchoItem } from '@/lib/data/dailyWarmup';
import { gremlinForCauseTag, gremlinStrategyTip } from '@/lib/data/gremlins';
import { setActiveUnitPack } from '@/lib/data/learningRunAdapter';
import { objectiveTitle } from '@/lib/data/learningObjectives';
import { STARTER_UNIT_PACKS } from '@/lib/data/starterUnitPacks';
import { unitPackToMonsters } from '@/lib/data/unitPack';
import type { Monster } from '@/store/gameStore';

/**
 * Daily Warm-Up & Memory Quest · Pedagogy V3 / Q04 (`DailyChallenge` component).
 *
 * Every fixture is synthetic and public-safe. The suite pins the untimed behaviour (no clock can
 * end or advance the warm-up), the complete intro → Memory Echo → practice → summary flow with the
 * full `logLearningEvent` evidence contract, zero-support Memory Echoes (no hint button),
 * self-paced diagnostic feedback, the accessibility contract (explicit Exit, Escape, focus in /
 * focus back, Tab cycling, >= 44px controls, viewport-bounded labelled scroll region, reduced
 * motion), bilingual EN/ZH parity, and graceful degradation when local reads fail.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const T0 = Date.parse('2026-07-01T08:00:00Z');
/** Two days later under the fake clock: every day-1 Memory Echo is due. */
const NOW = T0 + 2 * DAY_MS;
const TODAY = '2026-07-03';
const STATS_KEY = 'word-quest-daily-challenge';

const WATERS = 'family_present_routine_waters';
const VISITED = 'family_past_regular_visited';

const STARTER_MONSTERS: Monster[] = STARTER_UNIT_PACKS.flatMap((meta) => unitPackToMonsters(meta.pack));

let mockLanguage: 'en' | 'zh' = 'en';

jest.mock('@/store/settingsStore', () => ({
    useSettingsStore: () => ({ language: mockLanguage, soundEnabled: false })
}));

jest.mock('@/lib/audio', () => ({
    playSound: {
        click: jest.fn(),
        success: jest.fn(),
        defeat: jest.fn(),
        victory: jest.fn()
    }
}));

jest.mock('@/lib/data/history', () => ({
    logMissionHistory: jest.fn(async () => undefined)
}));

jest.mock('framer-motion', () => ({
    ...jest.requireActual('framer-motion'),
    useReducedMotion: jest.fn(() => true)
}));

jest.mock('@/db/db', () => ({
    db: { learningEvents: { toArray: jest.fn(async () => []) } },
    logLearningEvent: jest.fn(async () => undefined),
    updateObjectiveMastery: jest.fn(async () => null),
    updatePlayerProfile: jest.fn(async () => undefined),
    hashQuestion: jest.fn((text: string) => `daily_${text}`)
}));

const dbMocks = jest.requireMock('@/db/db') as {
    db: { learningEvents: { toArray: jest.Mock } };
    logLearningEvent: jest.Mock;
    updateObjectiveMastery: jest.Mock;
    updatePlayerProfile: jest.Mock;
    hashQuestion: jest.Mock;
};
const historyMocks = jest.requireMock('@/lib/data/history') as { logMissionHistory: jest.Mock };

// --- Fixtures -------------------------------------------------------------------

function starterItem(familyId: string): Monster {
    const found = STARTER_MONSTERS.find((monster) => monster.itemFamilyId === familyId && monster.assessmentRole === 'practice');
    if (!found) throw new Error(`fixture missing: ${familyId}`);
    return found;
}

/** A reviewed, independent, correct practice answer two days ago: it makes a day-1 Memory Echo due now. */
function baseline(familyId: string): LearningEvent {
    const monster = starterItem(familyId);
    return {
        eventType: 'answer',
        source: 'battle',
        timestamp: T0,
        result: 'correct',
        learningObjectiveId: monster.learningObjectiveId,
        itemFamilyId: monster.itemFamilyId,
        equivalenceGroup: monster.equivalenceGroup || `equiv_${monster.itemFamilyId}`,
        contextId: monster.contextId,
        assessmentRole: 'practice',
        reviewerStatus: 'system-reviewed',
        evidenceStrength: 'independent',
        supportLevel: 1
    };
}

const DUE_ECHOES = [baseline(WATERS), baseline(VISITED)];

/** Exactly what the component will build for `events` under the fake clock (same `now`, no active pack). */
function expectedQueue(events: LearningEvent[]) {
    return buildDailyWarmupQueue(events, { now: NOW });
}

// --- Driving helpers ----------------------------------------------------------------

async function openWarmup(events: LearningEvent[] = []) {
    dbMocks.db.learningEvents.toArray.mockResolvedValue(events);
    const onClose = jest.fn();
    const view = render(<DailyChallenge isOpen onClose={onClose} />);
    await screen.findByTestId('daily-start-button');
    return { onClose, view };
}

function start() {
    fireEvent.click(screen.getByTestId('daily-start-button'));
}

function optionIndex(item: Monster, correct: boolean): number {
    if (correct) return item.correct_index;
    const wrongOption = item.distractorFeedback ? Object.keys(item.distractorFeedback)[0] : undefined;
    return wrongOption ? item.options.indexOf(wrongOption) : (item.correct_index + 1) % item.options.length;
}

function answer(item: Monster, correct = true) {
    fireEvent.click(screen.getByTestId(`daily-option-${optionIndex(item, correct)}`));
}

function next() {
    fireEvent.click(screen.getByTestId('daily-next-button'));
}

function progress(): HTMLElement {
    return screen.getByTestId('daily-progress');
}

function expectAllControlsAtLeast44px(): void {
    within(screen.getByRole('dialog')).getAllByRole('button').forEach((button) => {
        expect(button.className).toContain('min-h-[44px]');
    });
}

// --- Suites ------------------------------------------------------------------------

describe('DailyChallenge · untimed Daily Warm-Up', () => {
    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(NOW);
        jest.clearAllMocks();
        // `clearAllMocks` keeps implementations, so re-arm the read that one test deliberately rejects.
        dbMocks.db.learningEvents.toArray.mockReset();
        dbMocks.db.learningEvents.toArray.mockResolvedValue([]);
        mockLanguage = 'en';
        localStorage.clear();
        setActiveUnitPack(null);
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    test('renders nothing while closed', () => {
        render(<DailyChallenge isOpen={false} onClose={jest.fn()} />);
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    test('is untimed: advancing the clock by minutes never times out, auto-advances, or ends the warm-up', async () => {
        await openWarmup([]);
        start();

        expect(progress()).toHaveTextContent('Question 1 of 6');
        expect(screen.queryByRole('timer')).toBeNull();
        expect(screen.getByRole('dialog').textContent).not.toMatch(/time limit|time left|\bseconds?\b/i);

        act(() => {
            jest.advanceTimersByTime(120_000);
        });
        expect(progress()).toHaveTextContent('Question 1 of 6');
        expect(screen.queryByTestId('daily-next-button')).toBeNull();
        expect(screen.queryByText('Warm-Up Complete!')).toBeNull();

        act(() => {
            jest.advanceTimersByTime(10 * 60_000);
        });
        expect(progress()).toHaveTextContent('Question 1 of 6');
        expect(screen.queryByText('Warm-Up Complete!')).toBeNull();
        expect(logMissionHistory).not.toHaveBeenCalled();
        expect(dbMocks.updatePlayerProfile).not.toHaveBeenCalled();
        expect(dbMocks.logLearningEvent).not.toHaveBeenCalled();

        // After twelve minutes the question is still waiting, and answering still records calm evidence.
        answer(expectedQueue([]).items[0]);
        await waitFor(() => expect(dbMocks.logLearningEvent).toHaveBeenCalledTimes(1));
        expect(dbMocks.logLearningEvent.mock.calls[0][0]).toEqual(expect.objectContaining({
            eventType: 'answer',
            source: 'daily',
            result: 'correct',
            evidenceStrength: 'independent'
        }));
        expect(dbMocks.logLearningEvent.mock.calls.some(([event]) => event.eventType === 'session_complete')).toBe(false);
    });

    test('runs intro → Memory Echo → practice (with and without a hint) → summary and writes the full evidence contract', async () => {
        const listener = jest.fn();
        window.addEventListener('wordquest:learning-evidence-updated', listener);
        const queue = expectedQueue(DUE_ECHOES);
        expect(queue.memoryEchoCount).toBe(2);
        expect(queue.items).toHaveLength(6);

        await openWarmup(DUE_ECHOES);

        // Intro: calm framing, no timer tile, honest Memory Echo preview.
        expect(screen.getByRole('dialog', { name: 'Daily Warm-Up & Memory Quest' })).toBeInTheDocument();
        expect(screen.getByText('6 questions')).toBeInTheDocument();
        expect(screen.getByText('Untimed')).toBeInTheDocument();
        expect(screen.getByText('2 Memory Echo')).toBeInTheDocument();
        expect(screen.getByTestId('daily-intro-echo-note')).toHaveTextContent('2 no-hint Memory Echo checks');
        expect(screen.queryByRole('timer')).toBeNull();

        start();

        for (let index = 0; index < queue.items.length; index += 1) {
            const item = queue.items[index];
            expect(progress()).toHaveTextContent(`Question ${index + 1} of 6`);
            expect(screen.getByRole('heading', { level: 4 })).toHaveTextContent(item.question);
            expect(screen.getByText(objectiveTitle(item.learningObjectiveId, 'en'))).toBeInTheDocument();
            expect(screen.getByTestId('daily-gremlin')).toHaveTextContent(dailyWarmupGremlin(item) ? dailyWarmupGremlin(item)!.name : '');

            if (isMemoryEchoItem(item)) {
                // Zero-support measurement: no hint button, ever.
                expect(screen.getByText('Memory Echo · Independent Check')).toBeInTheDocument();
                expect(screen.queryByTestId('daily-hint-button')).toBeNull();
            } else if (index === 2) {
                // First practice item: open the optional hint before answering.
                const hintButton = screen.getByTestId('daily-hint-button');
                expect(hintButton).toHaveAttribute('aria-expanded', 'false');
                fireEvent.click(hintButton);
                expect(hintButton).toHaveAttribute('aria-expanded', 'true');
                expect(screen.getByText(item.hint as string)).toBeInTheDocument();
            } else {
                expect(screen.getByText('Warm-Up Practice')).toBeInTheDocument();
                expect(screen.getByTestId('daily-hint-button')).toBeInTheDocument();
            }

            answer(item, true);

            expect(dbMocks.logLearningEvent).toHaveBeenLastCalledWith(expect.objectContaining({
                eventType: 'answer',
                source: 'daily',
                result: 'correct',
                questionHash: `daily_${item.question}`,
                questionId: item.id,
                skillTag: item.skillTag,
                learningObjectiveId: item.learningObjectiveId,
                itemFamilyId: item.itemFamilyId,
                contextId: item.contextId,
                assessmentRole: item.assessmentRole,
                reviewerStatus: 'system-reviewed',
                probeStage: item.probeStage,
                supportLevel: item.supportLevel,
                mode: 'choice',
                hintUsed: index === 2,
                latencyMs: expect.any(Number),
                evidenceStrength: isMemoryEchoItem(item) ? 'delayed-independent' : index === 2 ? 'supported' : 'independent'
            }));
            expect(dbMocks.updateObjectiveMastery).toHaveBeenLastCalledWith(expect.objectContaining({
                objectiveId: item.learningObjectiveId,
                result: 'correct',
                evidenceStrength: isMemoryEchoItem(item) ? 'delayed-independent' : index === 2 ? 'supported' : 'independent'
            }));
            expect(screen.getByTestId('daily-feedback')).toHaveTextContent('Correct!');
            expect(screen.getByTestId('daily-feedback')).toHaveTextContent(item.explanation);
            if (isMemoryEchoItem(item)) {
                expect(screen.getByTestId('daily-echo-earned')).toHaveTextContent('Retention evidence earned toward a Gold Seal');
            }
            if (index === 2) {
                expect(screen.getByText(/supported practice because a hint/)).toBeInTheDocument();
            } else {
                expect(screen.queryByText(/supported practice because a hint/)).toBeNull();
            }
            // Self-paced: nothing moves until the learner says so.
            expect(screen.getByTestId('daily-next-button')).toHaveTextContent(index === 5 ? 'See Summary' : 'Next Question');
            next();
        }

        // Summary + persistence parity.
        expect(screen.getByText('Warm-Up Complete!')).toBeInTheDocument();
        expect(screen.getByTestId('daily-result-echo')).toHaveTextContent('Memory Echo: 2 of 2 retained');
        expect(screen.getByText('100')).toBeInTheDocument();
        expect(screen.getByText('6/6')).toBeInTheDocument();
        expect(screen.getByText('100%')).toBeInTheDocument();

        const answerEvents = dbMocks.logLearningEvent.mock.calls.map(([event]) => event).filter((event) => event.eventType === 'answer');
        expect(answerEvents).toHaveLength(6);
        expect(dbMocks.logLearningEvent).toHaveBeenCalledWith({ eventType: 'session_complete', source: 'daily' });
        expect(dbMocks.logLearningEvent).toHaveBeenCalledTimes(7);

        // 10 + 14 + 16 + 18 + 20 + 22: the legacy reward rule, now driven by calm consecutive correct answers.
        expect(dbMocks.updatePlayerProfile).toHaveBeenCalledTimes(1);
        expect(dbMocks.updatePlayerProfile).toHaveBeenCalledWith(expect.objectContaining({
            lessonsCompleted: 1,
            wordsLearned: 6,
            totalXp: 100,
            dailyXpEarned: 100,
            totalStudyMinutes: 1
        }));
        expect(historyMocks.logMissionHistory).toHaveBeenCalledTimes(1);
        expect(historyMocks.logMissionHistory).toHaveBeenCalledWith(expect.objectContaining({
            levelTitle: 'Daily Warm-Up & Memory Quest',
            totalQuestions: 6,
            totalCorrect: 6,
            score: 100,
            accuracy: 1
        }));
        // Dispatched once the `session_complete` write has resolved, as the battle does.
        await waitFor(() => expect(listener).toHaveBeenCalledTimes(1));
        window.removeEventListener('wordquest:learning-evidence-updated', listener);
        expect(JSON.parse(localStorage.getItem(STATS_KEY) as string)).toEqual({
            date: TODAY,
            score: 100,
            correct: 6,
            total: 6,
            timeUsed: 0,
            completed: true
        });
        expect(screen.getByTestId('daily-close-button')).toHaveFocus();
    });

    test('records exactly one answer per question and ignores further option clicks after answering', async () => {
        await openWarmup([]);
        start();
        const item = expectedQueue([]).items[0];

        answer(item);
        await waitFor(() => expect(dbMocks.logLearningEvent).toHaveBeenCalledTimes(1));
        fireEvent.click(screen.getByTestId(`daily-option-${(item.correct_index + 1) % item.options.length}`));
        fireEvent.click(screen.getByTestId(`daily-option-${item.correct_index}`));
        expect(dbMocks.logLearningEvent).toHaveBeenCalledTimes(1);
        expect(screen.getAllByTestId('daily-feedback')).toHaveLength(1);
    });

    test('shows diagnostic distractor coaching and the Gremlin strategy on a wrong answer, and advances only on Next', async () => {
        const queue = expectedQueue([]);
        const targetIndex = queue.items.findIndex((item) => item.distractorFeedback && Object.keys(item.distractorFeedback).length > 0);
        expect(targetIndex).toBeGreaterThan(-1);
        const target = queue.items[targetIndex];
        const chosen = Object.keys(target.distractorFeedback as Record<string, unknown>)[0];
        const coaching = lookupDistractorFeedback(target.distractorFeedback, chosen, 'en');
        expect(coaching).not.toBeNull();
        const gremlin = (coaching ? gremlinForCauseTag(coaching.causeTag) : undefined) ?? dailyWarmupGremlin(target);
        expect(gremlin).toBeDefined();

        await openWarmup([]);
        start();
        for (let index = 0; index < targetIndex; index += 1) {
            answer(queue.items[index]);
            next();
        }
        expect(progress()).toHaveTextContent(`Question ${targetIndex + 1} of 6`);

        fireEvent.click(screen.getByTestId(`daily-option-${target.options.indexOf(chosen)}`));

        const feedback = screen.getByTestId('daily-feedback');
        expect(feedback).toHaveTextContent('Not quite.');
        expect(feedback).toHaveTextContent(`You chose: ${chosen}`);
        expect(feedback).toHaveTextContent(`Correct answer: ${target.options[target.correct_index]}`);
        expect(feedback).toHaveTextContent(target.explanation);
        expect(screen.getByTestId('daily-distractor-coaching')).toHaveTextContent(coaching?.tip as string);
        expect(screen.getByTestId('daily-gremlin-strategy')).toHaveTextContent(gremlinStrategyTip(gremlin as NonNullable<typeof gremlin>, 'en'));
        expect(dbMocks.logLearningEvent).toHaveBeenLastCalledWith(expect.objectContaining({
            result: 'wrong',
            evidenceStrength: 'independent',
            hintUsed: false
        }));

        // Five seconds later the learner is still reading the same feedback: no auto-advance.
        act(() => {
            jest.advanceTimersByTime(5000);
        });
        expect(progress()).toHaveTextContent(`Question ${targetIndex + 1} of 6`);
        expect(screen.getByTestId('daily-feedback')).toBeInTheDocument();
        expect(dbMocks.logLearningEvent).toHaveBeenCalledTimes(targetIndex + 1);

        next();
        expect(progress()).toHaveTextContent(`Question ${targetIndex + 2} of 6`);
        expect(screen.queryByTestId('daily-feedback')).toBeNull();
    });

    test('a wrong Memory Echo is calm: no penalty copy, no hint, and the miss is recorded honestly', async () => {
        const queue = expectedQueue(DUE_ECHOES);
        const probe = queue.items[0];
        await openWarmup(DUE_ECHOES);
        start();

        expect(screen.getByText('Memory Echo · Independent Check')).toBeInTheDocument();
        expect(screen.getByText(/24-hour check · Gold Seal check · No hints/)).toBeInTheDocument();
        expect(screen.queryByTestId('daily-hint-button')).toBeNull();

        answer(probe, false);

        expect(screen.getByTestId('daily-feedback')).toHaveTextContent('No penalty. This Memory Echo will simply come back later');
        expect(screen.queryByTestId('daily-echo-earned')).toBeNull();
        expect(screen.getByTestId('daily-gremlin-strategy')).toBeInTheDocument();
        expect(dbMocks.logLearningEvent).toHaveBeenLastCalledWith(expect.objectContaining({
            result: 'wrong',
            assessmentRole: 'delayed-probe',
            probeStage: 'day-1',
            evidenceStrength: 'delayed-independent',
            hintUsed: false
        }));
    });

    test('keeps an explicit Exit control while playing and a Close control elsewhere', async () => {
        const { onClose } = await openWarmup([]);
        expect(screen.getByLabelText('Close Daily Warm-Up')).toHaveClass('min-h-[44px]');
        expect(screen.getByLabelText('Close Daily Warm-Up')).toHaveClass('min-w-[44px]');

        start();

        const exit = screen.getByLabelText('Exit Daily Warm-Up');
        expect(exit).toHaveTextContent('Exit');
        fireEvent.click(exit);
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(dbMocks.logLearningEvent).not.toHaveBeenCalled();
    });

    test('Escape closes the dialog, focus moves in on open and returns to the trigger on close', async () => {
        const trigger = document.createElement('button');
        document.body.appendChild(trigger);
        trigger.focus();
        const onClose = jest.fn();
        const { rerender } = render(<DailyChallenge isOpen onClose={onClose} />);

        const dialog = await screen.findByRole('dialog', { name: 'Daily Warm-Up & Memory Quest' });
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(dialog).toHaveAttribute('data-reduced-motion', 'true');
        expect(dialog).toHaveFocus();

        fireEvent.keyDown(window, { key: 'Escape' });
        expect(onClose).toHaveBeenCalledTimes(1);

        rerender(<DailyChallenge isOpen={false} onClose={onClose} />);
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(trigger).toHaveFocus();
        trigger.remove();
    });

    test('renders above every fixed control: the backdrop is portalled into <body>, outside the desk container', async () => {
        // The Learner Desk lives inside PlayableApp's `relative z-10` container, where a dialog's own
        // z-index is capped below the fixed settings gear (z-50 in the root stacking context). Found by
        // the V3 browser spec: on a phone the gear sat on top of the header's Exit button (axe
        // WCAG 2.2 `target-size`). Like the Printable Worksheet, the dialog now portals into <body>.
        const desk = document.createElement('div');
        document.body.appendChild(desk);
        render(<DailyChallenge isOpen onClose={jest.fn()} />, { container: desk });
        const backdrop = await screen.findByTestId('daily-warmup-backdrop');
        expect(backdrop.parentElement).toBe(document.body);
        expect(desk.contains(backdrop)).toBe(false);
        expect(backdrop).toHaveClass('z-[80]');
        expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'true');
        desk.remove();
    });

    test('Tab cycles inside the dialog instead of escaping to the page', async () => {
        await openWarmup([]);
        const dialog = screen.getByRole('dialog');
        const buttons = within(dialog).getAllByRole('button');
        const first = buttons[0];
        const last = buttons[buttons.length - 1];

        last.focus();
        fireEvent.keyDown(dialog, { key: 'Tab' });
        expect(first).toHaveFocus();

        fireEvent.keyDown(dialog, { key: 'Tab', shiftKey: true });
        expect(last).toHaveFocus();
    });

    test('every control is at least 44px tall and the dialog stays inside the viewport', async () => {
        await openWarmup([]);
        const dialog = screen.getByRole('dialog');
        expect(dialog.className).toContain('max-h-[calc(100dvh-2rem)]');
        expect(dialog.className).toContain('overflow-hidden');
        expect(dialog.className).toContain('min-w-0');
        expect(dialog.className).toContain('w-full');
        const region = screen.getByRole('region', { name: 'Daily Warm-Up content' });
        expect(region).toHaveAttribute('tabindex', '0');
        expect(region.className).toContain('overflow-y-auto');
        expectAllControlsAtLeast44px();

        start();
        expectAllControlsAtLeast44px();

        const item = expectedQueue([]).items[0];
        answer(item);
        expectAllControlsAtLeast44px();

        // Long stems wrap instead of overflowing at 375px.
        expect(screen.getByRole('heading', { level: 4 }).className).toContain('[overflow-wrap:anywhere]');
        screen.getAllByTestId(/^daily-option-/).forEach((button) => {
            expect(button.className).toContain('break-words');
            expect(button.className).toContain('min-w-0');
        });
    });

    test('falls back to a practice-only warm-up when learning events cannot be read', async () => {
        const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        dbMocks.db.learningEvents.toArray.mockRejectedValue(new Error('IndexedDB closed'));
        const view = render(<DailyChallenge isOpen onClose={jest.fn()} />);

        await screen.findByTestId('daily-start-button');
        expect(screen.queryByTestId('daily-intro-echo-note')).toBeNull();
        expect(screen.getByText('Optional')).toBeInTheDocument();
        start();
        expect(progress()).toHaveTextContent('Question 1 of 6');
        expect(screen.getByText('Warm-Up Practice')).toBeInTheDocument();
        expect(errorSpy).toHaveBeenCalled();
        view.unmount();
        errorSpy.mockRestore();
    });

    test("shows today's completed summary from the legacy localStorage record without re-running", async () => {
        localStorage.setItem(STATS_KEY, JSON.stringify({ date: TODAY, score: 40, correct: 4, total: 6, timeUsed: 180, completed: true }));
        render(<DailyChallenge isOpen onClose={jest.fn()} />);

        expect(await screen.findByText('Warm-Up Complete!')).toBeInTheDocument();
        expect(screen.queryByTestId('daily-start-button')).toBeNull();
        expect(screen.getByText('4/6')).toBeInTheDocument();
        expect(screen.getByText('3 min')).toBeInTheDocument();
        expect(screen.getByText('67%')).toBeInTheDocument();
        expect(dbMocks.db.learningEvents.toArray).not.toHaveBeenCalled();
        expect(screen.getByTestId('daily-close-button')).toHaveFocus();
    });

    test('ignores a completed record from another day', async () => {
        localStorage.setItem(STATS_KEY, JSON.stringify({ date: '2026-07-02', score: 40, correct: 4, total: 6, timeUsed: 180, completed: true }));
        render(<DailyChallenge isOpen onClose={jest.fn()} />);

        expect(await screen.findByTestId('daily-start-button')).toBeInTheDocument();
        expect(screen.queryByText('Warm-Up Complete!')).toBeNull();
    });

    test('renders fully in Simplified Chinese with bilingual diagnostic coaching and history title', async () => {
        mockLanguage = 'zh';
        const queue = expectedQueue(DUE_ECHOES);
        const targetIndex = queue.items.findIndex((item) => !isMemoryEchoItem(item) && item.distractorFeedback && Object.values(item.distractorFeedback).some((entry) => entry.tipZh));
        expect(targetIndex).toBeGreaterThan(-1);
        const target = queue.items[targetIndex];
        const chosen = Object.entries(target.distractorFeedback as Record<string, { tip: string; tipZh?: string }>).find(([, entry]) => entry.tipZh)?.[0] as string;
        const coachingZh = lookupDistractorFeedback(target.distractorFeedback, chosen, 'zh');

        await openWarmup(DUE_ECHOES);
        expect(screen.getByRole('dialog', { name: '每日热身与记忆任务' })).toBeInTheDocument();
        expect(screen.getByText('6 道题')).toBeInTheDocument();
        expect(screen.getByText('不限时')).toBeInTheDocument();
        expect(screen.getByText('2 个记忆回声')).toBeInTheDocument();
        expect(screen.getByLabelText('关闭每日热身')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: '开始热身' }));
        expect(progress()).toHaveTextContent('第 1 题，共 6 题');
        expect(screen.getByText('记忆回声 · 独立检查')).toBeInTheDocument();
        expect(screen.queryByTestId('daily-hint-button')).toBeNull();
        expect(screen.getByLabelText('退出每日热身')).toBeInTheDocument();

        for (let index = 0; index < queue.items.length; index += 1) {
            const item = queue.items[index];
            expect(progress()).toHaveTextContent(`第 ${index + 1} 题，共 6 题`);
            expect(screen.getByText(objectiveTitle(item.learningObjectiveId, 'zh'))).toBeInTheDocument();
            if (index === targetIndex) {
                fireEvent.click(screen.getByTestId('daily-hint-button'));
                expect(screen.getByText(item.hint as string)).toBeInTheDocument();
                fireEvent.click(screen.getByTestId(`daily-option-${item.options.indexOf(chosen)}`));
                expect(screen.getByTestId('daily-distractor-coaching')).toHaveTextContent(coachingZh?.tip as string);
                expect(screen.getByTestId('daily-gremlin-strategy')).toBeInTheDocument();
                expect(screen.getByTestId('daily-feedback')).toHaveTextContent('还差一点');
            } else {
                answer(item);
                expect(screen.getByTestId('daily-feedback')).toHaveTextContent('答对了');
            }
            expect(screen.getByTestId('daily-next-button')).toHaveTextContent(index === 5 ? '查看总结' : '下一题');
            next();
        }

        expect(screen.getByText('热身完成！')).toBeInTheDocument();
        expect(historyMocks.logMissionHistory).toHaveBeenCalledWith(expect.objectContaining({ levelTitle: '每日热身与记忆任务' }));
        expect(screen.getByTestId('daily-close-button')).toHaveTextContent('关闭');
    });
});
