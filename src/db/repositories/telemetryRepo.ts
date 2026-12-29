import { db } from '../schema';
import type {
    AIRequestMetric,
    AIRequestMonitorSnapshot,
    GuardianAcceptanceSnapshot,
    GuardianDashboardEvent,
    GuardianDashboardEventType,
    SessionRecoveryEvent,
    SessionRecoveryEventType,
    SessionRecoverySnapshot
} from '../schema';
import {
    createMetricRow,
    dateKeyFromTimestamp,
    DAY_MS,
    filterEventsInRange,
    getWindowRange
} from './sharedRepoHelpers';

/**
 * Local-only monitoring telemetry: guardian dashboard events, AI request
 * metrics and session-recovery events, plus their pure snapshot builders.
 *
 * Dependency direction: `../schema` + `./sharedRepoHelpers` only.
 */

export function computeGuardianAcceptanceSnapshotFromEvents(
    events: GuardianDashboardEvent[],
    now = Date.now(),
    windowDays = 7,
    targetLift = 0.2
): GuardianAcceptanceSnapshot {
    const current = filterEventsInRange(events, getWindowRange(now, windowDays, 0));
    const previous = filterEventsInRange(events, getWindowRange(now, windowDays, 1));
    const currentActiveDays = new Set(current.map((event) => event.dateKey)).size;
    const previousActiveDays = new Set(previous.map((event) => event.dateKey)).size;

    return {
        windowDays,
        generatedAt: now,
        weeklyActiveRate: createMetricRow({
            numerator: currentActiveDays,
            denominator: windowDays,
            previousNumerator: previousActiveDays,
            previousDenominator: windowDays,
            target: targetLift,
            targetType: 'relative_lift',
            minDenominator: 1
        })
    };
}

export async function getGuardianAcceptanceSnapshot(
    windowDays = 7,
    lookbackDays = 60,
    now = Date.now(),
    targetLift = 0.2
): Promise<GuardianAcceptanceSnapshot> {
    const start = now - (lookbackDays * DAY_MS);
    const rows = await db.guardianDashboardEvents
        .where('timestamp')
        .aboveOrEqual(start)
        .toArray();
    return computeGuardianAcceptanceSnapshotFromEvents(rows, now, windowDays, targetLift);
}

export async function logGuardianDashboardEvent(
    eventType: GuardianDashboardEventType,
    timestamp = Date.now()
): Promise<void> {
    await db.guardianDashboardEvents.add({
        eventType,
        dateKey: dateKeyFromTimestamp(timestamp),
        timestamp
    });
}

const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/g;

/**
 * Strips raw echoed provider payloads and caps persisted telemetry errors at 240 chars
 * so prompt fragments echoed in a provider 4xx/5xx body never land in local metrics (Red-Team P1-4).
 */
export function sanitizeTelemetryErrorMessage(raw: string | undefined): string | undefined {
    if (typeof raw !== 'string') return undefined;
    const cleaned = raw.replace(CONTROL_CHAR_REGEX, ' ').replace(/\s+/g, ' ').trim();
    if (!cleaned) return undefined;
    const withoutEchoedBody = cleaned.replace(/\s-\s[\s\S]*$/, '').trim();
    return (withoutEchoedBody || cleaned).slice(0, 240);
}

export async function logAIRequestMetric(input: Omit<AIRequestMetric, 'id' | 'timestamp'> & { timestamp?: number; }): Promise<void> {
    await db.aiRequestMetrics.add({
        ...input,
        errorMessage: sanitizeTelemetryErrorMessage(input.errorMessage),
        timestamp: input.timestamp ?? Date.now()
    });
}

function percentile(values: number[], p: number): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
    return sorted[index];
}

