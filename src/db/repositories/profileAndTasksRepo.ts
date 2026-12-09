import { db } from '../schema';
import type {
    EngagementMetricRow,
    EngagementSnapshot,
    GlobalPlayerProfile,
    LearningEvent,
    LearningTask,
    LearningTaskEvidence,
    LearningTaskMetric,
    LearningTaskStatus,
    StudyActionExecution,
    StudyActionExecutionGoalSnapshot,
    StudyActionExecutionSummary,
    StudyActionPriority,
    StudyActionStatus
} from '../schema';
import {
    clamp,
    createMetricRow,
    dateKeyFromTimestamp,
    DAY_MS,
    filterEventsInRange,
    getWindowRange,
    toDayKey,
    WEEK_MS,
    type WindowRange
} from './sharedRepoHelpers';

/**
 * Player profile (XP/level/streak/mastery deltas), weekly learning tasks,
 * study-action executions and the engagement snapshot.
 *
 * Dependency direction: `../schema` + `./sharedRepoHelpers` only. This module is
 * depended on by `masteryAndEventsRepo` (`logLearningEvent` triggers a weekly
 * task sync) and must never import from another repository.
 */

const TASK_EVIDENCE_LIMIT = 5;

interface LearningTaskBlueprint {
    taskId: string;
    metric: LearningTaskMetric;
    title: string;
    description: string;
    goal: number;
    rewardXp: number;
    rewardGold: number;
}

const WEEKLY_TASK_BLUEPRINTS: LearningTaskBlueprint[] = [
    {
        taskId: 'daily_champion_weekly',
        metric: 'daily_sessions',
        title: 'Daily Champion',
        description: 'Complete 3 daily challenges this week.',
        goal: 3,
        rewardXp: 45,
        rewardGold: 30
    },
    {
        taskId: 'srs_guardian_weekly',
        metric: 'srs_answers',
        title: 'SRS Guardian',
        description: 'Finish 12 SRS review answers this week.',
        goal: 12,
        rewardXp: 60,
        rewardGold: 35
    },
    {
        taskId: 'battle_precision_weekly',
        metric: 'battle_correct',
        title: 'Battle Precision',
        description: 'Get 15 correct battle answers this week.',
        goal: 15,
        rewardXp: 80,
        rewardGold: 45
    }
];

function computeDailyParticipationMetric(events: LearningEvent[], now: number, windowDays: number): EngagementMetricRow {
    const current = filterEventsInRange(events, getWindowRange(now, windowDays, 0));
    const previous = filterEventsInRange(events, getWindowRange(now, windowDays, 1));

    const currentActive = new Set(current.map((event) => toDayKey(event.timestamp)));
    const currentDaily = new Set(
        current
            .filter((event) => event.source === 'daily' && event.eventType === 'session_complete')
            .map((event) => toDayKey(event.timestamp))
    );
    const previousActive = new Set(previous.map((event) => toDayKey(event.timestamp)));
    const previousDaily = new Set(
        previous
            .filter((event) => event.source === 'daily' && event.eventType === 'session_complete')
            .map((event) => toDayKey(event.timestamp))
    );

    return createMetricRow({
        numerator: currentDaily.size,
        denominator: currentActive.size,
        previousNumerator: previousDaily.size,
        previousDenominator: previousActive.size,
        target: 0.15,
        targetType: 'relative_lift'
    });
}

function computeWeeklyTaskCompletionMetric(events: LearningEvent[], now: number): EngagementMetricRow {
    const currentTasks = buildWeeklyLearningTasksFromEvents(events, now);
    const previousTasks = buildWeeklyLearningTasksFromEvents(events, now - WEEK_MS);

    const currentCompleted = currentTasks.filter((task) => task.status === 'completed').length;
    const previousCompleted = previousTasks.filter((task) => task.status === 'completed').length;

    return createMetricRow({
        numerator: currentCompleted,
        denominator: currentTasks.length,
        previousNumerator: previousCompleted,
        previousDenominator: previousTasks.length,
        target: 0.6,
        targetType: 'absolute_rate',
        minDenominator: 1
    });
}

