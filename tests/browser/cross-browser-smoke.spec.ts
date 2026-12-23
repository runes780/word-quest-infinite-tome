import { expect, test, type Page } from 'playwright/test';
import AxeBuilder from '@axe-core/playwright';

const AI_PROVIDER_HOSTS = /openrouter\.ai|api\.deepseek\.com|api\.openai\.com/i;
const HYDRATION_ERROR_PATTERN = /hydration|Minified React error #(418|423|425)/i;

async function blockAiRequests(page: Page, requests: string[]) {
    await page.route(AI_PROVIDER_HOSTS, async (route) => {
        requests.push(route.request().url());
        await route.abort();
    });
}

async function expectNoHorizontalOverflow(page: Page) {
    const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
    );
    expect(overflow, 'no horizontal overflow on 390px phone viewport').toBe(false);
}

async function expectNoSeriousAxeViolations(page: Page, label: string) {
    // Allow Framer Motion opacity entrances (feedback drawer, achievement toast) to finish before contrast sampling.
    await page.waitForTimeout(600);
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
    const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious, `axe serious/critical violations on ${label}`).toEqual([]);
}

test.describe('Cross-browser smoke · Hydration, Bridge English-first coaching & offline share (390px, zero AI)', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('Smoke 1: /demo hydrates cleanly into a saved Chinese preference with zero React #418 errors', async ({ page }) => {
        const aiRequests: string[] = [];
        const consoleErrors: string[] = [];
        const pageErrors: string[] = [];
        await blockAiRequests(page, aiRequests);

        page.on('console', (msg) => {
            if (msg.type() === 'error') consoleErrors.push(msg.text());
        });
        page.on('pageerror', (err) => pageErrors.push(err.message));

        await page.addInitScript(() => {
            localStorage.setItem('word-quest-settings', JSON.stringify({
                state: {
                    apiKey: '',
                    apiProvider: 'deepseek',
                    model: 'deepseek-v4-flash',
                    language: 'zh',
                    theme: 'light',
                    soundEnabled: false,
                    ttsEnabled: false,
                    learnerFocusMode: false,
                    readingComfortMode: false
                },
                version: 1
            }));
        });

        await page.goto('/demo');
        await expect(page.getByRole('heading', { level: 1 })).toContainText('无限典籍');
        await expect(page.getByTestId('continue-tome-card')).toBeVisible();
        await expect(page.getByTestId('continue-tome-cover')).toBeVisible();
        await expect(page.getByTestId('continue-tome-book-progress')).toContainText('0/30');
        await expect(page.getByTestId('shelf-progress-starter-moonlit-observatory')).toContainText('等待翻开');
        await expect(page.getByTestId('app-footer')).toContainText('本地优先');
        await expectNoHorizontalOverflow(page);
        await expectNoSeriousAxeViolations(page, '/demo hydrated in Chinese');

        expect(aiRequests).toEqual([]);
        expect(pageErrors).toEqual([]);
        expect(consoleErrors.filter((line) => HYDRATION_ERROR_PATTERN.test(line))).toEqual([]);
    });

    test('Smoke 2: Bridge Track Chapter 5 shows StorybookStage, collapsed StrategyPouch, and English-first coaching with Chinese peek in zh UI', async ({ page }) => {
        const aiRequests: string[] = [];
        await blockAiRequests(page, aiRequests);

        await page.addInitScript(() => {
            localStorage.setItem('word-quest-settings', JSON.stringify({
                state: {
                    apiKey: '',
                    apiProvider: 'deepseek',
                    model: 'deepseek-v4-flash',
                    language: 'zh',
                    theme: 'light',
                    soundEnabled: false,
                    ttsEnabled: false,
                    learnerFocusMode: false,
                    readingComfortMode: false
                },
                version: 1
            }));
        });

        await page.goto('/demo');
        await page.getByTestId('shelf-filter-bridge').click();
        await page.getByTestId('play-starter-pack-starter-cloudbridge-weather').click();

        await expect(page.getByTestId('storybook-pack-hud')).toBeVisible();
        await expect(page.getByTestId('storybook-stage')).toBeVisible();
        await expect(page.getByTestId('strategy-pouch-toggle')).toHaveAttribute('aria-expanded', 'false');
        await expectNoHorizontalOverflow(page);

        // Deliberately tap the bug token ("flied", index 2) and pick the -ed trap ("flied") to open the amber repair drawer.
        await page.getByTestId('spot-token-2').click();
        await page.getByTestId('spot-fix-options').getByRole('button', { name: 'flied', exact: true }).click();

        const coaching = page.getByTestId('distractor-coaching');
        await expect(coaching).toBeVisible();
        await expect(coaching).toContainText('衔接轨 · 英文优先');
        await expect(coaching).toContainText('Flied looks logical');
        await expect(page.getByTestId('distractor-coaching-zh')).toHaveCount(0);

        // One tap reveals the Chinese explanation with zero penalty.
        const peekBtn = page.getByTestId('distractor-zh-peek');
        await expect(peekBtn).toHaveAttribute('aria-expanded', 'false');
        await peekBtn.click();
        await expect(peekBtn).toHaveAttribute('aria-expanded', 'true');
        await expect(page.getByTestId('distractor-coaching-zh')).toContainText('flied 看起来很合理');

        await expectNoHorizontalOverflow(page);
        await expectNoSeriousAxeViolations(page, 'Bridge Track English-first coaching drawer with Chinese peek open');
        expect(aiRequests).toEqual([]);
    });

    test('Smoke 3: offline #wqpack= share link imports cleanly without speechSynthesis and launches zero-AI session', async ({ page }) => {
        const aiRequests: string[] = [];
        const pageErrors: string[] = [];
        await blockAiRequests(page, aiRequests);
        page.on('pageerror', (err) => pageErrors.push(err.message));

        await page.addInitScript(() => {
            Object.defineProperty(window, 'speechSynthesis', { value: undefined, configurable: true });
            localStorage.setItem('word-quest-settings', JSON.stringify({
                state: {
                    apiKey: '',
                    apiProvider: 'deepseek',
                    model: 'deepseek-v4-flash',
                    language: 'en',
                    theme: 'dark',
                    soundEnabled: false,
                    ttsEnabled: true,
                    learnerFocusMode: false,
                    readingComfortMode: false
                },
                version: 1
            }));
        });

        await page.goto('/demo#wqpack=b:starter-forgotten-letters');
        await expect(page.getByTestId('pack-notice')).toContainText('Archive of Forgotten Letters');
        await page.getByTestId('play-shared-pack').click();
        await expect(page.getByTestId('storybook-pack-hud')).toBeVisible();
        await expect(page.getByTestId('storybook-stage')).toBeVisible();
        await expect(page.getByTestId('storybook-stage-unveiled-story')).toHaveCount(0);
        await expectNoHorizontalOverflow(page);
        await expectNoSeriousAxeViolations(page, 'Dark-theme shared Bridge chapter on StorybookStage');
        // Solve Q1 (Spot & Fix: Yesterday the harbor office sended -> sent) and verify the live story paragraph unveils immediately.
        await page.getByTestId('spot-token-4').click();
        await page.getByTestId('spot-fix-options').getByRole('button', { name: 'sent', exact: true }).click();
        await expect(page.getByTestId('storybook-stage-unveiled-story')).toBeVisible();
        await expect(page.getByTestId('storybook-stage')).toHaveAttribute('data-illuminated', 'true');
        await expectNoHorizontalOverflow(page);
        await expectNoSeriousAxeViolations(page, 'Dark-theme StorybookStage with unveiled story paragraph');
        expect(aiRequests).toEqual([]);
        expect(pageErrors).toEqual([]);
    });
});
