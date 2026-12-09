import type { EngagementMetricRow, EngagementMetricStatus } from '../schema';

/**
 * Pure, DB-free helpers shared by the repository modules: time constants,
 * day keys, window ranges, engagement metric rows and numeric clamping.
 *
 * Dependency direction: `../schema` (types only). Nothing here touches Dexie.
 * Only `dateKeyFromTimestamp` is part of the public `@/db/db` surface.
 */

export const DAY_MS = 24 * 60 * 60 * 1000;
export const WEEK_MS = 7 * DAY_MS;

export function toDayKey(timestamp: number): string {
    return new Date(timestamp).toISOString().slice(0, 10);
}

export interface WindowRange {
    start: number;
    end: number;
}

export function getWindowRange(now: number, windowDays: number, offsetWindows = 0): WindowRange {
    const span = windowDays * DAY_MS;
    const end = now - (offsetWindows * span);
    const start = end - span;
    return { start, end };
}

export function filterEventsInRange<T extends { timestamp: number }>(events: T[], range: WindowRange): T[] {
    return events.filter((event) => event.timestamp > range.start && event.timestamp <= range.end);
}

export function createMetricRow(input: {
    numerator: number;
    denominator: number;
    previousNumerator: number;
    previousDenominator: number;
    target: number;
    targetType: EngagementMetricRow['targetType'];
    minDenominator?: number;
}): EngagementMetricRow {
    const {
        numerator,
        denominator,
        previousNumerator,
        previousDenominator,
        target,
        targetType,
        minDenominator = 3
    } = input;

    const currentRate = denominator > 0 ? numerator / denominator : 0;
    const previousRate = previousDenominator > 0 ? previousNumerator / previousDenominator : 0;
    const absoluteDelta = currentRate - previousRate;
    const relativeDelta = previousRate > 0 ? absoluteDelta / previousRate : 0;

    let status: EngagementMetricStatus = 'not_met';
    if (denominator < minDenominator) {
        status = 'insufficient';
    } else if (targetType === 'absolute_rate') {
        status = currentRate >= target ? 'met' : 'not_met';
    } else if (previousDenominator < minDenominator || (targetType === 'relative_lift' && previousRate <= 0)) {
        status = 'insufficient';
    } else if (targetType === 'absolute_lift') {
        status = absoluteDelta >= target ? 'met' : 'not_met';
    } else {
        status = relativeDelta >= target ? 'met' : 'not_met';
    }

    return {
        currentRate,
        previousRate,
        absoluteDelta,
        relativeDelta,
        numerator,
        denominator,
        previousNumerator,
        previousDenominator,
        target,
        targetType,
        status
    };
}

export function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
}

export function dateKeyFromTimestamp(timestamp: number): string {
    return new Date(timestamp).toISOString().slice(0, 10);
}