function computeRetentionRate(events: LearningEvent[], range: WindowRange): { retained: number; eligible: number; } {
    const inRange = filterEventsInRange(events, range);
    const activeDays = Array.from(new Set(inRange.map((event) => toDayKey(event.timestamp)))).sort();
    const activeSet = new Set(activeDays);
    let eligible = 0;
    let retained = 0;

    activeDays.forEach((dayKey) => {
        const dayStart = new Date(`${dayKey}T00:00:00.000Z`).getTime();
        const nextDayKey = toDayKey(dayStart + DAY_MS);
        const nextDayStart = dayStart + DAY_MS;
        if (nextDayStart > range.end) return;
        eligible += 1;
        if (activeSet.has(nextDayKey)) retained += 1;
    });

    return { retained, eligible };
}

function computeNextDayRetentionMetric(events: LearningEvent[], now: number, windowDays: number): EngagementMetricRow {
    const currentRange = getWindowRange(now, windowDays, 0);
    const previousRange = getWindowRange(now, windowDays, 1);
    const current = computeRetentionRate(events, currentRange);
    const previous = computeRetentionRate(events, previousRange);

    return createMetricRow({
        numerator: current.retained,
        denominator: current.eligible,
        previousNumerator: previous.retained,
        previousDenominator: previous.eligible,
        target: 0.05,
        targetType: 'absolute_lift'
    });
}

// ========== Player Profile Functions ==========

function getTodayKey(): string {
    return new Date().toISOString().split('T')[0];
}

function getDefaultProfile(): GlobalPlayerProfile {
    return {
        totalXp: 0,
        globalLevel: 1,
        totalGold: 0,
        dailyStreak: 0,
        lastActiveDate: '',
        dailyXpGoal: 50,
        dailyXpEarned: 0,
        wordsLearned: 0,
        lessonsCompleted: 0,
        totalStudyMinutes: 0,
        perfectLessons: 0,
        vocabMastery: 0,
        grammarMastery: 0,
        readingMastery: 0,
        ownedRelics: [],
        createdAt: Date.now(),
        updatedAt: Date.now()
    };
}

export async function getPlayerProfile(): Promise<GlobalPlayerProfile> {
    const existing = await db.playerProfile.toCollection().first();
    if (existing) return existing;

    // Create new profile
    const profile = getDefaultProfile();
    const id = await db.playerProfile.add(profile);
    return { ...profile, id };
}

interface MasteryDeltas {
    vocab?: number;
    grammar?: number;
    reading?: number;
}

export type PlayerProfileUpdates = Partial<GlobalPlayerProfile> & {
    masteryDeltas?: MasteryDeltas;
};

export async function updatePlayerProfile(updates: PlayerProfileUpdates): Promise<GlobalPlayerProfile> {
    const profile = await getPlayerProfile();
    const today = getTodayKey();
    const nextUpdates: PlayerProfileUpdates = { ...updates };

    // Handle daily streak logic
    if (nextUpdates.dailyXpEarned !== undefined) {
        const lastDate = profile.lastActiveDate;
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const yesterdayKey = yesterday.toISOString().split('T')[0];

        if (lastDate === today) {
            // Same day, just add XP
            nextUpdates.dailyXpEarned = profile.dailyXpEarned + (nextUpdates.dailyXpEarned || 0);
        } else if (lastDate === yesterdayKey) {
            // Consecutive day, increment streak
            nextUpdates.dailyStreak = profile.dailyStreak + 1;
            nextUpdates.lastActiveDate = today;
        } else if (lastDate !== today) {
            // Streak broken or first day
            nextUpdates.dailyStreak = 1;
            nextUpdates.lastActiveDate = today;
        }
    }

    // Calculate level from XP
    if (nextUpdates.totalXp !== undefined) {
        const newXp = profile.totalXp + nextUpdates.totalXp;
        nextUpdates.totalXp = newXp;
        nextUpdates.globalLevel = calculateLevel(newXp);
    }

    // Add gold (don't replace)
    if (nextUpdates.totalGold !== undefined) {
        nextUpdates.totalGold = profile.totalGold + nextUpdates.totalGold;
    }

    // Atomic additive updates for core counters
    if (nextUpdates.wordsLearned !== undefined) {
        nextUpdates.wordsLearned = profile.wordsLearned + nextUpdates.wordsLearned;
    }
    if (nextUpdates.lessonsCompleted !== undefined) {
        nextUpdates.lessonsCompleted = profile.lessonsCompleted + nextUpdates.lessonsCompleted;
    }
    if (nextUpdates.totalStudyMinutes !== undefined) {
        nextUpdates.totalStudyMinutes = profile.totalStudyMinutes + nextUpdates.totalStudyMinutes;
    }
    if (nextUpdates.perfectLessons !== undefined) {
        nextUpdates.perfectLessons = profile.perfectLessons + nextUpdates.perfectLessons;
    }

    if (nextUpdates.masteryDeltas) {
        const deltas = nextUpdates.masteryDeltas;
        nextUpdates.vocabMastery = clamp(profile.vocabMastery + (deltas.vocab || 0), 0, 100);
        nextUpdates.grammarMastery = clamp(profile.grammarMastery + (deltas.grammar || 0), 0, 100);
        nextUpdates.readingMastery = clamp(profile.readingMastery + (deltas.reading || 0), 0, 100);
    }

    const { masteryDeltas, ...persistableUpdates } = nextUpdates;
    void masteryDeltas;

    const merged = {
        ...profile,
        ...persistableUpdates,
        updatedAt: Date.now()
    };

    await db.playerProfile.update(profile.id!, merged);
    return merged;
}

