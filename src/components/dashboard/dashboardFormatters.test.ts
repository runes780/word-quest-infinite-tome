import {
    aiLatencyValue,
    aiRetryStatus,
    aiSuccessDetail,
    aiSuccessValue,
    buildSparkPath,
    computeActivityStreak,
    contentReviewStatusLabel,
    formatLatencyMs,
    formatPercent,
    hasEnoughAiSamples,
    localizeGuardianActivity,
    MIN_AI_MONITOR_REQUESTS,
    serviceStatusCopy,
    statusCopy,
    systemStatusLabel
} from './dashboardFormatters';
import type { AIRequestMonitorSnapshot } from '@/db/db';
import type { GuardianActivityFeedItem } from '@/lib/data/guardianDashboard';

function mockAiMonitor(overrides: Partial<AIRequestMonitorSnapshot> = {}): AIRequestMonitorSnapshot {
    return {
        windowDays: 14,
        totalRequests: 8,
        avgLatencyMs: 420,
        p95LatencyMs: 890,
        retryPressureRate: 0.25,
        status: 'healthy',
        successRate: {
            currentRate: 0.875,
            numerator: 7,
            denominator: 8,
            status: 'met'
        },
        ...overrides
    } as AIRequestMonitorSnapshot;
}

describe('dashboardFormatters', () => {
    test('formats percentages and latency safely', () => {
        expect(formatPercent(0.876)).toBe('88%');
        expect(formatLatencyMs(undefined)).toBe('--');
        expect(formatLatencyMs(0)).toBe('--');
        expect(formatLatencyMs(349.6)).toBe('350ms');
    });

    test('renders bilingual status labels consistently', () => {
        expect(statusCopy('met', false)).toBe('Met');
        expect(statusCopy('met', true)).toBe('达标');
        expect(statusCopy('insufficient', true)).toBe('样本不足');

        expect(systemStatusLabel('critical', false)).toBe('Needs Attention');
        expect(systemStatusLabel('critical', true)).toBe('需要处理');
        expect(serviceStatusCopy('operational', true)).toBe('正常');
        expect(contentReviewStatusLabel('educator-approved', false)).toBe('Educator approved');
        expect(contentReviewStatusLabel('educator-approved', true)).toBe('教师已批准');
    });

    test('enforces minimum sample floor on AI monitor summaries', () => {
        const small = mockAiMonitor({ totalRequests: MIN_AI_MONITOR_REQUESTS - 1 });
        expect(hasEnoughAiSamples(small)).toBe(false);
        expect(aiSuccessValue(small)).toBe('--');
        expect(aiRetryStatus(small)).toBe('insufficient');
        expect(aiSuccessDetail(small, false)).toContain(`${MIN_AI_MONITOR_REQUESTS - 1}/${MIN_AI_MONITOR_REQUESTS}`);

        const ready = mockAiMonitor({ totalRequests: 10, retryPressureRate: 0.65 });
        expect(hasEnoughAiSamples(ready)).toBe(true);
        expect(aiSuccessValue(ready)).toBe('88%');
        expect(aiLatencyValue(ready)).toBe('420ms');
        expect(aiRetryStatus(ready)).toBe('critical');
    });

    test('computes activity streaks and sparkline paths deterministically', () => {
        expect(computeActivityStreak([
            { date: '2026-12-05', label: '12/05', missions: 1, accuracy: 0.67 },
            { date: '2026-12-06', label: '12/06', missions: 0, accuracy: 0 },
            { date: '2026-12-07', label: '12/07', missions: 2, accuracy: 0.75 },
            { date: '2026-12-08', label: '12/08', missions: 1, accuracy: 1 }
        ])).toBe(2);

        expect(buildSparkPath([], 100, 30)).toBe('');
        expect(buildSparkPath([0.5, 0.75, 1], 100, 30)).toMatch(/^M /);
    });

    test('preserves English activity feed items and localizes zh items cleanly', () => {
        const item: GuardianActivityFeedItem = {
            id: 'a-1',
            kind: 'review',
            timestamp: Date.UTC(2026, 11, 8, 2, 0, 0),
            title: 'Completed SRS review',
            detail: '4/5 correct',
            meta: '3 due cards'
        };
        expect(localizeGuardianActivity(item, false)).toEqual(item);
        const zh = localizeGuardianActivity(item, true);
        expect(zh.id).toBe('a-1');
        expect(zh.title.length).toBeGreaterThan(0);
    });
});
