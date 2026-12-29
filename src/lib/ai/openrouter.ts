
import { logOpenRouterMetric } from './metrics';
import type { ChatCompletionsProvider } from './modelOptions';

export interface OpenRouterResponse {
    choices: {
        message: {
            content: string;
        };
    }[];
    error?: {
        message: string;
        code?: string;
    };
}

// SSE streaming event interface
interface StreamDelta {
    choices?: {
        delta?: {
            content?: string;
        };
        finish_reason?: string;
    }[];
}

class RequestScheduler {
    private queue: Array<() => Promise<void>> = [];
    private isProcessing = false;
    private lastRequestTime: number;

    constructor(private minDelay: number) {
        this.lastRequestTime = Date.now() - minDelay;
    }

    enqueue(task: () => Promise<void>) {
        this.queue.push(task);
        this.processQueue();
    }

    private processQueue() {
        if (this.isProcessing || this.queue.length === 0) return;

        const now = Date.now();
        const timeSinceLast = now - this.lastRequestTime;
        const waitMs = Math.max(0, this.minDelay - timeSinceLast);

        this.isProcessing = true;
        setTimeout(async () => {
            const nextTask = this.queue.shift();
            this.lastRequestTime = Date.now();

            try {
                if (nextTask) await nextTask();
            } catch (e) {
                console.error('[OpenRouter] Scheduler task error', e);
            } finally {
                this.isProcessing = false;
                this.processQueue();
            }
        }, waitMs);
    }
}

const sharedSchedulers = {
    free: new RequestScheduler(3500),
    paid: new RequestScheduler(100)
};

export class OpenRouterClient {
    private fetchTimeoutMs = 30000;
    private maxRetries: number;
    private isFreeModel: boolean;
    private scheduler: RequestScheduler;

    constructor(
        private apiKey: string,
        private model: string,
        private provider: ChatCompletionsProvider = 'openrouter'
    ) {
        this.isFreeModel = provider === 'openrouter' && model.endsWith(':free');
        this.scheduler = this.isFreeModel ? sharedSchedulers.free : sharedSchedulers.paid;
        // Free models need more retries due to rate limits
        this.maxRetries = this.isFreeModel ? 2 : 1;
        // Keep free models responsive: avoid multi-minute waits on overloaded endpoints.
        this.fetchTimeoutMs = 20000;
    }

