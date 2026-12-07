'use client';

import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
    ArrowRight,
    BookOpen,
    Brain,
    CalendarClock,
    Check,
    Clock3,
    Compass,
    Flag,
    Flame,
    Footprints,
    Lightbulb,
    LockKeyhole,
    Map as MapIcon,
    RotateCcw,
    Route,
    ShieldCheck,
    Sparkles,
    Target,
    Wrench
} from 'lucide-react';
import {
    LEARNING_RUN_STRATEGIES,
    learningRunProgress,
    selectableLearningRunNodes,
    type LearningRunEncounterType,
    type LearningRunNode,
    type LearningRunState,
    type LearningRunStrategyId
} from '@/lib/data/learningRunEngine';
import { getActiveUnitPack, loadLearningRunNodeLaunch } from '@/lib/data/learningRunAdapter';
import { deriveStoryChapterProgress, getStoryChapterForPack, type StoryChapterProgress } from '@/lib/data/storyChapter';
import { useGameStore } from '@/store/gameStore';
import { useSettingsStore } from '@/store/settingsStore';
import { cn } from '@/lib/utils';
import { objectiveTitle } from '@/lib/data/learningObjectives';
import { TomeCompanion } from '@/components/TomeCompanion';
import { StoryChapterCard, storyChapterTranslations } from '@/components/StoryChapterCard';
import { translations } from '@/lib/translations';

const TYPE_STYLE: Record<LearningRunEncounterType, string> = {
    practice: 'border-sky-500/35 bg-sky-500/10 text-sky-700 dark:text-sky-300',
    review: 'border-violet-500/35 bg-violet-500/10 text-violet-700 dark:text-violet-300',
    repair: 'border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300',
    challenge: 'border-fuchsia-500/35 bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300',
    transfer: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    checkpoint: 'border-primary/35 bg-primary/10 text-primary'
};

const TYPE_LABEL: Record<LearningRunEncounterType, { en: string; zh: string }> = {
    practice: { en: 'Supported practice', zh: '支架练习' },
    review: { en: 'Scheduled review', zh: '到期复习' },
    repair: { en: 'Error repair', zh: '错误修复' },
    challenge: { en: 'Independent recall', zh: '独立提取' },
    transfer: { en: 'Fresh-context transfer', zh: '新语境迁移' },
    checkpoint: { en: 'Evidence checkpoint', zh: '证据检查点' }
};

const STAGE_TITLE_ZH = ['选择起始路线', '根据证据调整路线', '证据检查点'];

// Kid-friendly copy (docs/GLM_EXECUTION_PACK/01_GAMIFICATION_AND_JOY_DESIGN.md, section 5).
// Shown alongside the transparent evidence labels, never instead of them, so
// adult-facing wording and every existing test selector stay intact.
const KID_LABEL: Record<LearningRunEncounterType, { en: string; zh: string }> = {
    practice: { en: 'Clue Warm-Up', zh: '线索热身' },
    review: { en: 'Memory Map', zh: '记忆地图' },
    repair: { en: 'Bug Fixer', zh: '漏洞修复' },
    challenge: { en: 'Solo Challenge', zh: '独立通关' },
    transfer: { en: 'New Story Quest', zh: '新故事挑战' },
    checkpoint: { en: 'Story Finale', zh: '故事终章' }
};

const DELAYED_PROBE_KID_LABEL = { en: 'Memory Echo', zh: '记忆回声' };

const KID_STRATEGY_LABEL: Record<LearningRunStrategyId, { en: string; zh: string }> = {
    'reflection-kit': { en: 'Clue Lantern', zh: '线索提灯' },
    'recall-compass': { en: 'Solo Compass', zh: '独立罗盘' },
    'spacing-map': { en: 'Memory Map', zh: '记忆地图' }
};

const NODE_ICON: Record<LearningRunEncounterType, typeof Sparkles> = {
    practice: Lightbulb,
    review: CalendarClock,
    repair: Wrench,
    challenge: Target,
    transfer: BookOpen,
    checkpoint: Flag
};

function kidLabelFor(node: LearningRunNode, isZh: boolean): string {
    const base = node.encounterType === 'review' && node.step.assessmentRole === 'delayed-probe'
        ? DELAYED_PROBE_KID_LABEL
        : KID_LABEL[node.encounterType];
    return isZh ? base.zh : base.en;
}

