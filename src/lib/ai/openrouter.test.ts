import { OpenRouterClient } from './openrouter';
import { logOpenRouterMetric } from './metrics';
import { TextDecoder, TextEncoder } from 'util';

jest.mock('./metrics', () => ({
    logOpenRouterMetric: jest.fn(async () => undefined)
}));

global.fetch = jest.fn();
(global as unknown as { TextDecoder: typeof TextDecoder; TextEncoder: typeof TextEncoder; }).TextDecoder = TextDecoder;
(global as unknown as { TextDecoder: typeof TextDecoder; TextEncoder: typeof TextEncoder; }).TextEncoder = TextEncoder;

function createStreamingResponse(content: string) {
    const payload = `data: {"choices":[{"delta":{"content":"${content}"}}]}\n\ndata: [DONE]\n\n`;
    const chunk = Uint8Array.from(Buffer.from(payload, 'utf-8'));
    let emitted = false;

    return {
        ok: true,
        status: 200,
        body: {
            getReader: () => ({
                read: async () => {
                    if (!emitted) {
                        emitted = true;
                        return { done: false, value: chunk };
                    }
                    return { done: true, value: undefined };
                }
            })
        },
        text: async () => ''
    };
}

describe('OpenRouterClient shared scheduler', () => {
    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date('2026-01-01T00:00:00Z'));
        (global.fetch as jest.Mock).mockReset();
        jest.mocked(logOpenRouterMetric).mockClear();
        (global.fetch as jest.Mock).mockImplementation(() => Promise.resolve(createStreamingResponse('ok')));
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    test('free models are globally throttled', async () => {
        const first = new OpenRouterClient('test-key', 'meta-llama/llama-3-8b-instruct:free');
        const second = new OpenRouterClient('test-key', 'meta-llama/llama-3-8b-instruct:free');

        const p1 = first.generate('prompt-1');
        const p2 = second.generate('prompt-2');

        await jest.advanceTimersByTimeAsync(1);
        expect(global.fetch).toHaveBeenCalledTimes(1);

        await jest.advanceTimersByTimeAsync(3600);
        expect(global.fetch).toHaveBeenCalledTimes(2);

        await expect(p1).resolves.toContain('ok');
        await expect(p2).resolves.toContain('ok');
    });

    test('paid models use short scheduler delay', async () => {
        const client = new OpenRouterClient('test-key', 'anthropic/claude-3-opus');

        const p1 = client.generate('prompt-a');
        const p2 = client.generate('prompt-b');

        await jest.advanceTimersByTimeAsync(1);
        expect(global.fetch).toHaveBeenCalledTimes(1);

        await jest.advanceTimersByTimeAsync(220);
        expect(global.fetch).toHaveBeenCalledTimes(2);

        await expect(p1).resolves.toContain('ok');
        await expect(p2).resolves.toContain('ok');
    });

    test('does not retry on 401 auth errors', async () => {
        (global.fetch as jest.Mock).mockReset();
        (global.fetch as jest.Mock).mockImplementation(() => Promise.resolve({
            ok: false,
            status: 401,
            text: async () => '{"error":{"message":"No cookie auth credentials found","code":401}}'
        }));

        const client = new OpenRouterClient('bad-key', 'anthropic/claude-3-opus');
        const expectation = expect(client.generate('prompt-x')).rejects.toThrow(/401/);

        await jest.advanceTimersByTimeAsync(600);
        await expectation;
        expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    test('routes official DeepSeek requests to the DeepSeek chat completions endpoint', async () => {
        const client = new OpenRouterClient('deepseek-key', 'deepseek-v4-flash', 'deepseek');
        const response = client.generate('prompt-d', 'system-d');

        await jest.advanceTimersByTimeAsync(5000);
        expect(global.fetch).toHaveBeenCalled();
        await expect(response).resolves.toContain('ok');

        expect(global.fetch).toHaveBeenCalledWith(
            'https://api.deepseek.com/chat/completions',
            expect.objectContaining({
                method: 'POST',
                headers: expect.objectContaining({
                    Authorization: 'Bearer deepseek-key',
                    'Content-Type': 'application/json'
                }),
                body: expect.stringContaining('"model":"deepseek-v4-flash"')
            })
        );
    });

    test('records official DeepSeek metrics with the deepseek provider', async () => {
        const client = new OpenRouterClient('deepseek-key', 'deepseek-v4-flash', 'deepseek');
        const response = client.generate('prompt-d', 'system-d');

        await jest.advanceTimersByTimeAsync(5000);
        await expect(response).resolves.toContain('ok');

        expect(logOpenRouterMetric).toHaveBeenCalledWith(expect.objectContaining({
            provider: 'deepseek',
            model: 'deepseek-v4-flash',
            outcome: 'success'
        }));
    });

    test('limits completion size for JSON mission generation requests', async () => {
        const client = new OpenRouterClient('deepseek-key', 'deepseek-v4-flash', 'deepseek');
        const response = client.generate('prompt-d', 'system-d');

        await jest.advanceTimersByTimeAsync(5000);
        await expect(response).resolves.toContain('ok');

        const [, request] = (global.fetch as jest.Mock).mock.calls[0];
        const body = JSON.parse(request.body);
        expect(body.max_tokens).toBe(4096);
        expect(body.response_format).toEqual({ type: 'json_object' });
    });

    test('disables DeepSeek thinking mode for structured JSON generation latency', async () => {
        const client = new OpenRouterClient('deepseek-key', 'deepseek-v4-flash', 'deepseek');
        const response = client.generate('prompt-d', 'system-d');

        await jest.advanceTimersByTimeAsync(5000);
        await expect(response).resolves.toContain('ok');

        const [, request] = (global.fetch as jest.Mock).mock.calls[0];
        const body = JSON.parse(request.body);
        expect(body.thinking).toEqual({ type: 'disabled' });
    });
});

// --- Red-Team P1-6 · stalled-stream idle abort & 4xx/5xx error body hygiene ---------------------------------

/** The error a real `fetch` body read rejects with once its `AbortController` fires. */
function abortError(): Error {
    const error = new Error('The operation was aborted.');
    error.name = 'AbortError';
    return error;
}

/**
 * A 200 response whose first SSE chunk arrives and whose second chunk never does, exactly like a
 * model that stalls mid-stream. The pending `read()` settles only when the request's own `AbortSignal`
 * fires (which is what a real stream body does on `controller.abort()`), so the test cannot pass by accident.
 */
function createStalledStreamResponse(firstChunkContent: string) {
    const firstChunk = Uint8Array.from(Buffer.from(`data: {"choices":[{"delta":{"content":"${firstChunkContent}"}}]}\n\n`, 'utf-8'));
    let reads = 0;
    let signal: AbortSignal | undefined;
    const cancel = jest.fn(async () => undefined);
    const reader = {
        read: () => new Promise<Uint8Array | undefined>((resolve, reject) => {
            reads += 1;
            if (reads === 1) {
                resolve(firstChunk);
                return;
            }
            signal?.addEventListener('abort', () => reject(abortError()), { once: true });
        }),
        cancel
    };
    return {
        response: { ok: true, status: 200, body: { getReader: () => reader }, text: async () => '' },
        attachSignal: (requestSignal: AbortSignal) => { signal = requestSignal; },
        signal: () => signal,
        cancel,
        readCount: () => reads
    };
}

type StalledStream = ReturnType<typeof createStalledStreamResponse>;

/** Installs a `fetch` that answers every attempt with a fresh stalled stream and wires each request's signal to it. */
function installStalledFetch(firstChunkContent = 'Hel'): StalledStream[] {
    const stalls: StalledStream[] = [];
    (global.fetch as jest.Mock).mockReset();
    (global.fetch as jest.Mock).mockImplementation((_url: string, init: RequestInit) => {
        const stall = createStalledStreamResponse(firstChunkContent);
        stall.attachSignal(init.signal as AbortSignal);
        stalls.push(stall);
        return Promise.resolve(stall.response);
    });
    return stalls;
}

type Settled<T> = { status: 'resolved'; value: T } | { status: 'rejected'; error: Error };

function settle<T>(promise: Promise<T>): Promise<Settled<T>> {
    return promise.then(
        (value: T) => ({ status: 'resolved' as const, value }),
        (error: Error) => ({ status: 'rejected' as const, error })
    );
}

describe('OpenRouterClient · Red-Team P1-6 stream idle abort & 4xx/5xx error body hygiene', () => {
    /**
     * The client keeps module-level shared schedulers whose "last request" clock keeps running across
     * tests. Each test here loads a fresh module registry on the fake clock, so the paid (100 ms) and
     * free (3.5 s) spacing start from a known point and nothing depends on the tests above.
     */
    let OpenRouterClient: typeof import('./openrouter').OpenRouterClient;
    let metric: jest.MockedFunction<typeof logOpenRouterMetric>;

    beforeEach(() => {
        jest.useFakeTimers();
        jest.setSystemTime(new Date('2026-01-01T00:00:00Z'));
        jest.isolateModules(() => {
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            ({ OpenRouterClient } = require('./openrouter') as typeof import('./openrouter'));
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            metric = (require('./metrics') as typeof import('./metrics')).logOpenRouterMetric;
        });
        (global.fetch as jest.Mock).mockReset();
        metric.mockClear();
    });

    afterEach(() => {
        jest.useRealTimers();
    });

    test('a stream that stalls after its first chunk is aborted at the idle window, reported as a timeout, and never hangs', async () => {
        const stalls = installStalledFetch();
        // Paid model: a 25 s idle window and one retry after a 2 s backoff.
        const client = new OpenRouterClient('test-key', 'anthropic/claude-3-opus');
        const outcome = settle(client.generate('prompt-stalled'));

        // A fresh scheduler sends the first request at once: chunk 1 arrives, chunk 2 never does.
        await jest.advanceTimersByTimeAsync(200);
        expect(global.fetch).toHaveBeenCalledTimes(1);
        expect(stalls[0].readCount()).toBe(2);
        expect(stalls[0].signal()?.aborted).toBe(false);

        // One second before the 25 s idle window closes, the client is still waiting calmly; nothing is aborted.
        await jest.advanceTimersByTimeAsync(23_800);
        expect(stalls[0].signal()?.aborted).toBe(false);
        expect(stalls[0].cancel).not.toHaveBeenCalled();

        // Past the window the controller has aborted and the reader is cancelled; the one retry waits out its backoff.
        await jest.advanceTimersByTimeAsync(1_500);
        expect(stalls[0].signal()?.aborted).toBe(true);
        expect(stalls[0].cancel).toHaveBeenCalledTimes(1);
        await jest.advanceTimersByTimeAsync(1_900);
        expect(global.fetch).toHaveBeenCalledTimes(2);
        expect(stalls[1].readCount()).toBe(2);

        // The retry stalls too: the same clean abort, after which the promise rejects instead of hanging forever.
        await jest.advanceTimersByTimeAsync(25_400);
        expect(stalls[1].signal()?.aborted).toBe(true);
        expect(stalls[1].cancel).toHaveBeenCalledTimes(1);
        const settled = await outcome;
        expect(settled.status).toBe('rejected');
        if (settled.status !== 'rejected') throw new Error('expected the stalled request to reject');
        expect(settled.error.message).toMatch(/aborted/i);
        expect(settled.error.message).toMatch(/timeout/i);
        expect(global.fetch).toHaveBeenCalledTimes(2);
        // Every timer the request armed (fetch timeout, idle window, backoff) has been released.
        expect(jest.getTimerCount()).toBe(0);

        // Telemetry records a timeout, not a silent success, and never carries the partial content.
        expect(metric).toHaveBeenCalledTimes(1);
        expect(metric.mock.calls[0][0]).toEqual(expect.objectContaining({
            provider: 'openrouter',
            model: 'anthropic/claude-3-opus',
            outcome: 'timeout',
            attempts: 2,
            retryCount: 1,
            rateLimitHits: 0,
            statusCode: 200
        }));
        expect(JSON.stringify(metric.mock.calls[0][0])).not.toContain('Hel');
    });

    test('the abort releases the shared scheduler, so the very next request on a recovered stream succeeds', async () => {
        const stalls = installStalledFetch();
        const client = new OpenRouterClient('test-key', 'anthropic/claude-3-opus');
        const outcome = settle(client.generate('prompt-stalled'));
        await jest.advanceTimersByTimeAsync(200);
        await jest.advanceTimersByTimeAsync(25_400);
        await jest.advanceTimersByTimeAsync(1_900);
        await jest.advanceTimersByTimeAsync(25_400);
        const settled = await outcome;
        expect(settled.status).toBe('rejected');
        expect(stalls.every((stall) => stall.signal()?.aborted)).toBe(true);

        // The provider recovers: a normal streaming answer goes through the same paid scheduler right away.
        (global.fetch as jest.Mock).mockReset();
        (global.fetch as jest.Mock).mockImplementation(() => Promise.resolve(createStreamingResponse('recovered')));
        metric.mockClear();
        const next = new OpenRouterClient('test-key', 'anthropic/claude-3-opus').generate('prompt-after-recovery');
        await jest.advanceTimersByTimeAsync(200);

        await expect(next).resolves.toBe('recovered');
        expect(global.fetch).toHaveBeenCalledTimes(1);
        expect(metric).toHaveBeenCalledTimes(1);
        expect(metric.mock.calls[0][0]).toEqual(expect.objectContaining({ outcome: 'success', attempts: 1, retryCount: 0 }));
        expect(jest.getTimerCount()).toBe(0);
    });

    test('free models wait the longer 45 s idle window, with two retries, before the same clean timeout', async () => {
        const stalls = installStalledFetch();
        const client = new OpenRouterClient('test-key', 'meta-llama/llama-3-8b-instruct:free');
        const outcome = settle(client.generate('prompt-stalled-free'));

        // A fresh free scheduler sends the first request at once; its idle window is 45 s.
        await jest.advanceTimersByTimeAsync(3_600);
        expect(global.fetch).toHaveBeenCalledTimes(1);
        // One second before the window closes: still waiting calmly.
        await jest.advanceTimersByTimeAsync(40_400);
        expect(stalls[0].signal()?.aborted).toBe(false);
        expect(stalls[0].cancel).not.toHaveBeenCalled();
        // Past the window: aborted and cancelled, then retry 1 waits out its 2 s backoff.
        await jest.advanceTimersByTimeAsync(1_500);
        expect(stalls[0].signal()?.aborted).toBe(true);
        expect(stalls[0].cancel).toHaveBeenCalledTimes(1);
        await jest.advanceTimersByTimeAsync(1_900);
        expect(global.fetch).toHaveBeenCalledTimes(2);
        // Retry 1 stalls and is aborted in turn; retry 2 then waits out its 4 s backoff.
        await jest.advanceTimersByTimeAsync(45_400);
        expect(stalls[1].signal()?.aborted).toBe(true);
        expect(stalls[1].cancel).toHaveBeenCalledTimes(1);
        await jest.advanceTimersByTimeAsync(3_900);
        expect(global.fetch).toHaveBeenCalledTimes(3);
        // Retry 2 stalls as well: its abort ends the request.
        await jest.advanceTimersByTimeAsync(45_400);
        expect(stalls[2].signal()?.aborted).toBe(true);
        expect(stalls[2].cancel).toHaveBeenCalledTimes(1);

        const settled = await outcome;
        expect(settled.status).toBe('rejected');
        expect(global.fetch).toHaveBeenCalledTimes(3);
        expect(stalls.map((stall) => stall.cancel.mock.calls.length)).toEqual([1, 1, 1]);
        expect(jest.getTimerCount()).toBe(0);
        expect(metric).toHaveBeenCalledTimes(1);
        expect(metric.mock.calls[0][0]).toEqual(expect.objectContaining({
            provider: 'openrouter',
            isFreeModel: true,
            outcome: 'timeout',
            attempts: 3,
            retryCount: 2
        }));
    });

    test('a 5xx never dumps the raw provider body: the error and the metric carry only the status', async () => {
        const longBody = JSON.stringify({ error: { message: `${'x'.repeat(500)} SENTINEL_PROMPT_FRAGMENT ${'y'.repeat(500)}` } });
        (global.fetch as jest.Mock).mockReset();
        (global.fetch as jest.Mock).mockImplementation(() => Promise.resolve({ ok: false, status: 500, text: async () => longBody }));
        const client = new OpenRouterClient('test-key', 'anthropic/claude-3-opus');

        const outcome = settle(client.generate('prompt-500'));
        await jest.advanceTimersByTimeAsync(200);
        await jest.advanceTimersByTimeAsync(2_200);
        const settled = await outcome;

        // Paid model: one retry after the 2 s backoff, then a status-only message. The body is read, never echoed.
        expect(settled.status).toBe('rejected');
        if (settled.status !== 'rejected') throw new Error('expected a 500 to reject');
        expect(settled.error.message).toBe('OpenRouter API Error: 500');
        expect(global.fetch).toHaveBeenCalledTimes(2);
        expect(metric).toHaveBeenCalledTimes(1);
        const logged = metric.mock.calls[0][0];
        expect(logged).toEqual(expect.objectContaining({ outcome: 'error', statusCode: 500, errorMessage: 'OpenRouter API Error: 500' }));
        expect(JSON.stringify(logged)).not.toContain('SENTINEL_PROMPT_FRAGMENT');
        expect(JSON.stringify(logged).length).toBeLessThan(300);
        expect(jest.getTimerCount()).toBe(0);
    });

    test('a 400 is not retried and its message carries at most 160 single-line characters of the body', async () => {
        const longBody = `${'z'.repeat(200)}\n\n SENTINEL_PROMPT_FRAGMENT ${'w'.repeat(300)}`;
        (global.fetch as jest.Mock).mockReset();
        (global.fetch as jest.Mock).mockImplementation(() => Promise.resolve({ ok: false, status: 400, text: async () => longBody }));
        const client = new OpenRouterClient('test-key', 'anthropic/claude-3-opus');

        const outcome = settle(client.generate('prompt-400'));
        await jest.advanceTimersByTimeAsync(2_200);
        const settled = await outcome;

        expect(settled.status).toBe('rejected');
        if (settled.status !== 'rejected') throw new Error('expected a 400 to reject');
        expect(global.fetch).toHaveBeenCalledTimes(1);
        expect(settled.error.message).toMatch(/^OpenRouter API Error: 400 \(z{160}\)$/);
        expect(settled.error.message).not.toContain('SENTINEL_PROMPT_FRAGMENT');
        expect(settled.error.message).not.toMatch(/[\r\n]/);
        expect(settled.error.message.length).toBeLessThanOrEqual('OpenRouter API Error: 400 ()'.length + 160);
        expect(JSON.stringify(metric.mock.calls[0][0])).not.toContain('SENTINEL_PROMPT_FRAGMENT');
        expect(jest.getTimerCount()).toBe(0);
    });
});
