/**
 * Contract tests for the report cards extracted from `MissionReport.tsx` (Pedagogy & Mastery V3 / Q09).
 * Each card is a pure function of its props: these tests pin the learner-facing contract of each boundary
 * (what it renders, when it renders nothing, which callback it forwards with which arguments, and the
 * accessibility hooks the Playwright specs rely on) with fully synthetic data.
 */
import { fireEvent, render, screen, within } from '@testing-library/react';
import { translations } from '@/lib/translations';
import type { PracticePlanRun } from '@/lib/data/practicePlanRunner';
import type { LearningRunState, LearningRunSummary } from '@/lib/data/learningRunEngine';
import type { Monster, UserAnswer } from '@/store/gameStore';
import { buildCalibrationSummary } from '@/lib/data/metacognitiveCalibration';
import { buildLearningProgressRewardSummary } from '@/lib/data/learningProgressRewards';
import { buildScaffoldFadingSummary } from '@/lib/data/adaptiveScaffolding';
import { buildSessionLearningClosure } from '@/lib/data/sessionLearningClosure';
import { buildLearningClosure } from './missionReportLogic';
import {
    CalibrationSummaryCard,
    LearningEvidenceSnapshotCard,
    ProgressRewardsCard,
    ScaffoldFadingCard,
    SessionClosureTiles
} from './MissionEvidenceSummaryCards';
import { MissionDebriefAnalysis, MissionDebriefRequest } from './MissionDebriefCard';
import { SkillAccuracyBreakdown, WrongAnswersReviewList } from './MissionWrongReviewList';
import { LearningRunEncounterReport, PracticePlanBanner } from './MissionNextStepsBanner';

const en = translations.en;
const zh = translations.zh;

const monster = (id: number): Monster => ({
    id,
    type: 'grammar',
    question: `Synthetic question ${id}?`,
    options: ['visited', 'visits'],
    correct_index: 0,
    explanation: '',
    skillTag: 'past_tense_basic',
    difficulty: 'easy',
    questionMode: 'choice',
    correctAnswer: 'visited'
});

const answer = (overrides: Partial<UserAnswer> = {}): UserAnswer => ({
    questionId: 1,
    questionText: 'Synthetic question 1?',
    userChoice: 'visited',
    correctChoice: 'visited',
    isCorrect: true,
    learningObjectiveId: 'past_tense_basic',
    ...overrides
});

const planRun = (currentStepIndex: number, completedStepIds: string[]): PracticePlanRun => ({
    planId: 'plan_synthetic',
    title: 'Synthetic Plan',
    estimatedMinutes: 15,
    steps: [
        { id: 's1', type: 'practice', title: 'Step 1', objectiveId: 'past_tense_basic', estimatedMinutes: 5, questionCount: 4, supportLevel: 2, attemptKind: 'practice' },
        { id: 's2', type: 'review', title: 'Step 2', objectiveId: 'vocab_context_meaning', estimatedMinutes: 5, questionCount: 4, supportLevel: 1, attemptKind: 'review' },
        { id: 's3', type: 'transfer', title: 'Step 3', objectiveId: 'reading_detail', estimatedMinutes: 5, questionCount: 3, supportLevel: 0, attemptKind: 'transfer' }
    ],
    currentStepIndex,
    completedStepIds,
    startedAt: 1,
    updatedAt: 2
} as unknown as PracticePlanRun);

const summary: LearningRunSummary = {
    encountersCompleted: 3, correct: 5, total: 8, hintUses: 1, supportedAttempts: 3, independentAttempts: 4,
    delayedAttempts: 1, transferAttempts: 2, repairAttempts: 1, highConfidenceErrors: 0, nextStep: 'review',
    boundary: 'Synthetic boundary sentence.'
};

const learningRun = (overrides: Partial<LearningRunState> = {}): LearningRunState => ({
    phase: 'route',
    summary: null,
    completedNodeIds: ['node-a'],
    stages: [{}, {}, {}],
    ...overrides
} as unknown as LearningRunState);

