import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AdultThreeQuestionsCard, deriveAdultThreeQuestions, type MasteryRowLike } from './AdultThreeQuestionsCard';
import { translations } from '@/lib/translations';
import type { LearningEvent } from '@/db/db';
import { getGremlin } from '@/lib/data/gremlins';

function answer(overrides: Partial<LearningEvent> & { learningObjectiveId: string; timestamp: number }): LearningEvent {
    return {
        eventType: 'answer',
        result: 'correct',
        evidenceStrength: 'independent',
        supportLevel: 1,
        source: 'battle',
        ...overrides
    } as LearningEvent;
}

const NOW = 1_700_000_000_000;

describe('deriveAdultThreeQuestions', () => {
    test('recommends a local quest when there is no evidence yet and never divides by zero', () => {
        const summary = deriveAdultThreeQuestions([], []);
        expect(summary).toEqual(expect.objectContaining({
            windowAttempts: 0,
            independentCorrect: 0,
            supportedAttempts: 0,
            repairCompletions: 0,
            hintRate: null,
            topGremlin: null,
            nextStep: { kind: 'start' }
        }));
        expect(summary.strategyAnalytics).toEqual(expect.objectContaining({
            strategyUsedCount: 0,
            topStrategy: null,
            independentAfterStrategyCount: 0,
            twinChecksAttempted: 0,
            twinTransferRate: null
        }));
        expect(deriveAdultThreeQuestions(null, null).nextStep).toEqual({ kind: 'start' });
    });

    test('counts independent correct answers per objective and marks retention from events or mastery rows', () => {
        const mastery: MasteryRowLike[] = [
            { objectiveId: 'reading_detail', independentAttempts: 2, transferAttempts: 0, delayedProbeAttempts: 0, evidenceStatus: 'developing' },
            { objectiveId: 'vocab_context_meaning', independentAttempts: 4, transferAttempts: 1, delayedProbeAttempts: 1, evidenceStatus: 'retained' }
        ];
        const summary = deriveAdultThreeQuestions([
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW }),
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, evidenceStrength: 'supported' }),
            answer({ learningObjectiveId: 'reading_detail', timestamp: NOW, evidenceStrength: 'delayed-independent', assessmentRole: 'delayed-probe' }),
            answer({ learningObjectiveId: 'reading_inference', timestamp: NOW, evidenceStrength: 'no-credit' })
        ], mastery);

        expect(summary.windowAttempts).toBe(3);
        expect(summary.independentCorrect).toBe(2);
        expect(summary.independentObjectives).toEqual(['past_tense_basic', 'reading_detail']);
        expect(summary.retainedObjectives).toEqual(['reading_detail', 'vocab_context_meaning']);
        expect(summary.supportedAttempts).toBe(1);
    });

    test('reports supported attempts, repairs, a hidden hint rate below three attempts, and the top Gremlin', () => {
        const events = [
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, result: 'wrong', evidenceStrength: 'supported', hintUsed: true, causeTag: 'past tense' }),
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, result: 'wrong', evidenceStrength: 'supported', hintUsed: true, causeTag: 'past tense' }),
            answer({ learningObjectiveId: 'present_simple', timestamp: NOW, result: 'wrong', evidenceStrength: 'supported', causeTag: 'plural form' })
        ];
        const summary = deriveAdultThreeQuestions(events, []);
        expect(summary.supportedAttempts).toBe(3);
        expect(summary.repairCompletions).toBe(0);
        expect(summary.hintRate).toBeCloseTo(2 / 3);
        expect(summary.topGremlin).toEqual({ profile: getGremlin('clock-thief'), count: 2 });

        const hidden = deriveAdultThreeQuestions(events.slice(0, 2), []);
        expect(hidden.hintRate).toBeNull();

        const repaired = deriveAdultThreeQuestions([
            ...events,
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, evidenceStrength: 'supported', assessmentRole: 'immediate-repair' })
        ], []);
        expect(repaired.repairCompletions).toBe(1);
    });

    test('picks one next step by evidence: practise the slipping objective, then retention, then transfer', () => {
        const slipping = deriveAdultThreeQuestions([
            answer({ learningObjectiveId: 'present_simple', timestamp: NOW, result: 'wrong', evidenceStrength: 'independent', causeTag: 'plural form' }),
            answer({ learningObjectiveId: 'present_simple', timestamp: NOW, result: 'wrong', evidenceStrength: 'independent', causeTag: 'plural form' }),
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW })
        ], []);
        expect(slipping.nextStep).toEqual({ kind: 'practice', objectiveId: 'present_simple', gremlin: getGremlin('echo-skip') });

        const noRetention = deriveAdultThreeQuestions([answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW })], []);
        expect(noRetention.nextStep.kind).toBe('review');
        expect(noRetention.nextStep.objectiveId).toBe('past_tense_basic');

        const retained = deriveAdultThreeQuestions([
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, evidenceStrength: 'transfer-independent', assessmentRole: 'transfer' })
        ], []);
        expect(retained.nextStep.kind).toBe('transfer');
        expect(retained.nextStep.objectiveId).toBe('past_tense_basic');
    });

    test('derives strategy independence and twin-repair transfer analytics from newest-first events without touching existing fields', () => {
        const newestFirst = [
            answer({ learningObjectiveId: 'reading_inference', timestamp: NOW + 30_000, isTwinRepairCheck: true }),
            answer({ learningObjectiveId: 'reading_inference', timestamp: NOW + 20_000, result: 'wrong', evidenceStrength: 'supported', hintUsed: true, isTwinRepairCheck: true }),
            answer({ learningObjectiveId: 'reading_inference', timestamp: NOW + 10_000, isTwinRepairCheck: true }),
            // Independent before any tool on this objective: not a strategy-to-independence success.
            answer({ learningObjectiveId: 'present_simple', timestamp: NOW + 5_000 }),
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + 4_000 }),
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + 3_000, evidenceStrength: 'supported', hintUsed: true, strategyUsed: 'time-lens' }),
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW + 2_000, result: 'wrong', evidenceStrength: 'supported', hintUsed: true, strategyUsed: 'time-lens', causeTag: 'past tense' }),
            answer({ learningObjectiveId: 'reading_detail', timestamp: NOW + 1_000, result: 'wrong', evidenceStrength: 'supported', hintUsed: true, strategyUsed: 'echo-read' })
        ];
        const snapshot = [...newestFirst];
        const summary = deriveAdultThreeQuestions(newestFirst, []);
        expect(summary.strategyAnalytics).toEqual({
            strategyUsedCount: 3,
            byStrategy: { 'time-lens': 2, 'subject-link': 0, 'eliminate-trap': 0, 'echo-read': 1 },
            topStrategy: { id: 'time-lens', count: 2 },
            independentAfterStrategyCount: 1,
            independentAfterStrategyObjectives: ['past_tense_basic'],
            twinChecksAttempted: 3,
            twinChecksCorrect: 2,
            twinTransferRate: 2 / 3
        });
        // Existing fields keep their meaning: a tool use is a supported, hinted attempt and a slip.
        expect(summary.windowAttempts).toBe(8);
        expect(summary.supportedAttempts).toBe(4);
        expect(summary.independentCorrect).toBe(4);
        expect(summary.hintRate).toBeCloseTo(4 / 8);
        // Both reading slips resolve to Fog-Clue, so the existing top-Gremlin logic is unaffected by the new lines.
        expect(summary.topGremlin).toEqual({ profile: getGremlin('fog-clue'), count: 2 });
        // The caller's newest-first array is left untouched.
        expect(newestFirst).toEqual(snapshot);
    });
});