/**
 * Winding storybook trail: three stepping stones joined by a dashed path.
 * Purely visual summary (aria-hidden) of the stage sections rendered below it;
 * CSS-offset stones and a non-scaling-stroke SVG keep it inside 375px.
 */
function WindingTrail({ currentStage, stageCount, isZh }: { currentStage: number; stageCount: number; isZh: boolean }) {
    const reduceMotion = useReducedMotion();
    return (
        <div className="relative mx-auto mt-2 w-full max-w-xl px-2" aria-hidden="true" data-testid="winding-trail" data-reduced-motion={reduceMotion ? 'true' : 'false'}>
            <svg
                className="absolute inset-x-2 top-3 h-10 w-[calc(100%-1rem)]"
                viewBox="0 0 100 40"
                preserveAspectRatio="none"
                focusable="false"
            >
                <path
                    d="M 8 20 C 25 0, 40 0, 50 20 S 75 40, 92 20"
                    fill="none"
                    stroke="currentColor"
                    strokeDasharray="3 3"
                    strokeWidth={2}
                    vectorEffect="non-scaling-stroke"
                    className="text-primary/50"
                />
            </svg>
            <ol className="relative flex items-start justify-between">
                {Array.from({ length: stageCount }, (_, index) => {
                    const isPast = index < currentStage;
                    const isCurrent = index === currentStage;
                    const Icon = isPast ? Check : isCurrent ? Footprints : LockKeyhole;
                    return (
                        <li
                            key={index}
                            className={cn(
                                'flex w-24 flex-col items-center gap-1 text-center',
                                index % 2 === 1 && 'mt-4 sm:mt-6'
                            )}
                            data-testid={`trail-stone-${index}`}
                            data-state={isPast ? 'completed' : isCurrent ? 'current' : 'upcoming'}
                        >
                            <motion.span
                                initial={false}
                                animate={isCurrent && !reduceMotion ? { scale: [1, 1.08, 1] } : { scale: 1 }}
                                transition={isCurrent && !reduceMotion ? { duration: 1.6, repeat: Infinity, ease: 'easeInOut' } : undefined}
                                className={cn(
                                    'grid h-12 w-12 place-items-center rounded-full border-2 bg-card shadow',
                                    isPast && 'border-emerald-500/60 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300',
                                    isCurrent && 'border-primary ring-4 ring-primary/25 text-primary',
                                    !isPast && !isCurrent && 'border-border text-muted-foreground'
                                )}
                            >
                                {isCurrent ? <Flame className="h-5 w-5" /> : <Icon className="h-5 w-5" />}
                            </motion.span>
                            <span className={cn('text-[11px] font-black leading-tight', isCurrent ? 'text-primary' : 'text-muted-foreground')}>
                                {isZh ? `第 ${index + 1} 段` : `Stage ${index + 1}`}
                            </span>
                            {isCurrent && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-primary">
                                    <MapIcon className="h-3 w-3" />
                                    {isZh ? '你在这里' : 'You are here'}
                                </span>
                            )}
                        </li>
                    );
                })}
            </ol>
        </div>
    );
}

const STRATEGY_ZH = {
    'reflection-kit': {
        title: '复盘工具包',
        description: '在后续保留一条有支架的修复或巩固路线。',
        evidenceTradeoff: '恢复更安全，但仍是支架证据，绝不会算作独立提取。'
    },
    'recall-compass': {
        title: '提取指南针',
        description: '在后续开启一条更少帮助、同语境的提取路线。',
        evidenceTradeoff: '可能形成独立提取证据，但一次成功不等于掌握。'
    },
    'spacing-map': {
        title: '间隔地图',
        description: '把一条已经到期的复习路线保留到最后检查点。',
        evidenceTradeoff: '到期复习不会自动变成延迟保持证据。'
    }
} as const;