describe('evidence summary cards', () => {
    const rewards = buildLearningProgressRewardSummary([
        { isCorrect: true, attemptKind: 'practice', supportLevel: 2, progressRewardKind: 'supported-practice', progressReward: { kind: 'supported-practice', xp: 8, gold: 4, counted: true } },
        { isCorrect: true, isImmediateRepair: true, attemptKind: 'practice', progressRewardKind: 'repair-success', progressReward: { kind: 'repair-success', xp: 14, gold: 8, counted: true } }
    ]);
    const scaffold = buildScaffoldFadingSummary([
        { eventType: 'answer', isCorrect: true, supportLevel: 2, evidenceStrength: 'supported' },
        { eventType: 'answer', isCorrect: true, supportLevel: 1, evidenceStrength: 'independent' },
        { eventType: 'answer', isCorrect: false, supportLevel: 1, evidenceStrength: 'independent', hintUsed: true }
    ]);
    const calibration = buildCalibrationSummary([
        { isCorrect: false, selfConfidence: 'high' },
        { isCorrect: true, selfConfidence: 'low' },
        { isCorrect: true, selfConfidence: undefined }
    ]);
    const sessionClosure = buildSessionLearningClosure([
        answer({ questionId: 1, isCorrect: true }),
        answer({ questionId: 2, isCorrect: true }),
        answer({ questionId: 3, isCorrect: false, causeTag: 'distractor_trap' })
    ]);

    test('render nothing without evidence, so a quiet session shows no empty boxes', () => {
        const { container } = render(
            <>
                <ProgressRewardsCard summary={buildLearningProgressRewardSummary([])} language="en" />
                <ScaffoldFadingCard summary={buildScaffoldFadingSummary([])} language="en" />
                <LearningEvidenceSnapshotCard closure={buildSessionLearningClosure([])} language="en" />
                <CalibrationSummaryCard summary={buildCalibrationSummary([])} language="en" />
            </>
        );

        expect(container).toBeEmptyDOMElement();
    });

    test('reward and scaffold cards state that evidence, not score, pays out and that transfer misses are not verdicts', () => {
        render(<><ProgressRewardsCard summary={rewards} language="en" /><ScaffoldFadingCard summary={scaffold} language="en" /></>);

        expect(screen.getByText('Learning Progress Rewards')).toBeInTheDocument();
        expect(rewards.countedRewards).toBeGreaterThan(0);
        expect(screen.getByText(`+${rewards.totalXp} XP · +${rewards.totalGold} Gold`)).toBeInTheDocument();
        expect(screen.getByText(/XP and gold come from traceable learning evidence/i)).toBeInTheDocument();
        expect(screen.getByText('Support Fading & Transfer Evidence')).toBeInTheDocument();
        expect(screen.getByText(/Transfer misses only guide the next support step; they are not ability verdicts\./)).toBeInTheDocument();
    });

    test('the same cards read in Chinese', () => {
        render(<><ProgressRewardsCard summary={rewards} language="zh" /><ScaffoldFadingCard summary={scaffold} language="zh" /></>);

        expect(screen.getByText('学习进步奖励')).toBeInTheDocument();
        expect(screen.getByText('支架淡出与迁移证据')).toBeInTheDocument();
        expect(screen.getByText('带支架练习')).toBeInTheDocument();
    });

    test('the evidence snapshot lists each objective with its state badge and next action', () => {
        render(<LearningEvidenceSnapshotCard closure={sessionClosure} language="en" />);

        expect(screen.getByText('Learning Evidence Snapshot')).toBeInTheDocument();
        // One objective row with the honest per-objective detail (no transfer attempts were made) and next action.
        expect(screen.getByText('2/3 correct · transfer evidence 0/0 · 67%')).toBeInTheDocument();
        expect(screen.getByText('Needs repair')).toBeInTheDocument();
        expect(screen.getByText('Repair the mistake pattern before moving on.')).toBeInTheDocument();
        expect(screen.getByText("Repair Basic Past Tense, then continue today's path.")).toBeInTheDocument();
    });

    test('the calibration card frames self-ratings as review hints only', () => {
        render(<CalibrationSummaryCard summary={calibration} language="en" />);

        const card = screen.getByText('Confidence Calibration Summary').closest('div.rounded-2xl');
        expect(card).not.toBeNull();
        expect(within(card as HTMLElement).getByText('2 optional ratings')).toBeInTheDocument();
        expect(screen.getByText('High-confidence errors').nextElementSibling).toHaveTextContent('1');
        expect(screen.getByText('Low-confidence correct').nextElementSibling).toHaveTextContent('1');
        expect(screen.getByText(/they do not affect mastery or final judgments/i)).toBeInTheDocument();
    });

    test('closure tiles always render the three honest headlines, even for an empty session', () => {
        render(<SessionClosureTiles closure={buildLearningClosure([], 'en')} language="en" />);

        expect(screen.getByText('Strongest Observation')).toBeInTheDocument();
        expect(screen.getByText('Current Bottleneck')).toBeInTheDocument();
        expect(screen.getByText('Next Practice')).toBeInTheDocument();
        expect(screen.getByText('Collecting evidence')).toBeInTheDocument();
        expect(screen.getByText('No clear bottleneck')).toBeInTheDocument();
    });
});

