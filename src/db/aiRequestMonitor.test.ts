import 'fake-indexeddb/auto';
import { AIRequestMetric, computeAIRequestMonitorSnapshotFromRows, db, logAIRequestMetric } from './db';
import { sanitizeTelemetryErrorMessage } from './repositories/telemetryRepo';

if (typeof globalThis.structuredClone !== 'function') {
    globalThis.structuredClone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
}

function row(overrides: Partial<AIRequestMetric>): AIRequestMetric {
    return {
        provider: 'openrouter',
        model: 'meta-llama/llama-3-8b-instruct:free',
        isFreeModel: true,
        outcome: 'success',
        attempts: 1,
        retryCount: 0,
        rateLimitHits: 0,
        latencyMs: 1200,
        timestamp: Date.now(),
        ...overrides
    };
}

function ts(now: number, dayOffset: number, minute = 0): number {
    return now - (dayOffset * 24 * 60 * 60 * 1000) + (minute * 60 * 1000);
}

describe('computeAIRequestMonitorSnapshotFromRows', () => {
    test('marks healthy when success and non-rate-limited rates meet targets', () => {
        const now = Date.UTC(2026, 1, 8, 12, 0, 0);
        const rows: AIRequestMetric[] = [
            row({ timestamp: ts(now, 1, 1), outcome: 'success' }),
            row({ timestamp: ts(now, 1, 2), outcome: 'success' }),
            row({ timestamp: ts(now, 2, 1), outcome: 'success' }),
            row({ timestamp: ts(now, 2, 2), outcome: 'success', retryCount: 1, attempts: 2 }),
            row({ timestamp: ts(now, 3, 1), outcome: 'success' }),
            row({ timestamp: ts(now, 8, 1), outcome: 'success' }),
            row({ timestamp: ts(now, 9, 1), outcome: 'error', rateLimitHits: 1 }),
            row({ timestamp: ts(now, 10, 1), outcome: 'success' }),
            row({ timestamp: ts(now, 11, 1), outcome: 'success' }),
            row({ timestamp: ts(now, 12, 1), outcome: 'success' })
        ];

        const snapshot = computeAIRequestMonitorSnapshotFromRows(rows, now, 7);
        expect(snapshot.status).toBe('healthy');
        expect(snapshot.successRate.currentRate).toBeCloseTo(1, 5);
        expect(snapshot.nonRateLimitedRate.currentRate).toBeCloseTo(1, 5);
        expect(snapshot.totalRequests).toBe(5);
    });

    test('marks critical when success and non-rate-limited rates both fail', () => {
        const now = Date.UTC(2026, 1, 8, 12, 0, 0);
        const rows: AIRequestMetric[] = [
            row({ timestamp: ts(now, 1, 1), outcome: 'error', rateLimitHits: 1, retryCount: 2, attempts: 3 }),
            row({ timestamp: ts(now, 1, 2), outcome: 'error', rateLimitHits: 1, retryCount: 2, attempts: 3 }),
            row({ timestamp: ts(now, 2, 1), outcome: 'success', rateLimitHits: 1, retryCount: 1, attempts: 2 }),
            row({ timestamp: ts(now, 2, 2), outcome: 'error', rateLimitHits: 1, retryCount: 2, attempts: 3 }),
            row({ timestamp: ts(now, 3, 1), outcome: 'error', rateLimitHits: 1, retryCount: 2, attempts: 3 })
        ];

        const snapshot = computeAIRequestMonitorSnapshotFromRows(rows, now, 7);
        expect(snapshot.status).toBe('critical');
        expect(snapshot.successRate.status).toBe('not_met');
        expect(snapshot.nonRateLimitedRate.status).toBe('not_met');
    });
});

// --- Red-Team P1-4 · persisted AI error telemetry never echoes a provider body -------------------------------