export function getWeeklyWindow(now = Date.now()): { periodStart: number; periodEnd: number; } {
    const localDay = new Date(now);
    localDay.setHours(0, 0, 0, 0);
    const weekday = (localDay.getDay() + 6) % 7; // Monday=0 ... Sunday=6
    localDay.setDate(localDay.getDate() - weekday);
    const periodStart = localDay.getTime();
    return {
        periodStart,
        periodEnd: periodStart + WEEK_MS
    };
}

export function eventMatchesTaskMetric(metric: LearningTaskMetric, event: LearningEvent): boolean {
    if (metric === 'daily_sessions') {
        return event.eventType === 'session_complete' && event.source === 'daily';
    }
    if (metric === 'srs_answers') {
        return event.eventType === 'answer' && event.source === 'srs';
    }
    return event.eventType === 'answer' && event.source === 'battle' && event.result === 'correct';
}

function toTaskEvidence(event: LearningEvent): LearningTaskEvidence {
    return {
        timestamp: event.timestamp,
        source: event.source,
        eventType: event.eventType,
        questionHash: event.questionHash,
        skillTag: event.skillTag,
        learningObjectiveId: event.learningObjectiveId,
        attemptKind: event.attemptKind,
        supportLevel: event.supportLevel,
        causeTag: event.causeTag,
        result: event.result
    };
}

type ExistingTaskMap = Record<string, LearningTask | undefined>;

export function buildWeeklyLearningTasksFromEvents(
    events: LearningEvent[],
    now = Date.now(),
    existingTaskMap: ExistingTaskMap = {}
): LearningTask[] {
    const { periodStart, periodEnd } = getWeeklyWindow(now);
    const inWindow = events.filter((event) => event.timestamp >= periodStart && event.timestamp < periodEnd);

    return WEEKLY_TASK_BLUEPRINTS.map((task) => {
        const existing = existingTaskMap[task.taskId];
        const matched = inWindow.filter((event) => eventMatchesTaskMetric(task.metric, event));
        const progress = Math.min(task.goal, matched.length);
        const status: LearningTaskStatus = progress >= task.goal
            ? 'completed'
            : now >= periodEnd
                ? 'expired'
                : 'active';
        const completedAt = status === 'completed'
            ? (existing?.completedAt || now)
            : undefined;
        return {
            id: existing?.id,
            taskId: task.taskId,
            metric: task.metric,
            title: task.title,
            description: task.description,
            goal: task.goal,
            progress,
            status,
            periodStart,
            periodEnd,
            rewardXp: task.rewardXp,
            rewardGold: task.rewardGold,
            evidence: matched
                .slice(-TASK_EVIDENCE_LIMIT)
                .reverse()
                .map(toTaskEvidence),
            completedAt,
            rewardGrantedAt: existing?.rewardGrantedAt,
            updatedAt: now
        };
    });
}