describe('tactical debrief card', () => {
    const debrief = { mvp_skill: 'Vocabulary in Context', weakness: 'Reading Inference', advice: 'Reread the sentence.', mistake_analysis: 'Past forms were over-generalised.' };

    test('without an API key the request is disabled, says why, and hands key entry back to the host', () => {
        const onAnalyze = jest.fn();
        const onConfigureKey = jest.fn();
        render(<MissionDebriefRequest isLoading={false} hasApiKey={false} analysisError={null} onAnalyze={onAnalyze} onConfigureKey={onConfigureKey} t={en} />);

        expect(screen.getByRole('button', { name: 'Generate Tactical Analysis' })).toBeDisabled();
        expect(screen.getByText(en.mentor.noKey)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: en.input.configureKey }));
        expect(onConfigureKey).toHaveBeenCalledTimes(1);
        expect(onAnalyze).not.toHaveBeenCalled();
    });

    test('with a key the request is enabled and an offline error is shown as a soft warning', () => {
        const onAnalyze = jest.fn();
        render(<MissionDebriefRequest isLoading={false} hasApiKey analysisError={en.report.offlineAnalysis} onAnalyze={onAnalyze} onConfigureKey={jest.fn()} t={en} />);

        fireEvent.click(screen.getByRole('button', { name: 'Generate Tactical Analysis' }));
        expect(onAnalyze).toHaveBeenCalledTimes(1);
        expect(screen.getByText(en.report.offlineAnalysis)).toHaveClass('text-yellow-400');
        expect(screen.queryByRole('button', { name: en.input.configureKey })).not.toBeInTheDocument();
    });

    test('the loading state disables the request and swaps the icon for a spinner', () => {
        render(<MissionDebriefRequest isLoading hasApiKey analysisError={null} onAnalyze={jest.fn()} onConfigureKey={jest.fn()} t={en} />);

        expect(screen.getByRole('button', { name: 'Generate Tactical Analysis' })).toBeDisabled();
        expect(document.querySelector('.animate-spin')).not.toBeNull();
        expect(document.querySelector('.lucide-sparkles')).toBeNull();
    });

    test('the analysis card shows the four debrief fields and only explains itself when it is the local fallback', () => {
        const base = { analysisError: en.report.offlineAnalysis, t: en };
        const { rerender } = render(<MissionDebriefAnalysis {...base} analysis={debrief} analysisSource="local" />);

        expect(screen.getByRole('heading', { level: 3, name: 'Mission Debrief' })).toBeInTheDocument();
        expect(screen.getByText('Vocabulary in Context')).toBeInTheDocument();
        expect(screen.getByText('Reading Inference')).toBeInTheDocument();
        expect(screen.getByText('“Reread the sentence.”')).toBeInTheDocument();
        expect(screen.getByText('Tactical Analysis:')).toBeInTheDocument();
        expect(screen.getByText('Past forms were over-generalised.')).toBeInTheDocument();
        expect(screen.getByText(en.report.offlineAnalysis)).toBeInTheDocument();

        rerender(<MissionDebriefAnalysis {...base} analysis={debrief} analysisSource="ai" />);
        expect(screen.queryByText(en.report.offlineAnalysis)).not.toBeInTheDocument();

        rerender(<MissionDebriefAnalysis {...base} analysis={{ ...debrief, mistake_analysis: undefined }} analysisSource="ai" />);
        expect(screen.queryByText('Tactical Analysis:')).not.toBeInTheDocument();

        // The Chinese table renders the same fields with its own labels and offline notice.
        rerender(<MissionDebriefAnalysis analysis={debrief} analysisError={zh.report.offlineAnalysis} analysisSource="local" t={zh} />);
        expect(screen.getByRole('heading', { level: 3, name: '任务简报' })).toBeInTheDocument();
        expect(screen.getByText('战术分析：')).toBeInTheDocument();
        expect(screen.getByText(zh.report.offlineAnalysis)).toBeInTheDocument();
    });
});

