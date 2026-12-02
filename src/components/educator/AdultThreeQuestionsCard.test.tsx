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
});