function sortLearningTasks(tasks: LearningTask[]): LearningTask[] {
    const statusRank: Record<LearningTaskStatus, number> = {
        active: 0,
        completed: 1,
        expired: 2
    };
    return [...tasks].sort((a, b) => {
        if (statusRank[a.status] !== statusRank[b.status]) {
            return statusRank[a.status] - statusRank[b.status];
        }
        const aRatio = a.goal > 0 ? a.progress / a.goal : 0;
        const bRatio = b.goal > 0 ? b.progress / b.goal : 0;
        if (bRatio !== aRatio) return bRatio - aRatio;
        return a.taskId.localeCompare(b.taskId);
    });
}

export async function syncWeeklyLearningTasks(now = Date.now()): Promise<LearningTask[]> {
    const { periodStart, periodEnd } = getWeeklyWindow(now);

    const [events, existingCurrent, staleActive] = await Promise.all([
        db.learningEvents
            .where('timestamp')
            .between(periodStart, Math.min(now, periodEnd - 1), true, true)
            .toArray(),
        db.learningTasks
            .where('periodStart')
            .equals(periodStart)
            .toArray(),
        db.learningTasks
            .where('status')
            .equals('active')
            .and((row) => row.periodEnd <= now)
            .toArray()
    ]);

    if (staleActive.length > 0) {
        await Promise.all(staleActive.map((row) => db.learningTasks.update(row.id!, {
            status: row.progress >= row.goal ? 'completed' : 'expired',
            updatedAt: now
        })));
    }

    const existingMap = existingCurrent.reduce((acc, row) => {
        acc[row.taskId] = row;
        return acc;
    }, {} as ExistingTaskMap);

    const computed = buildWeeklyLearningTasksFromEvents(events, now, existingMap);
    await db.learningTasks.bulkPut(computed);

    const refreshed = await db.learningTasks
        .where('periodStart')
        .equals(periodStart)
        .toArray();

    const newlyCompleted = refreshed.filter((task) => task.status === 'completed' && !task.rewardGrantedAt);
    for (const task of newlyCompleted) {
        await updatePlayerProfile({
            totalXp: task.rewardXp,
            totalGold: task.rewardGold
        });
        await db.learningTasks.update(task.id!, {
            rewardGrantedAt: now,
            updatedAt: now
        });
    }

    const finalRows = await db.learningTasks
        .where('periodStart')
        .equals(periodStart)
        .toArray();
    return sortLearningTasks(finalRows);
}

export async function getWeeklyLearningTasks(now = Date.now()): Promise<LearningTask[]> {
    return syncWeeklyLearningTasks(now);
}

export function computeEngagementSnapshotFromEvents(
    events: LearningEvent[],
    now = Date.now(),
    windowDays = 14
): EngagementSnapshot {
    return {
        windowDays,
        generatedAt: now,
        dailyChallengeParticipation: computeDailyParticipationMetric(events, now, windowDays),
        weeklyTaskCompletion: computeWeeklyTaskCompletionMetric(events, now),
        nextDayRetention: computeNextDayRetentionMetric(events, now, windowDays)
    };
}

export async function getEngagementSnapshot(windowDays = 14, lookbackDays = 120, now = Date.now()): Promise<EngagementSnapshot> {
    const start = now - (lookbackDays * DAY_MS);
    const events = await db.learningEvents
        .where('timestamp')
        .aboveOrEqual(start)
        .toArray();
    return computeEngagementSnapshotFromEvents(events, now, windowDays);
}

export async function upsertStudyActionExecution(input: {
    actionId: string;
    status: StudyActionStatus;
    priority: StudyActionPriority;
    estimatedMinutes: number;
    now?: number;
}): Promise<StudyActionExecution> {
    const now = input.now ?? Date.now();
    const dateKey = dateKeyFromTimestamp(now);
    const existing = await db.studyActionExecutions
        .where('[actionId+dateKey]')
        .equals([input.actionId, dateKey])
        .first();

    const payload: StudyActionExecution = {
        id: existing?.id,
        actionId: input.actionId,
        dateKey,
        status: input.status,
        priority: input.priority,
        estimatedMinutes: input.estimatedMinutes,
        source: 'guardian_dashboard',
        completedAt: input.status === 'completed'
            ? (existing?.completedAt || now)
            : undefined,
        updatedAt: now
    };

    if (existing?.id) {
        await db.studyActionExecutions.update(existing.id, payload);
        return payload;
    }

    const id = await db.studyActionExecutions.add(payload);
    return { ...payload, id };
}