export function computeAIRequestMonitorSnapshotFromRows(
    rows: AIRequestMetric[],
    now = Date.now(),
    windowDays = 7
): AIRequestMonitorSnapshot {
    const currentRange = getWindowRange(now, windowDays, 0);
    const previousRange = getWindowRange(now, windowDays, 1);
    const current = filterEventsInRange(rows, currentRange);
    const previous = filterEventsInRange(rows, previousRange);

    const currentSuccess = current.filter((row) => row.outcome === 'success').length;
    const previousSuccess = previous.filter((row) => row.outcome === 'success').length;
    const currentNonRateLimited = current.filter((row) => row.rateLimitHits === 0).length;
    const previousNonRateLimited = previous.filter((row) => row.rateLimitHits === 0).length;
    const currentLatency = current.map((row) => row.latencyMs).filter((value) => value > 0);
    const retryRequests = current.filter((row) => row.retryCount > 0).length;

    const successRate = createMetricRow({
        numerator: currentSuccess,
        denominator: current.length,
        previousNumerator: previousSuccess,
        previousDenominator: previous.length,
        target: 0.9,
        targetType: 'absolute_rate',
        minDenominator: 5
    });
    const nonRateLimitedRate = createMetricRow({
        numerator: currentNonRateLimited,
        denominator: current.length,
        previousNumerator: previousNonRateLimited,
        previousDenominator: previous.length,
        target: 0.85,
        targetType: 'absolute_rate',
        minDenominator: 5
    });

    const totalRequests = current.length;
    const retryPressureRate = totalRequests > 0 ? retryRequests / totalRequests : 0;

    let status: AIRequestMonitorSnapshot['status'] = 'healthy';
    if (totalRequests < 5) {
        status = 'insufficient';
    } else {
        const failedTargets = [successRate.status, nonRateLimitedRate.status].filter((value) => value === 'not_met').length;
        const insufficientTargets = [successRate.status, nonRateLimitedRate.status].filter((value) => value === 'insufficient').length;
        if (failedTargets >= 2 || retryPressureRate >= 0.6) {
            status = 'critical';
        } else if (failedTargets >= 1 || insufficientTargets >= 1 || retryPressureRate >= 0.35) {
            status = 'warning';
        } else {
            status = 'healthy';
        }
    }

    return {
        windowDays,
        generatedAt: now,
        totalRequests,
        avgLatencyMs: currentLatency.length > 0
            ? Math.round(currentLatency.reduce((sum, value) => sum + value, 0) / currentLatency.length)
            : 0,
        p95LatencyMs: Math.round(percentile(currentLatency, 95)),
        successRate,
        nonRateLimitedRate,
        retryPressureRate,
        status
    };
}

export async function getAIRequestMonitorSnapshot(
    windowDays = 7,
    lookbackDays = 60,
    now = Date.now()
): Promise<AIRequestMonitorSnapshot> {
    const start = now - (lookbackDays * DAY_MS);
    const rows = await db.aiRequestMetrics
        .where('timestamp')
        .aboveOrEqual(start)
        .toArray();
    return computeAIRequestMonitorSnapshotFromRows(rows, now, windowDays);
}

export async function logSessionRecoveryEvent(
    eventType: SessionRecoveryEventType,
    input: {
        hasSave: boolean;
        savedAgeMs?: number;
        reason?: string;
        timestamp?: number;
    }
): Promise<void> {
    await db.sessionRecoveryEvents.add({
        eventType,
        hasSave: input.hasSave,
        savedAgeMs: input.savedAgeMs,
        reason: input.reason,
        timestamp: input.timestamp ?? Date.now()
    });
}

export function computeSessionRecoverySnapshotFromEvents(
    events: SessionRecoveryEvent[],
    now = Date.now(),
    windowDays = 14
): SessionRecoverySnapshot {
    const current = filterEventsInRange(events, getWindowRange(now, windowDays, 0));
    const previous = filterEventsInRange(events, getWindowRange(now, windowDays, 1));
    const currentAttempts = current.filter((event) => event.eventType === 'attempt').length;
    const currentSuccesses = current.filter((event) => event.eventType === 'success').length;
    const previousAttempts = previous.filter((event) => event.eventType === 'attempt').length;
    const previousSuccesses = previous.filter((event) => event.eventType === 'success').length;

    const successRate = createMetricRow({
        numerator: currentSuccesses,
        denominator: currentAttempts,
        previousNumerator: previousSuccesses,
        previousDenominator: previousAttempts,
        target: 0.85,
        targetType: 'absolute_rate',
        minDenominator: 3
    });

    let status: SessionRecoverySnapshot['status'] = 'healthy';
    if (currentAttempts < 3) {
        status = 'insufficient';
    } else if (successRate.status === 'not_met' && successRate.currentRate < 0.6) {
        status = 'critical';
    } else if (successRate.status === 'not_met' || successRate.status === 'insufficient') {
        status = 'warning';
    } else {
        status = 'healthy';
    }

    return {
        windowDays,
        generatedAt: now,
        attempts: currentAttempts,
        successRate,
        status
    };
}

export async function getSessionRecoverySnapshot(
    windowDays = 14,
    lookbackDays = 120,
    now = Date.now()
): Promise<SessionRecoverySnapshot> {
    const start = now - (lookbackDays * DAY_MS);
    const rows = await db.sessionRecoveryEvents
        .where('timestamp')
        .aboveOrEqual(start)
        .toArray();
    return computeSessionRecoverySnapshotFromEvents(rows, now, windowDays);
}