describe('AdultThreeQuestionsCard', () => {
    const events = [
        answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW }),
        answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW }),
        answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, result: 'wrong', evidenceStrength: 'supported', hintUsed: true, causeTag: 'past tense', assessmentRole: 'immediate-repair' }),
        answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW, evidenceStrength: 'supported', assessmentRole: 'immediate-repair' }),
        answer({ learningObjectiveId: 'reading_detail', timestamp: NOW, evidenceStrength: 'delayed-independent', assessmentRole: 'delayed-probe' })
    ];

    test('answers the three questions with counts and qualified objectives, never XP or streaks', () => {
        render(<AdultThreeQuestionsCard t={translations.en} events={events} />);

        expect(screen.getByRole('heading', { name: 'Adult three questions' })).toBeInTheDocument();
        expect(screen.getByTestId('adult-q1')).toHaveTextContent('3 independent correct answers across 2 objective(s): Basic Past Tense, Reading for Details.');
        expect(screen.getByTestId('adult-q1-retained')).toHaveTextContent('Retained or transferred: Reading for Details.');
        expect(screen.getByTestId('adult-q2')).toHaveTextContent('2 supported attempts, 1 repair(s) completed, hint use 20%.');
        expect(screen.getByTestId('adult-q2-gremlin')).toHaveTextContent('Most common Gremlin: Clock-Thief Gremlin (1 slips).');
        expect(screen.getByTestId('adult-q3-step')).toHaveTextContent('Try a 10-minute New Story Quest');
        expect(screen.getByTestId('adult-three-questions')).toHaveTextContent('supporting evidence, not a final judgement');
        // No numeric XP or streak metrics anywhere in the card (the subtitle names them only to exclude them).
        expect(document.body.textContent).not.toMatch(/\d+\s*XP|XP\s*[:：]\s*\d|streak\s*[:：]?\s*\d|\d+\s*day streak/i);
    });

    test('wires the launch and export actions, marking the receipt export as private', () => {
        const onLaunchStep = jest.fn();
        const onExportReceipt = jest.fn();
        render(<AdultThreeQuestionsCard t={translations.en} events={events} onLaunchStep={onLaunchStep} onExportReceipt={onExportReceipt} />);

        fireEvent.click(screen.getByTestId('adult-launch'));
        expect(onLaunchStep).toHaveBeenCalledWith(expect.objectContaining({ kind: 'transfer', objectiveId: 'reading_detail' }));
        expect(screen.getByTestId('adult-export-receipt')).toHaveAttribute('data-export-private', 'true');
        fireEvent.click(screen.getByTestId('adult-export-receipt'));
        expect(onExportReceipt).toHaveBeenCalledTimes(1);
    });

    test('shows the honest empty state and no launch button when there is nothing to launch', () => {
        render(<AdultThreeQuestionsCard t={translations.en} events={[]} onLaunchStep={jest.fn()} />);
        expect(screen.getByTestId('adult-q1')).toHaveTextContent('No independent recall yet.');
        expect(screen.getByTestId('adult-q2')).toHaveTextContent('No supported attempts or mistakes recorded');
        expect(screen.getByTestId('adult-q3-step')).toHaveTextContent('Do one local quest together');
        expect(screen.queryByTestId('adult-launch')).not.toBeInTheDocument();
    });

    test('loads local evidence lazily when no events are provided and survives a failing loader', async () => {
        const loadEvents = jest.fn(async () => events);
        render(<AdultThreeQuestionsCard t={translations.en} loadEvents={loadEvents} />);
        expect(screen.getByRole('status')).toHaveTextContent('Reading local evidence');
        await waitFor(() => expect(screen.getByTestId('adult-q1')).toHaveTextContent('3 independent correct answers'));
        expect(loadEvents).toHaveBeenCalledTimes(1);
    });

    test('falls back to the empty state when the loader rejects', async () => {
        const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        render(<AdultThreeQuestionsCard t={translations.en} loadEvents={jest.fn(async () => { throw new Error('db down'); })} />);
        await waitFor(() => expect(screen.getByTestId('adult-q1')).toHaveTextContent('No independent recall yet.'));
        expect(screen.queryByRole('status')).not.toBeInTheDocument();
        consoleError.mockRestore();
    });

    test('renders Chinese copy and localized Gremlin names', () => {
        render(
            <AdultThreeQuestionsCard
                t={translations.zh as unknown as (typeof translations)['en']}
                language="zh"
                events={[
                    answer({ learningObjectiveId: 'present_simple', timestamp: NOW, result: 'wrong', evidenceStrength: 'independent', causeTag: 'plural form' }),
                    answer({ learningObjectiveId: 'present_simple', timestamp: NOW, result: 'wrong', evidenceStrength: 'independent', causeTag: 'plural form' })
                ]}
            />
        );
        expect(screen.getByRole('heading', { name: '成人三问' })).toBeInTheDocument();
        expect(screen.getByTestId('adult-q3-step')).toHaveTextContent('花 10 分钟练习一般现在时：用一轮排雷修复抓住漏音小淘气。');
        expect(screen.getByTestId('adult-q2-gremlin')).toHaveTextContent('漏音小淘气（2 次失误）');
    });

    describe('P12 strategy independence and twin-repair transfer lines', () => {
        const MINUTE = 60_000;
        /** Three tool uses (time-lens twice), one later independent success on the same objective, and 2/3 twin re-checks held. */
        const strategyEvents = [
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW - 7 * MINUTE, result: 'wrong', evidenceStrength: 'supported', hintUsed: true, strategyUsed: 'time-lens', causeTag: 'past tense' }),
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW - 6 * MINUTE, evidenceStrength: 'supported', hintUsed: true, strategyUsed: 'time-lens' }),
            answer({ learningObjectiveId: 'past_tense_basic', timestamp: NOW - 5 * MINUTE }),
            // Independent, but this objective never saw a tool: not an after-strategy success.
            answer({ learningObjectiveId: 'reading_detail', timestamp: NOW - 4 * MINUTE }),
            answer({ learningObjectiveId: 'present_simple', timestamp: NOW - 3 * MINUTE, result: 'wrong', evidenceStrength: 'supported', hintUsed: true, strategyUsed: 'echo-read', causeTag: 'plural form' }),
            // Delayed Twin Verification Checks on new sentences: two of three held.
            answer({ learningObjectiveId: 'reading_inference', timestamp: NOW - 150_000, isTwinRepairCheck: true }),
            answer({ learningObjectiveId: 'reading_inference', timestamp: NOW - 100_000, result: 'wrong', evidenceStrength: 'supported', hintUsed: true, isTwinRepairCheck: true }),
            answer({ learningObjectiveId: 'reading_inference', timestamp: NOW - 50_000, isTwinRepairCheck: true })
        ];
        const twinChecks = strategyEvents.slice(-3);

        test('names the most-used tool, the later independent solves, and the twin re-check ratio in English', () => {
            render(<AdultThreeQuestionsCard t={translations.en} events={strategyEvents} />);

            expect(screen.getByTestId('adult-q2-strategies')).toHaveTextContent('Strategy Pouch tools were opened on 3 answer(s); most-used tool: Time Lens.');
            expect(screen.getByTestId('adult-q2-independence')).toHaveTextContent('After practising with a strategy tool, 1 item(s) were later solved without it, across 1 objective(s): Basic Past Tense.');
            expect(screen.getByTestId('adult-q2-twin-checks')).toHaveTextContent('Delayed rule re-checks on new sentences (after a repair): 2/3 held. The rule held on 67% of re-checks so far.');
            // Pre-existing lines are untouched.
            expect(screen.getByTestId('adult-q2')).toHaveTextContent('4 supported attempts, 0 repair(s) completed, hint use 50%.');
            expect(screen.getByTestId('adult-q2-gremlin')).toHaveTextContent('Most common Gremlin: Clock-Thief Gremlin (1 slips).');
        });

        test('renders the same lines in Chinese with localized tool and objective names', () => {
            render(
                <AdultThreeQuestionsCard
                    t={translations.zh as unknown as (typeof translations)['en']}
                    language="zh"
                    events={strategyEvents}
                />
            );
            expect(screen.getByTestId('adult-q2-strategies')).toHaveTextContent('策略工具包在 3 次作答中打开过；最常用的工具：时间放大镜。');
            expect(screen.getByTestId('adult-q2-independence')).toHaveTextContent('用策略工具练习之后，有 1 道题后来不用工具独立解出，覆盖 1 个目标：基础过去时。');
            expect(screen.getByTestId('adult-q2-twin-checks')).toHaveTextContent('修复后的新句子规则复查：2/3 次规则成立。目前规则在 67% 的复查中成立。');
        });

        test('hides all three lines when no tool was used and no twin check was attempted', () => {
            render(<AdultThreeQuestionsCard t={translations.en} events={events} />);
            expect(screen.getByTestId('adult-q2')).toBeInTheDocument();
            expect(screen.queryByTestId('adult-q2-strategies')).not.toBeInTheDocument();
            expect(screen.queryByTestId('adult-q2-independence')).not.toBeInTheDocument();
            expect(screen.queryByTestId('adult-q2-twin-checks')).not.toBeInTheDocument();

            render(<AdultThreeQuestionsCard t={translations.en} events={[]} />);
            expect(screen.queryByTestId('adult-q2-strategies')).not.toBeInTheDocument();
            expect(screen.queryByTestId('adult-q2-independence')).not.toBeInTheDocument();
            expect(screen.queryByTestId('adult-q2-twin-checks')).not.toBeInTheDocument();
        });

        test('shows only raw twin counts below three attempts and the percentage from three attempts on', () => {
            const { unmount } = render(<AdultThreeQuestionsCard t={translations.en} events={twinChecks.slice(0, 2)} />);
            expect(screen.getByTestId('adult-q2-twin-checks')).toHaveTextContent('1/2 held. Percentage hidden (fewer than 3 re-checks).');
            expect(screen.getByTestId('adult-q2-twin-checks')).not.toHaveTextContent('%');
            // A twin check alone is not strategy use, so the other two lines stay hidden.
            expect(screen.queryByTestId('adult-q2-strategies')).not.toBeInTheDocument();
            expect(screen.queryByTestId('adult-q2-independence')).not.toBeInTheDocument();
            unmount();

            render(<AdultThreeQuestionsCard t={translations.en} events={twinChecks.slice(0, 1)} />);
            expect(screen.getByTestId('adult-q2-twin-checks')).toHaveTextContent('1/1 held. Percentage hidden (fewer than 3 re-checks).');
            expect(screen.getByTestId('adult-q2-twin-checks')).not.toHaveTextContent('%');
        });

        test('keeps raw tool ids, flags, and field names off the screen', () => {
            render(<AdultThreeQuestionsCard t={translations.en} events={strategyEvents} />);
            const text = document.body.textContent ?? '';
            for (const token of ['time-lens', 'echo-read', 'strategyUsed', 'isTwinRepairCheck']) {
                expect(text).not.toContain(token);
            }
            // Support evidence only: no high-stakes ability labels.
            expect(text).not.toMatch(/mastered|passed|passed exam|failure|failed/i);
        });

        test('uses WCAG AA loading copy contrast on the white card surface', async () => {
            render(<AdultThreeQuestionsCard t={translations.en} loadEvents={jest.fn(async () => strategyEvents)} />);
            const status = screen.getByRole('status');
            expect(status).toHaveClass('text-slate-600');
            expect(status).not.toHaveClass('text-slate-500');
            await waitFor(() => expect(screen.getByTestId('adult-q2-strategies')).toBeInTheDocument());
        });
    });
});