export async function getStudyActionExecutions(dateKey = dateKeyFromTimestamp(Date.now())): Promise<StudyActionExecution[]> {
    const rows = await db.studyActionExecutions
        .where('dateKey')
        .equals(dateKey)
        .toArray();
    return rows.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function computeStudyActionExecutionSummaryFromRows(
    rows: StudyActionExecution[],
    windowDays = 14,
    now = Date.now()
): StudyActionExecutionSummary {
    const start = now - (windowDays * DAY_MS);
    const inWindow = rows.filter((row) => row.updatedAt >= start && row.updatedAt <= now);
    const latestByActionDay = new Map<string, StudyActionExecution>();
    inWindow.forEach((row) => {
        const key = `${row.actionId}::${row.dateKey}`;
        const existing = latestByActionDay.get(key);
        if (!existing || row.updatedAt > existing.updatedAt) {
            latestByActionDay.set(key, row);
        }
    });

    const latestRows = Array.from(latestByActionDay.values());
    const completed = latestRows.filter((row) => row.status === 'completed').length;
    const skipped = latestRows.filter((row) => row.status === 'skipped').length;
    const pending = latestRows.filter((row) => row.status === 'pending').length;
    const totalTracked = latestRows.length;
    const executionRate = totalTracked > 0 ? completed / totalTracked : 0;

    return {
        windowDays,
        completed,
        skipped,
        pending,
        totalTracked,
        executionRate
    };
}

export function computeStudyActionExecutionGoalFromRows(
    rows: StudyActionExecution[],
    windowDays = 14,
    now = Date.now(),
    targetRate = 0.4
): StudyActionExecutionGoalSnapshot {
    const current = computeStudyActionExecutionSummaryFromRows(rows, windowDays, now);
    const previous = computeStudyActionExecutionSummaryFromRows(rows, windowDays, now - (windowDays * DAY_MS));

    return {
        windowDays,
        generatedAt: now,
        executionRate: createMetricRow({
            numerator: current.completed,
            denominator: current.totalTracked,
            previousNumerator: previous.completed,
            previousDenominator: previous.totalTracked,
            target: targetRate,
            targetType: 'absolute_rate'
        })
    };
}

export async function getStudyActionExecutionSummary(windowDays = 14, now = Date.now()): Promise<StudyActionExecutionSummary> {
    const start = now - (windowDays * DAY_MS);
    const rows = await db.studyActionExecutions
        .where('updatedAt')
        .aboveOrEqual(start)
        .toArray();
    return computeStudyActionExecutionSummaryFromRows(rows, windowDays, now);
}

export async function getStudyActionExecutionGoalSnapshot(
    windowDays = 14,
    lookbackDays = 84,
    now = Date.now(),
    targetRate = 0.4
): Promise<StudyActionExecutionGoalSnapshot> {
    const start = now - (lookbackDays * DAY_MS);
    const rows = await db.studyActionExecutions
        .where('updatedAt')
        .aboveOrEqual(start)
        .toArray();
    return computeStudyActionExecutionGoalFromRows(rows, windowDays, now, targetRate);
}

// XP to Level calculation (similar to Duolingo)
function calculateLevel(xp: number): number {
    // Level 1: 0 XP, Level 2: 100 XP, Level 3: 250 XP, etc.
    // Formula: XP needed = 50 * level^1.5
    let level = 1;
    let totalNeeded = 0;
    while (totalNeeded <= xp) {
        level++;
        totalNeeded += Math.floor(50 * Math.pow(level, 1.5));
    }
    return level - 1;
}

export function xpForNextLevel(currentLevel: number): number {
    return Math.floor(50 * Math.pow(currentLevel + 1, 1.5));
}

export function xpProgressInLevel(totalXp: number, currentLevel: number): { current: number; needed: number } {
    let accumulated = 0;
    for (let l = 1; l <= currentLevel; l++) {
        accumulated += Math.floor(50 * Math.pow(l, 1.5));
    }
    const currentLevelXp = totalXp - accumulated + Math.floor(50 * Math.pow(currentLevel, 1.5));
    const neededForNext = xpForNextLevel(currentLevel);
    return { current: Math.max(0, currentLevelXp), needed: neededForNext };
}