export function LearningRunMap() {
    const {
        activeLearningRun,
        selectLearningRunNode,
        chooseLearningRunStrategy,
        startGame,
        finishLearningRun,
        abandonLearningRun
    } = useGameStore();
    const { language, ttsEnabled } = useSettingsStore();
    const isZh = language === 'zh';
    const [loadingNodeId, setLoadingNodeId] = useState<string | null>(null);
    const [launchError, setLaunchError] = useState<string | null>(null);
    const [confirmingLeave, setConfirmingLeave] = useState(false);

    const selectableNodes = useMemo(
        () => activeLearningRun ? selectableLearningRunNodes(activeLearningRun) : [],
        [activeLearningRun]
    );
    // Restored Storybook (P07): only the finished-expedition summary shows the chapter, and only when the
    // active pack has one. Pages come from `summary.correct`, the honest correct-answer total of the run.
    const storyProgress = useMemo<StoryChapterProgress | null>(() => {
        if (!activeLearningRun || activeLearningRun.phase !== 'complete' || !activeLearningRun.summary) return null;
        const chapter = getStoryChapterForPack(getActiveUnitPack()?.packId);
        if (!chapter) return null;
        return deriveStoryChapterProgress(chapter, { restoredCount: activeLearningRun.summary.correct });
    }, [activeLearningRun]);

    if (!activeLearningRun) return null;

    const progress = learningRunProgress(activeLearningRun);
    const selectedNode = activeLearningRun.selectedNodeId
        ? activeLearningRun.stages
            .flatMap((stage) => stage.nodes)
            .find((node) => node.id === activeLearningRun.selectedNodeId)
        : undefined;

    const launchNode = async (node: LearningRunNode, selectFirst: boolean) => {
        setLoadingNodeId(node.id);
        setLaunchError(null);
        try {
            if (selectFirst && !selectLearningRunNode(node.id)) return;
            const currentRun = useGameStore.getState().activeLearningRun;
            if (!currentRun) throw new Error('The expedition is no longer active.');
            const launch = await loadLearningRunNodeLaunch(currentRun, node.id);
            // Revenge-queue items carry no node metadata; merging them here would
            // put questions in the encounter that the node summary never reports.
            startGame(launch.monsters, launch.context, launch.source, null, { includeRevengeQueue: false });
        } catch (error) {
            console.error(error);
            setLaunchError(isZh
                ? '这个节点暂时无法载入。路线已保留，你可以重试。'
                : 'This encounter could not load. Your route is saved, so you can retry.');
        } finally {
            setLoadingNodeId(null);
        }
    };

    if (activeLearningRun.phase === 'strategy') {
        return (
            <RunShell
                eyebrow={isZh ? '第一段完成' : 'First encounter complete'}
                title={isZh ? '选择一种学习策略' : 'Choose how you want to learn next'}
                description={isZh
                    ? '策略会改变后续路线，但不会偷偷抬高证据等级。'
                    : 'Your strategy changes later route options without silently upgrading evidence.'}
                progress={`${progress.completed}/${progress.total}`}
            >
                <div className="grid gap-4 md:grid-cols-2">
                    {activeLearningRun.strategyOfferIds.map((strategyId) => {
                        const strategy = LEARNING_RUN_STRATEGIES[strategyId];
                        const copy = isZh ? STRATEGY_ZH[strategyId] : strategy;
                        return (
                            <button
                                key={strategy.id}
                                type="button"
                                onClick={() => chooseLearningRunStrategy(strategy.id)}
                                className="min-h-44 rounded-2xl border border-primary/25 bg-background/70 p-5 text-left transition hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                            >
                                <span className="mb-4 grid h-11 w-11 place-items-center rounded-xl bg-primary/15 text-primary">
                                    <Brain className="h-5 w-5" />
                                </span>
                                <span
                                    className="mb-1 inline-flex w-fit items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] font-black uppercase tracking-wide text-primary"
                                    data-testid={`strategy-kid-${strategy.id}`}
                                >
                                    {isZh ? KID_STRATEGY_LABEL[strategy.id].zh : KID_STRATEGY_LABEL[strategy.id].en}
                                </span>
                                <span className="block text-lg font-black text-foreground">{copy.title}</span>
                                <span className="mt-2 block text-sm leading-relaxed text-muted-foreground">{copy.description}</span>
                                <span className="mt-3 block text-xs font-semibold leading-relaxed text-primary">
                                    {copy.evidenceTradeoff}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </RunShell>
        );
    }

    if (activeLearningRun.phase === 'complete' && activeLearningRun.summary) {
        const summary = activeLearningRun.summary;
        return (
            <RunShell
                eyebrow={isZh ? '本次远征完成' : 'Expedition complete'}
                title={isZh ? '你收集了哪些学习证据？' : 'What learning evidence did you collect?'}
                description={isZh
                    ? '完成远征只是游戏进度。掌握仍需要跨时间、符合条件的独立提取、延迟保持与迁移证据。'
                    : summary.boundary}
                progress={`${progress.completed}/${progress.total}`}
            >
                <div className="mb-5" data-testid="run-complete-companion">
                    <TomeCompanion
                        mood="proud"
                        message={completionPraise(summary, isZh)}
                        t={companionTranslations(isZh)}
                        language={isZh ? 'zh' : 'en'}
                        compact
                        hideLabel
                    />
                </div>
                {storyProgress && (
                    <div className="mb-5" data-testid="run-complete-story-chapter">
                        <StoryChapterCard
                            progress={storyProgress}
                            language={isZh ? 'zh' : 'en'}
                            t={storyChapterTranslations(isZh ? 'zh' : 'en')}
                            ttsEnabled={ttsEnabled}
                        />
                    </div>
                )}
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    <EvidenceMetric label={isZh ? '支架练习' : 'Supported'} value={summary.supportedAttempts} />
                    <EvidenceMetric label={isZh ? '独立提取' : 'Independent'} value={summary.independentAttempts} />
                    <EvidenceMetric label={isZh ? '延迟保持' : 'Delayed'} value={summary.delayedAttempts} />
                    <EvidenceMetric label={isZh ? '迁移应用' : 'Transfer'} value={summary.transferAttempts} />
                </div>
                <div className="mt-5 rounded-2xl border border-border/70 bg-secondary/35 p-4">
                    <p className="text-xs font-black uppercase tracking-wider text-muted-foreground">
                        {isZh ? '下一步建议' : 'Recommended next evidence'}
                    </p>
                    <p className="mt-2 text-lg font-black text-foreground">
                        {nextStepLabel(summary.nextStep, isZh)}
                    </p>
                </div>
                <button
                    type="button"
                    onClick={finishLearningRun}
                    className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-black text-primary-foreground hover:bg-primary/90"
                >
                    <Flag className="h-5 w-5" />
                    {isZh ? '保存证据并结束' : 'Save evidence and finish'}
                </button>
            </RunShell>
        );
    }

    if (activeLearningRun.phase === 'encounter' && selectedNode) {
        const selectedCopy = learningRunNodeDisplayCopy(selectedNode, isZh);
        return (
            <RunShell
                eyebrow={isZh ? '遭遇已选择' : 'Encounter selected'}
                title={selectedCopy.title}
                description={selectedCopy.evidenceBoundary}
                progress={`${progress.completed}/${progress.total}`}
            >
                {launchError && <RunError message={launchError} />}
                <button
                    type="button"
                    onClick={() => launchNode(selectedNode, false)}
                    disabled={Boolean(loadingNodeId)}
                    className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 font-black text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
                >
                    {loadingNodeId ? <Spinner /> : <RotateCcw className="h-5 w-5" />}
                    {isZh ? '继续已选择的遭遇' : 'Resume selected encounter'}
                </button>
            </RunShell>
        );
    }

    const currentStage = activeLearningRun.stages[activeLearningRun.currentStage];
    return (
        <RunShell
            eyebrow={isZh ? '证据远征' : 'Evidence Expedition'}
            title={stageDisplayTitle(currentStage.index, currentStage.title, isZh)}
            description={isZh
                ? '先看清证据边界，再选择路线。错误会开启修复，而不是扣除生命。'
                : 'Read the evidence boundary, then choose. Errors open repair routes instead of costing health.'}
            progress={`${progress.completed}/${progress.total}`}
            minutes={progress.estimatedMinutes}
        >
            {launchError && <RunError message={launchError} />}

            <div className="mb-4" data-testid="run-map-companion">
                <TomeCompanion
                    mood="curious"
                    message={isZh
                        ? '选一条路线吧——每条路都算练习，答错只会打开修复路线。'
                        : 'Pick a path. Every path counts as practice, and a slip only opens a repair route.'}
                    t={companionTranslations(isZh)}
                    language={isZh ? 'zh' : 'en'}
                    compact
                    hideLabel
                />
            </div>

            <WindingTrail
                currentStage={activeLearningRun.currentStage}
                stageCount={activeLearningRun.stages.length}
                isZh={isZh}
            />

            <div className="space-y-4">
                {activeLearningRun.stages.map((stage) => {
                    const isCurrent = stage.index === activeLearningRun.currentStage;
                    const isPast = stage.index < activeLearningRun.currentStage;
                    return (
                        <section
                            key={stage.index}
                            aria-label={`${isZh ? '阶段' : 'Stage'} ${stage.index + 1}: ${stageDisplayTitle(stage.index, stage.title, isZh)}`}
                            className={cn(
                                'rounded-2xl border p-4',
                                isCurrent ? 'border-primary/35 bg-primary/5' : 'border-border/60 bg-background/35'
                            )}
                        >
                            <div className="mb-3 flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2">
                                    <span className={cn(
                                        'grid h-8 w-8 place-items-center rounded-full text-xs font-black',
                                        isPast ? 'bg-emerald-500/15 text-emerald-500' : isCurrent ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground'
                                    )}>
                                        {isPast ? <Check className="h-4 w-4" /> : stage.index + 1}
                                    </span>
                                    <h3 className="text-sm font-black text-foreground">
                                        {stageDisplayTitle(stage.index, stage.title, isZh)}
                                    </h3>
                                </div>
                                {!isCurrent && !isPast && (
                                    <span className="inline-flex items-center gap-1 text-xs font-bold text-muted-foreground">
                                        <LockKeyhole className="h-3.5 w-3.5" />
                                        {isZh ? '下一阶段' : 'Upcoming'}
                                    </span>
                                )}
                            </div>

                            <div className="grid gap-3 md:grid-cols-2">
                                {stage.nodes.map((node) => (
                                    <RunNodeCard
                                        key={node.id}
                                        node={node}
                                        isSelectable={isCurrent && selectableNodes.some((candidate) => candidate.id === node.id)}
                                        isLoading={loadingNodeId === node.id}
                                        isZh={isZh}
                                        onLaunch={() => launchNode(node, true)}
                                    />
                                ))}
                            </div>
                        </section>
                    );
                })}
            </div>

            <div className="mt-5">
                {confirmingLeave ? (
                    <div
                        role="group"
                        aria-label={isZh ? '确认退出远征' : 'Confirm leaving expedition'}
                        className="rounded-2xl border border-border/70 bg-secondary/30 p-4"
                    >
                        <p className="text-sm leading-relaxed text-muted-foreground">
                            {isZh
                                ? '退出会清除当前路线快照；已经记录的学习证据仍会保留在本机。'
                                : 'Leaving clears the current route snapshot. Learning evidence already recorded stays on this device.'}
                        </p>
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                            <button
                                type="button"
                                onClick={() => setConfirmingLeave(false)}
                                className="min-h-11 rounded-xl border border-border bg-background px-4 text-sm font-bold text-foreground hover:bg-secondary"
                            >
                                {isZh ? '继续远征' : 'Keep expedition'}
                            </button>
                            <button
                                type="button"
                                onClick={() => abandonLearningRun()}
                                className="min-h-11 rounded-xl border border-destructive/35 bg-destructive/10 px-4 text-sm font-bold text-destructive hover:bg-destructive/15"
                            >
                                {isZh ? '退出并清除路线' : 'Leave and clear route'}
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="flex justify-center">
                        <button
                            type="button"
                            onClick={() => setConfirmingLeave(true)}
                            className="min-h-11 rounded-xl px-4 text-sm font-bold text-muted-foreground hover:bg-secondary hover:text-foreground"
                        >
                            {isZh ? '退出本次远征' : 'Leave this expedition'}
                        </button>
                    </div>
                )}
            </div>
        </RunShell>
    );
}

function RunShell({
    eyebrow,
    title,
    description,
    progress,
    minutes,
    children
}: {
    eyebrow: string;
    title: string;
    description: string;
    progress: string;
    minutes?: number;
    children: React.ReactNode;
}) {
    return (
        <div className="mx-auto w-full max-w-4xl p-4 md:p-6">
            <div className="rounded-3xl border border-primary/20 bg-card/90 p-5 shadow-2xl backdrop-blur md:p-8">
                <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                        <p className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.18em] text-primary">
                            <Compass className="h-4 w-4" />
                            {eyebrow}
                        </p>
                        <h2 className="mt-2 text-3xl font-black tracking-tight text-foreground">{title}</h2>
                        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">{description}</p>
                    </div>
                    <div className="flex shrink-0 gap-2">
                        <span className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-primary/10 px-3 text-sm font-black text-primary">
                            <Route className="h-4 w-4" />
                            {progress}
                        </span>
                        {minutes !== undefined && (
                            <span className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-secondary px-3 text-sm font-bold text-muted-foreground">
                                <Clock3 className="h-4 w-4" />
                                {minutes} min
                            </span>
                        )}
                    </div>
                </div>
                {children}
            </div>
        </div>
    );
}

function RunNodeCard({
    node,
    isSelectable,
    isLoading,
    isZh,
    onLaunch
}: {
    node: LearningRunNode;
    isSelectable: boolean;
    isLoading: boolean;
    isZh: boolean;
    onLaunch: () => void;
}) {
    const unavailable = !isSelectable;
    const copy = learningRunNodeDisplayCopy(node, isZh);
    const NodeIcon = NODE_ICON[node.encounterType];
    return (
        <article className={cn(
            'rounded-2xl border p-4 transition',
            TYPE_STYLE[node.encounterType],
            node.state === 'skipped' && 'opacity-45',
            node.state === 'completed' && 'ring-1 ring-emerald-500/40'
        )}>
            <div className="flex items-start justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-current/20 bg-background/60" aria-hidden="true">
                        <NodeIcon className="h-3.5 w-3.5" />
                    </span>
                    <span className="rounded-full border border-current/20 bg-background/60 px-2.5 py-1 text-[11px] font-black uppercase tracking-wide">
                        {TYPE_LABEL[node.encounterType][isZh ? 'zh' : 'en']}
                    </span>
                    <span
                        className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-[11px] font-black uppercase tracking-wide text-primary"
                        data-testid={`node-kid-label-${node.id}`}
                    >
                        {kidLabelFor(node, isZh)}
                    </span>
                </div>
                {node.state === 'completed' && <ShieldCheck className="h-5 w-5 text-emerald-500" aria-label="Completed" />}
                {node.state === 'future' && <LockKeyhole className="h-4 w-4 text-muted-foreground" aria-label="Locked" />}
            </div>
            <h4 className="mt-3 text-lg font-black text-foreground">{copy.title}</h4>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{copy.purpose}</p>
            {(isSelectable || node.state === 'selected') && (
                <>
                    <div className="mt-4 rounded-xl border border-current/15 bg-background/55 p-3">
                        <p className="flex items-center gap-1.5 text-xs font-black text-foreground">
                            <Sparkles className="h-3.5 w-3.5" />
                            {isZh ? '证据边界' : 'Evidence boundary'}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{copy.evidenceBoundary}</p>
                    </div>
                    <p className="mt-3 text-xs font-semibold leading-relaxed">{copy.consequence}</p>
                </>
            )}
            {isSelectable && (
                <button
                    type="button"
                    onClick={onLaunch}
                    disabled={isLoading}
                    aria-label={`${isZh ? '选择路线' : 'Choose route'}: ${copy.title}`}
                    className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-foreground px-4 py-2 text-sm font-black text-background hover:opacity-90 disabled:opacity-60"
                >
                    {isLoading ? <Spinner /> : <ArrowRight className="h-4 w-4" />}
                    {isZh ? '选择这条路线' : 'Choose this route'}
                </button>
            )}
            {unavailable && node.state === 'skipped' && (
                <p className="mt-3 text-xs font-bold text-muted-foreground">{isZh ? '本阶段选择了另一条路线' : 'Other route chosen this stage'}</p>
            )}
        </article>
    );
}

function EvidenceMetric({ label, value }: { label: string; value: number }) {
    return (
        <div className="rounded-2xl border border-border/70 bg-background/60 p-4 text-center">
            <p className="text-2xl font-black text-foreground">{value}</p>
            <p className="mt-1 text-xs font-bold text-muted-foreground">{label}</p>
        </div>
    );
}

function RunError({ message }: { message: string }) {
    return (
        <p role="alert" className="mb-4 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm font-semibold text-destructive">
            {message}
        </p>
    );
}

function Spinner() {
    return <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />;
}

function companionTranslations(isZh: boolean): (typeof translations)['en'] {
    return (isZh ? translations.zh : translations.en) as unknown as (typeof translations)['en'];
}

/** Specific, effort-focused praise for the expedition summary; never an ability claim. */
export function completionPraise(summary: NonNullable<LearningRunState['summary']>, isZh: boolean): string {
    const clues = summary.independentAttempts + summary.delayedAttempts + summary.transferAttempts;
    const bugs = summary.repairAttempts;
    if (isZh) {
        return bugs > 0
            ? `书页修复完成！你找出了 ${clues} 个线索，还修好了 ${bugs} 处漏洞。`
            : `书页修复完成！你找出了 ${clues} 个线索。`;
    }
    if (bugs > 0) {
        return `Page restored! You checked ${clues} clue${clues === 1 ? '' : 's'} and fixed ${bugs} bug${bugs === 1 ? '' : 's'}.`;
    }
    return `Page restored! You checked ${clues} clue${clues === 1 ? '' : 's'}.`;
}

function nextStepLabel(nextStep: 'repair' | 'review' | 'independent-practice' | 'return-later', isZh: boolean) {
    const labels = {
        repair: isZh ? '先做支架修复，再逐步淡出帮助' : 'Repair with support, then fade help',
        review: isZh ? '间隔一段时间后再做提取练习' : 'Return for spaced retrieval',
        'independent-practice': isZh ? '尝试一次更少帮助的独立提取' : 'Try a lower-support independent recall',
        'return-later': isZh ? '今天到此为止，稍后再验证保持' : 'Stop for today and test retention later'
    };
    return labels[nextStep];
}

function stageDisplayTitle(index: number, fallback: string, isZh: boolean) {
    return isZh ? STAGE_TITLE_ZH[index] || fallback : fallback;
}

export function learningRunNodeDisplayCopy(node: LearningRunNode, isZh: boolean) {
    if (!isZh) {
        return {
            title: node.title,
            purpose: node.purpose,
            evidenceBoundary: node.evidenceBoundary,
            consequence: node.consequence
        };
    }
    const objective = objectiveTitle(node.step.objectiveId, 'zh');
    const copies: Record<LearningRunEncounterType, {
        title: string;
        purpose: string;
        evidenceBoundary: string;
        consequence: string;
    }> = {
        practice: {
            title: `练习：${objective}`,
            purpose: '在可见、可控的帮助下建立或巩固这个目标。',
            evidenceBoundary: '这是练习证据；提示和高支架会继续明确标记为支架练习。',
            consequence: '稳定的无提示表现可以让后续出现更少帮助的路线。'
        },
        review: {
            title: `复习：${objective}`,
            purpose: '复习本地间隔系统已安排到期的内容。',
            evidenceBoundary: node.step.assessmentRole === 'delayed-probe'
                ? '这是经过审核、无提示且到期的探测，可能计为延迟保持证据。'
                : '这是到期复习，不会自动被当作延迟保持检查。',
            consequence: '选择复习可避免到期内容被新练习挤掉。'
        },
        repair: {
            title: `修复：${objective}`,
            purpose: '用更强支架查清错误或不确定之处。',
            evidenceBoundary: '这里记录支架修复，绝不计为独立掌握。',
            consequence: '先保留支持，只有之后出现稳定成功才逐步淡出。'
        },
        challenge: {
            title: `独立提取：${objective}`,
            purpose: '在反馈前，用更少帮助尝试回忆同一目标。',
            evidenceBoundary: '这可能形成独立提取证据；一次遭遇不等于掌握。',
            consequence: '成功可通向后续检查点；失误会开启支架修复。'
        },
        transfer: {
            title: `迁移：${objective}`,
            purpose: '在经过审核的新语境中应用这个目标。',
            evidenceBoundary: '只有内容审核与准备度门禁已通过时，才可能计为近迁移。',
            consequence: '失误会回到支架练习，不会变成能力定论。'
        },
        checkpoint: {
            title: `检查点：${objective}`,
            purpose: '用较少帮助完成本次远征的最后一次观察。',
            evidenceBoundary: '这是本轮观察，不是掌握考试。',
            consequence: '摘要会建议下一类有用证据，而不是给出能力判决。'
        }
    };
    return copies[node.encounterType];
}