describe('skill breakdown and wrong-answer review', () => {
    test('the breakdown lists skills weakest first with a bar that never collapses below 5%', () => {
        const { container, rerender } = render(
            <SkillAccuracyBreakdown entries={[]} language="en" t={en} />
        );
        expect(container).toBeEmptyDOMElement();

        rerender(
            <SkillAccuracyBreakdown
                entries={[
                    { key: 'past_tense_basic', accuracy: 0, attempts: 3 },
                    { key: 'vocab_context_meaning', accuracy: 0.75, attempts: 4 }
                ]}
                language="en"
                t={en}
            />
        );
        expect(screen.getByRole('heading', { level: 3, name: 'Skill Accuracy' })).toBeInTheDocument();
        expect(within(container).getByText('Basic Past Tense')).toBeInTheDocument();
        expect(screen.getByText('0% · 3 tries')).toBeInTheDocument();
        expect(screen.getByText('75% · 4 tries')).toBeInTheDocument();
        const bars = container.querySelectorAll('.h-full.bg-primary');
        expect(bars[0]).toHaveStyle({ width: '5%' });
        expect(bars[1]).toHaveStyle({ width: '75%' });
    });

    test('the review list forwards (questionId, question) for each wrong answer and locks a queued one', () => {
        const onQueue = jest.fn();
        const question = monster(7);
        const details = [{ answer: answer({ questionId: 7, isCorrect: false }), question }];
        const { rerender } = render(<WrongAnswersReviewList details={[]} queuedIds={new Set()} onQueue={onQueue} t={en} />);
        expect(screen.getByText('No mistakes this run!')).toBeInTheDocument();

        rerender(<WrongAnswersReviewList details={details} queuedIds={new Set()} onQueue={onQueue} t={en} />);
        expect(screen.getByRole('heading', { level: 3, name: 'Revenge Queue' })).toBeInTheDocument();
        expect(screen.getByText('Correct: visited')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Queue for next mission' }));
        expect(onQueue).toHaveBeenCalledWith(7, question);

        rerender(<WrongAnswersReviewList details={details} queuedIds={new Set([7])} onQueue={onQueue} t={en} />);
        expect(screen.getByRole('button', { name: 'Queued' })).toBeDisabled();
        expect(onQueue).toHaveBeenCalledTimes(1);
    });
});

describe('next-step banners', () => {
    const basePlan = { language: 'en' as const, isContinuing: false, continuePlanError: null, onContinue: jest.fn() };

    test('the practice plan banner names the next step and forwards Continue Path only while a step is pending', () => {
        const onContinue = jest.fn();
        const { container, rerender } = render(<PracticePlanBanner run={null} language="en" isContinuing={false} continuePlanError={null} onContinue={onContinue} />);
        expect(container).toBeEmptyDOMElement();

        rerender(<PracticePlanBanner {...basePlan} run={planRun(1, ['s1'])} onContinue={onContinue} />);
        expect(screen.getByText("Today's Learning Path")).toBeInTheDocument();
        expect(screen.getByText('1/3 complete')).toBeInTheDocument();
        expect(screen.getByText('Review Vocabulary in Context')).toBeInTheDocument();
        expect(screen.getByText('Due review comes first because it has the highest forgetting risk.')).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Continue Path' }));
        expect(onContinue).toHaveBeenCalledTimes(1);

        rerender(<PracticePlanBanner {...basePlan} run={planRun(1, ['s1'])} isContinuing continuePlanError="Could not continue today's path." onContinue={onContinue} />);
        expect(screen.getByRole('button', { name: 'Continue Path' })).toBeDisabled();
        expect(screen.getByText("Could not continue today's path.")).toBeInTheDocument();

        rerender(<PracticePlanBanner {...basePlan} run={planRun(3, ['s1', 's2', 's3'])} language="zh" onContinue={onContinue} />);
        expect(screen.getByText('今日学习路径')).toBeInTheDocument();
        expect(screen.getByText(/今天的路径已经完成/)).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Continue Path' })).not.toBeInTheDocument();
        expect(onContinue).toHaveBeenCalledTimes(1);
    });

    test('the encounter report is a labelled section with a live route status and a single 48px CTA', () => {
        const onContinue = jest.fn();
        const onFinish = jest.fn();
        const answers = [
            answer({ questionId: 1, isCorrect: true, evidenceStrength: 'supported' }),
            answer({ questionId: 2, isCorrect: true, evidenceStrength: 'independent' }),
            answer({ questionId: 3, isCorrect: false, isImmediateRepair: true })
        ];
        const props = { answers, isZh: false, onContinue, onFinish };
        const { rerender } = render(
            <LearningRunEncounterReport {...props} run={learningRun({ phase: 'encounter' })} evidenceSaved={false} />
        );
        const section = screen.getByRole('region', { name: 'Encounter complete' });
        expect(section).toHaveAttribute('aria-labelledby', 'learning-run-report-title');
        // Encounter metrics come from this session's answers, not from a run summary.
        expect(within(section).getByText('Correct').nextElementSibling).toHaveTextContent('2/3');
        expect(within(section).getByText('Supported').nextElementSibling).toHaveTextContent('1');
        expect(within(section).getByText('Independent').nextElementSibling).toHaveTextContent('1');
        expect(within(section).getByText('Repairs').nextElementSibling).toHaveTextContent('1');
        // Until the shell confirms the evidence is saved, the CTA waits with an announced status.
        const waiting = within(section).getByRole('button', { name: 'Saving…' });
        expect(waiting).toBeDisabled();
        expect(waiting).toHaveClass('min-h-12');
        expect(within(section).getByText('Saving local evidence…')).toHaveAttribute('aria-live', 'polite');
        fireEvent.click(waiting);
        expect(onContinue).not.toHaveBeenCalled();
        expect(onFinish).not.toHaveBeenCalled();

        // Saved, but the encounter itself still blocks navigation.
        rerender(<LearningRunEncounterReport {...props} run={learningRun({ phase: 'encounter' })} evidenceSaved />);
        expect(within(section).getByRole('button', { name: 'Return to expedition map' })).toBeDisabled();
        expect(within(section).getByText('1/3 encounters complete')).toHaveAttribute('aria-live', 'polite');

        // Route phase: back to the map.
        rerender(<LearningRunEncounterReport {...props} run={learningRun({ phase: 'route' })} evidenceSaved />);
        fireEvent.click(within(section).getByRole('button', { name: 'Return to expedition map' }));
        expect(onContinue).toHaveBeenCalledTimes(1);
        expect(onFinish).not.toHaveBeenCalled();

        // Strategy phase: pick the next strategy.
        rerender(<LearningRunEncounterReport {...props} run={learningRun({ phase: 'strategy' })} evidenceSaved />);
        expect(within(section).getByRole('button', { name: 'Choose next strategy' })).toBeEnabled();

        // Complete: the run's own boundary sentence, the summary metrics and the finish action.
        rerender(<LearningRunEncounterReport {...props} run={learningRun({ phase: 'complete', summary, completedNodeIds: ['a', 'b', 'c'] })} evidenceSaved />);
        expect(screen.getByRole('heading', { level: 2, name: 'Expedition complete' })).toBeInTheDocument();
        expect(within(section).getByText('Synthetic boundary sentence.')).toBeInTheDocument();
        expect(within(section).getByText('All three route stages are complete.')).toBeInTheDocument();
        expect(within(section).getByText('Delayed').nextElementSibling).toHaveTextContent('1');
        expect(within(section).queryByText('Repairs')).not.toBeInTheDocument();
        fireEvent.click(within(section).getByRole('button', { name: 'Save evidence and finish expedition' }));
        expect(onFinish).toHaveBeenCalledTimes(1);
        expect(onContinue).toHaveBeenCalledTimes(1);

        rerender(<LearningRunEncounterReport {...props} isZh run={learningRun({ phase: 'complete', summary })} evidenceSaved />);
        expect(screen.getByRole('heading', { level: 2, name: '本次远征完成' })).toBeInTheDocument();
        expect(within(section).getByText('三段路线已完成。')).toBeInTheDocument();
        expect(within(section).getByRole('button', { name: '保存证据并结束远征' })).toBeEnabled();
    });
});