describe('sanitizeTelemetryErrorMessage (Red-Team P1-4)', () => {
    test('strips a verbose " - {...}" echoed provider body, keeping only the error head', () => {
        expect(sanitizeTelemetryErrorMessage('OpenAI API Error: 400 - {"error":{"message":"Invalid value: Mia\'s private sentence"}}'))
            .toBe('OpenAI API Error: 400');
        // The echoed tail may be plain text rather than JSON; anything after the separator goes.
        expect(sanitizeTelemetryErrorMessage('OpenAI API Error: 429 - Rate limited for SENTINEL_LEARNER_TEXT while generating questions'))
            .toBe('OpenAI API Error: 429');
        expect(sanitizeTelemetryErrorMessage('request failed - SENTINEL_PROMPT_FRAGMENT')).toBe('request failed');
    });

    test('strips control characters and collapses runs of whitespace into single spaces', () => {
        expect(sanitizeTelemetryErrorMessage('Failed\u0000\n\tto\u0007   connect\u001F')).toBe('Failed to connect');
        expect(sanitizeTelemetryErrorMessage('  timed\r\n  out  ')).toBe('timed out');
        expect(sanitizeTelemetryErrorMessage('a\u007Fb')).toBe('a b');
    });

    test('caps the persisted message at 240 characters, measured after the body was stripped', () => {
        const longHead = 'x'.repeat(300);
        const capped = sanitizeTelemetryErrorMessage(`${longHead} - {"echo":"y".repeat(300)}`)!;
        expect(capped).toHaveLength(240);
        expect(capped).toBe('x'.repeat(240));
        // A body echo that fits under the cap on its own is still removed first.
        const shortHead = 'OpenAI API Error: 502';
        expect(sanitizeTelemetryErrorMessage(`${shortHead} - ${'z'.repeat(500)}`)).toBe(shortHead);
        // Exactly 240 characters survive untouched; 241 lose one.
        expect(sanitizeTelemetryErrorMessage('a'.repeat(240))).toHaveLength(240);
        expect(sanitizeTelemetryErrorMessage('a'.repeat(241))).toHaveLength(240);
    });

    test('returns undefined for missing, empty, whitespace-only, or control-only input so nothing blank is persisted', () => {
        expect(sanitizeTelemetryErrorMessage(undefined)).toBeUndefined();
        expect(sanitizeTelemetryErrorMessage('')).toBeUndefined();
        expect(sanitizeTelemetryErrorMessage('    ')).toBeUndefined();
        expect(sanitizeTelemetryErrorMessage('\u0000\n\t\u001F ')).toBeUndefined();
    });

    test('leaves a clean, short status-only message exactly as it was', () => {
        expect(sanitizeTelemetryErrorMessage('OpenRouter API Error: 500')).toBe('OpenRouter API Error: 500');
        expect(sanitizeTelemetryErrorMessage('Request aborted (fetch timeout). The model may be overloaded.'))
            .toBe('Request aborted (fetch timeout). The model may be overloaded.');
        // A separator with nothing before it keeps its head rather than vanishing.
        expect(sanitizeTelemetryErrorMessage(' - {"error":"no head"}')).toBe('- {"error":"no head"}');
    });

    test('logAIRequestMetric persists only the sanitized error message, never the echoed provider body', async () => {
        await db.aiRequestMetrics.clear();
        const base = {
            provider: 'openrouter' as const,
            model: 'anthropic/claude-3-opus',
            isFreeModel: false,
            attempts: 2,
            retryCount: 1,
            rateLimitHits: 0,
            latencyMs: 1500
        };
        await logAIRequestMetric({
            ...base,
            outcome: 'error',
            statusCode: 400,
            errorMessage: 'OpenAI API Error: 400 - {"error":{"message":"SENTINEL_PROMPT_FRAGMENT"}}'
        });
        await logAIRequestMetric({ ...base, outcome: 'error', statusCode: 500, errorMessage: 'OpenRouter API Error: 500' });
        await logAIRequestMetric({ ...base, outcome: 'success', statusCode: 200 });

        const rows = await db.aiRequestMetrics.toArray();
        expect(rows).toHaveLength(3);
        expect(rows.map((row) => row.errorMessage)).toEqual(['OpenAI API Error: 400', 'OpenRouter API Error: 500', undefined]);
        expect(JSON.stringify(rows)).not.toContain('SENTINEL_PROMPT_FRAGMENT');
        // The rest of the metric row is persisted untouched, with the timestamp the caller supplied.
        expect(rows[0]).toEqual(expect.objectContaining({ ...base, outcome: 'error', statusCode: 400, attempts: 2, retryCount: 1 }));
        await db.aiRequestMetrics.clear();
    });
});