    async generate(prompt: string, systemPrompt?: string): Promise<string> {
        return new Promise((resolve, reject) => {
            const task = async () => {
                let lastError: Error | null = null;
                const requestStartedAt = Date.now();
                let attempts = 0;
                let rateLimitHits = 0;
                let lastStatusCode: number | undefined;

                for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
                    const controller = new AbortController();
                    let fetchTimeoutId: ReturnType<typeof setTimeout> | undefined;

                    try {
                        if (attempt > 0) {
                            const backoffMs = Math.pow(2, attempt) * 1000;
                            console.log(`[OpenRouter] Retry ${attempt}/${this.maxRetries} after ${backoffMs}ms`);
                            await new Promise(r => setTimeout(r, backoffMs));
                        }
                        attempts += 1;

                        console.log(`[AI] Sending ${this.provider} streaming request to ${this.model}...`);

                        fetchTimeoutId = setTimeout(() => {
                            console.log(`[AI] Fetch timed out after ${this.fetchTimeoutMs / 1000}s`);
                            controller.abort();
                        }, this.fetchTimeoutMs);

                        const requestBody: Record<string, unknown> = {
                            model: this.model,
                            messages: [
                                ...(systemPrompt ? [{ role: "system", content: systemPrompt }] : []),
                                { role: "user", content: prompt },
                            ],
                            stream: true, // Enable streaming!
                            max_tokens: 4096
                        };

                        if (!this.isFreeModel) {
                            requestBody.response_format = { type: "json_object" };
                        }

                        if (this.provider === 'deepseek') {
                            requestBody.thinking = { type: "disabled" };
                        }

                        const headers: Record<string, string> = {
                            "Authorization": `Bearer ${this.apiKey}`,
                            "Content-Type": "application/json"
                        };

                        if (this.provider === 'openrouter') {
                            headers["HTTP-Referer"] = "https://wordquest.app";
                            headers["X-Title"] = "Word Quest";
                        }

                        const endpoint = this.provider === 'deepseek'
                            ? "https://api.deepseek.com/chat/completions"
                            : "https://openrouter.ai/api/v1/chat/completions";

                        const response = await fetch(endpoint, {
                            method: "POST",
                            headers,
                            body: JSON.stringify(requestBody),
                            signal: controller.signal
                        });

                        clearTimeout(fetchTimeoutId);
                        fetchTimeoutId = undefined;

                        console.log(`[AI] Response status: ${response.status}`);
                        lastStatusCode = response.status;

                        if (!response.ok) {
                            const errorText = (await response.text()).slice(0, 160).replace(/[\r\n]+/g, ' ');
                            console.error(`[AI] API Error: ${response.status}`);

                            // Fatal errors - don't retry
                            if (response.status === 401 || response.status === 400) {
                                throw new Error(`OpenRouter API Error: ${response.status} (${errorText})`);
                            }

                            // Rate limit - wait longer before retry
                            if (response.status === 429) {
                                rateLimitHits += 1;
                                const waitTime = this.isFreeModel ? 8000 + attempt * 5000 : 3000 + attempt * 2000;
                                console.log(`[AI] Rate limited (429). Waiting ${waitTime / 1000}s before retry...`);
                                await new Promise(r => setTimeout(r, waitTime));
                            }

                            lastError = new Error(`OpenRouter API Error: ${response.status}`);
                            continue;
                        }

                        // Stream reading using ReadableStream with an idle-chunk abort guard (Red-Team P1-6)
                        console.log(`[AI] Reading streaming response...`);

                        const reader = response.body?.getReader();
                        if (!reader) {
                            throw new Error('Response body is not readable');
                        }

                        const decoder = new TextDecoder();
                        let fullContent = '';
                        let buffer = '';
                        let chunkCount = 0;
                        const streamIdleTimeoutMs = this.isFreeModel ? 45000 : 25000;
                        const armStreamTimeout = () => {
                            if (fetchTimeoutId) clearTimeout(fetchTimeoutId);
                            fetchTimeoutId = setTimeout(() => {
                                console.error(`[AI] Stream idle timeout after ${streamIdleTimeoutMs / 1000}s`);
                                controller.abort();
                                void reader.cancel().catch(() => {});
                            }, streamIdleTimeoutMs);
                        };
                        armStreamTimeout();

                        while (true) {
                            const { done, value } = await reader.read();

                            if (done) {
                                if (fetchTimeoutId) {
                                    clearTimeout(fetchTimeoutId);
                                    fetchTimeoutId = undefined;
                                }
                                console.log(`[AI] Stream complete. Total chunks: ${chunkCount}`);
                                break;
                            }
                            armStreamTimeout();

                            buffer += decoder.decode(value, { stream: true });

                            // SSE format: "data: {...}\n\n"
                            const lines = buffer.split('\n');
                            buffer = lines.pop() || ''; // Keep incomplete line in buffer

                            for (const line of lines) {
                                const trimmed = line.trim();
                                if (!trimmed || trimmed === 'data: [DONE]') continue;

                                if (trimmed.startsWith('data: ')) {
                                    try {
                                        const json = JSON.parse(trimmed.slice(6)) as StreamDelta;
                                        const deltaContent = json.choices?.[0]?.delta?.content;
                                        if (deltaContent) {
                                            fullContent += deltaContent;
                                            chunkCount++;

                                            // Log progress every 10 chunks
                                            if (chunkCount % 10 === 0) {
                                                console.log(`[AI] Received ${chunkCount} chunks, ${fullContent.length} chars...`);
                                            }
                                        }
                                    } catch {
                                        // Skip malformed JSON
                                    }
                                }
                            }
                        }

                        if (!fullContent) {
                            console.warn(`[AI] Empty response received`);
                            lastError = new Error('OpenRouter returned empty response');
                            continue;
                        }

                        console.log(`[AI] Success! Total: ${fullContent.length} chars`);
                        void logOpenRouterMetric({
                            provider: this.provider,
                            model: this.model,
                            isFreeModel: this.isFreeModel,
                            outcome: 'success',
                            attempts,
                            retryCount: Math.max(0, attempts - 1),
                            rateLimitHits,
                            latencyMs: Math.max(0, Date.now() - requestStartedAt),
                            statusCode: lastStatusCode
                        });
                        resolve(fullContent);
                        return;
                    } catch (error) {
                        const err = error as Error;
                        if (err.name === 'AbortError') {
                            lastError = new Error(`Request aborted (fetch timeout). The model may be overloaded.`);
                        } else {
                            console.error(`[AI] Error:`, err.message);
                            lastError = err;
                            // 400/401 are credential/request issues and should not be retried.
                            if (/OpenRouter API Error:\s*(400|401)\b/.test(err.message)) {
                                break;
                            }
                        }
                    } finally {
                        if (fetchTimeoutId) clearTimeout(fetchTimeoutId);
                    }
                }

                void logOpenRouterMetric({
                    provider: this.provider,
                    model: this.model,
                    isFreeModel: this.isFreeModel,
                    outcome: lastError?.message.includes('timeout') ? 'timeout' : 'error',
                    attempts,
                    retryCount: Math.max(0, attempts - 1),
                    rateLimitHits,
                    latencyMs: Math.max(0, Date.now() - requestStartedAt),
                    statusCode: lastStatusCode,
                    errorMessage: lastError?.message
                });
                reject(lastError || new Error('Unknown error occurred'));
            };

            this.scheduler.enqueue(task);
        });
    }
}
