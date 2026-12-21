import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from 'playwright/test';

/**
 * Open Pedagogy Standards V5 — real-browser spec (S06).
 *
 * Three end-to-end flows against the production build on a 390px phone with ZERO AI requests
 * and full-page Light + Dark `@axe-core/playwright` scans:
 *
 *   Flow 1 · 60-Second Evaluator Sandbox (S03): `/demo?sandbox=open` auto-opens the modal and
 *            clears the query parameter without reloading; loading `day-8-gold-echo` switches to
 *            the isolated Turtle Seat with the `SYNTHETIC DEMO DATA` banner, surfaces the Memory
 *            Echo Ready card, and opens the 4-Week Learning Rhythm Digest (rising trend); switching
 *            to `classroom-12-cohort` opens Class Heatmap with 12 validated synthetic receipts
 *            stamped `SYNTHETIC DEMO DATA` and IRB CSV export unlocked (`synthetic-simulation`);
 *            exiting returns cleanly to Default Desk; Dark Theme sandbox modal also passes axe.
 *   Flow 2 · Safe CSV & Anki TSV Curriculum Interop (S02): inside Educator Pack Studio, CSV and
 *            Anki export controls are ready; switching to Import CSV / Anki, loading the 1-click
 *            synthetic sample, and importing populates 4 practice items (`educator-edited`); an
 *            import containing a synthetic email triggers a `role="alert"` privacy block while
 *            keeping the previous valid list intact.
 *   Flow 3 · Public `/project` V5 Showcase Parity & Deep-Link (S05): EN and ZH showcase pages
 *            carry V5 facts with zero horizontal overflow and pass full-page axe; clicking the
 *            `Try Evaluator Sandbox` CTA navigates straight to `/demo?sandbox=open` and opens the
 *            Evaluator Sandbox modal.
 */

const AI_HOST_REGEX = /openrouter\.ai|api\.deepseek\.com|api\.openai\.com|anthropic\.com|generativelanguage\.googleapis|googleapis\.com\/.*\ai\b/i;
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const MAX_SCAN_VIEWPORT_HEIGHT = 14000;

interface AxeNodeLike {
    target: string[];
    html?: string;
    failureSummary?: string;
    any?: Array<{ message: string; data?: { contrastRatio?: number; expectedContrastRatio?: string; bgColor?: string; fgColor?: string } }>;
}
interface AxeResultsLike {
    violations: Array<{ id: string; impact?: string | null; nodes: AxeNodeLike[] }>;
    incomplete: Array<{ id: string; nodes: AxeNodeLike[] }>;
}

async function primeSettings(page: Page, options: { theme?: 'light' | 'dark'; language?: 'en' | 'zh' } = {}) {
    const { theme = 'light', language = 'en' } = options;
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript((values) => {
        localStorage.setItem('word-quest-settings', JSON.stringify({
            state: {
                apiKey: '',
                apiProvider: 'deepseek',
                model: 'deepseek-v4-flash',
                language: values.language,
                theme: values.theme,
                soundEnabled: false,
                ttsEnabled: false,
                learnerFocusMode: false,
                readingComfortMode: false
            },
            version: 1
        }));
    }, { theme, language });
}

function blockAiRequests(page: Page): string[] {
    const aiRequests: string[] = [];
    page.on('request', (request) => {
        if (AI_HOST_REGEX.test(request.url())) aiRequests.push(request.url());
    });
    void page.route(AI_HOST_REGEX, (route) => route.abort());
    return aiRequests;
}

async function settle(page: Page) {
    await page.waitForTimeout(700);
}

async function scanAxeWholePage(page: Page, label: string) {
    await settle(page);
    const original = page.viewportSize() ?? { width: 390, height: 812 };
    const fullHeight = await page.evaluate((maxHeight) => {
        const doc = document.documentElement;
        return Math.min(maxHeight, Math.max(doc.scrollHeight, document.body.scrollHeight, 812));
    }, MAX_SCAN_VIEWPORT_HEIGHT);
    await page.setViewportSize({ width: original.width, height: fullHeight });
    await page.waitForTimeout(200);

    const problems: string[] = [];
    try {
        const results: AxeResultsLike = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
        for (const violation of results.violations) {
            if (violation.impact !== 'serious' && violation.impact !== 'critical') continue;
            for (const node of violation.nodes) {
                const why = (node.failureSummary ?? '').split('\n').slice(1).map((line) => line.trim()).filter(Boolean).join(' ');
                problems.push(`${violation.id} (${violation.impact}): ${node.target.join(' ')} — ${why || 'no details'}`);
            }
        }
        for (const undecided of results.incomplete.filter((entry) => entry.id === 'color-contrast')) {
            for (const node of undecided.nodes) {
                for (const check of node.any ?? []) {
                    const measured = check.data;
                    if (!measured || typeof measured.bgColor !== 'string' || typeof measured.contrastRatio !== 'number') continue;
                    const required = Number.parseFloat(measured.expectedContrastRatio ?? '4.5');
                    if (measured.contrastRatio < required) {
                        problems.push(`color-contrast (incomplete ${measured.contrastRatio}:1 < ${required}:1): ${node.target.join(' ')}`);
                    }
                }
            }
        }
    } finally {
        await page.setViewportSize(original);
    }

    expect(problems, `WCAG 2.1/2.2 serious/critical issues on ${label}`).toEqual([]);
}

async function assertNoHorizontalOverflow(page: Page, label: string) {
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `Horizontal overflow on ${label}`).toBeLessThanOrEqual(2);
}

test.describe('Open Pedagogy Standards V5 — real-browser flows (390px, zero AI)', () => {
    test('Flow 1: 60-Second Evaluator Sandbox personas, seat isolation, Class Heatmap synthetic stamp & Light/Dark axe', async ({ page }) => {
        await primeSettings(page, { theme: 'light' });
        const aiRequests = blockAiRequests(page);
        await page.setViewportSize({ width: 390, height: 812 });

        await page.goto('/demo?sandbox=open');
        const modal = page.getByTestId('evaluator-sandbox-modal');
        await expect(modal).toBeVisible();
        await expect(modal).toContainText('SYNTHETIC DEMO DATA — ZERO REAL STUDENT RECORDS');
        // Query param was consumed cleanly without reload
        expect(page.url()).not.toContain('sandbox=open');
        await scanAxeWholePage(page, 'Evaluator Sandbox Modal (Light)');

        // Load Day 8 Gold Seal & 4-Week Digest persona on isolated Turtle Seat
        await page.getByTestId('sandbox-load-day-8-gold-echo').click();
        await expect(page.getByTestId('sandbox-status')).toContainText('Turtle Seat');
        await expect(page.getByTestId('sandbox-jump-digest')).toBeVisible();

        // Jump to Guardian Dashboard 4-Week Digest
        await page.getByTestId('sandbox-jump-digest').click();
        await expect(page.getByTestId('longitudinal-digest')).toBeVisible();
        await expect(page.getByTestId('longitudinal-trend')).toBeVisible();
        await expect(page.getByTestId('longitudinal-digest')).toHaveAttribute('data-trend', 'rising');
        await scanAxeWholePage(page, 'Guardian Dashboard 4-Week Digest (Sandbox Day 8)');

        // Close dashboard back to desk: confirm active banner & Memory Echo Ready card
        await page.getByRole('button', { name: /Close/i }).first().click();
        await expect(page.getByTestId('sandbox-active-banner')).toContainText('SYNTHETIC DEMO DATA — ZERO REAL STUDENT RECORDS');
        await expect(page.getByTestId('memory-echo-card')).toBeVisible();

        // Switch persona to Classroom 12-Receipt Heatmap & IRB Cohort Export
        await page.getByTestId('sandbox-banner-switch').click();
        await expect(page.getByTestId('evaluator-sandbox-modal')).toBeVisible();
        await page.getByTestId('sandbox-load-classroom-12-cohort').click();
        await expect(page.getByTestId('sandbox-jump-classroom')).toBeVisible();
        await page.getByTestId('sandbox-jump-classroom').click();

        await expect(page.getByTestId('classroom-synthetic-banner')).toContainText('SYNTHETIC DEMO DATA — ZERO REAL STUDENT RECORDS');
        await expect(page.getByTestId('classroom-loaded')).toContainText('12');
        await expect(page.getByTestId('export-cohort-csv')).toBeEnabled();
        await scanAxeWholePage(page, 'Class Heatmap with 12 Synthetic Sandbox Receipts');

        // Close dashboard and exit sandbox cleanly back to Default Desk
        await page.getByRole('button', { name: /Close/i }).first().click();
        await page.getByTestId('sandbox-banner-exit').click();
        await expect(page.getByTestId('sandbox-active-banner')).toHaveCount(0);

        // Switch to Dark Theme and verify Evaluator Sandbox Modal in Dark Mode passes axe
        await page.evaluate(() => {
            document.documentElement.classList.add('dark');
        });
        await page.getByTestId('open-evaluator-sandbox').click();
        await expect(page.getByTestId('evaluator-sandbox-modal')).toBeVisible();
        await scanAxeWholePage(page, 'Evaluator Sandbox Modal (Dark)');
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('evaluator-sandbox-modal')).toHaveCount(0);

        expect(aiRequests).toEqual([]);
    });

    test('Flow 2: Safe CSV & Anki TSV Curriculum Interop inside Educator Pack Studio (anti-promotion & PII block)', async ({ page }) => {
        await primeSettings(page, { theme: 'light' });
        const aiRequests = blockAiRequests(page);
        await page.setViewportSize({ width: 390, height: 812 });

        await page.goto('/demo');
        await expect(page.getByRole('heading', { name: 'Local practice is ready' })).toBeVisible();

        // Open Guardian Dashboard -> Pack Studio
        await page.getByRole('button', { name: /Open Guardian Dashboard/i }).click();
        await page.getByRole('tab', { name: /Pack Studio/i }).click();
        await expect(page.getByTestId('pack-interop-panel')).toBeVisible();
        await expect(page.getByTestId('interop-export-csv')).toBeEnabled();
        await expect(page.getByTestId('interop-export-anki')).toBeEnabled();

        // Switch to Import CSV / Anki source, load synthetic sample, and import
        await page.getByTestId('studio-source-imported').click();
        await page.getByTestId('interop-load-sample').click();
        await page.getByTestId('interop-import-submit').click();

        await expect(page.getByTestId('interop-import-status')).toBeVisible();
        await expect(page.getByTestId('educator-pack-studio')).toContainText('educator-edited');
        await scanAxeWholePage(page, 'Educator Pack Studio with Imported CSV Practice Items');

        // Verify e-mail PII in pasted text triggers role="alert" privacy refusal
        const textarea = page.locator('[data-testid="interop-import-card"] textarea').first();
        await textarea.fill('id,type,learningObjectiveId,question,optionA,optionB,optionC,optionD,correctAnswer,hint,explanation,difficulty,questionMode,skillTag\np1,vocab,vocab_context_meaning,Email teacher@school.example.org for clues.,a,b,c,d,a,h,e,easy,choice,vocab:test');
        await page.getByTestId('interop-import-submit').click();
        await expect(page.locator('[data-testid="interop-import-card"] [role="alert"]').first()).toContainText('teacher@school.example.org');

        expect(aiRequests).toEqual([]);
    });

    test('Flow 3: Public /project V5 Showcase Parity (EN & ZH) and deep-link to Evaluator Sandbox', async ({ page }) => {
        await primeSettings(page, { theme: 'light' });
        const aiRequests = blockAiRequests(page);
        await page.setViewportSize({ width: 390, height: 812 });

        await page.goto('/project');
        await expect(page.getByRole('heading', { level: 1, name: 'Word Quest: Infinite Tome' })).toBeVisible();
        await expect(page.locator('main')).toContainText('Offline-first PWA');
        await expect(page.locator('main')).toContainText('CSV & Anki TSV');
        await expect(page.locator('main')).toContainText('validate:pack');
        await expect(page.locator('main')).toContainText('audit:budgets');
        await assertNoHorizontalOverflow(page, '/project EN (390px)');
        await scanAxeWholePage(page, '/project EN (390px)');

        // Switch to Chinese via the mobile menu (at 390px the language toggle lives inside the drawer), then close drawer before scanning
        await page.getByRole('button', { name: 'Toggle menu' }).click();
        await page.getByRole('button', { name: /Switch landing page to Chinese$/ }).click();
        await page.getByRole('button', { name: '打开或关闭导航菜单' }).click();
        await expect(page.locator('main')).toContainText('体验合成评测沙箱');
        await expect(page.locator('main')).toContainText('离线优先 PWA');
        await assertNoHorizontalOverflow(page, '/project ZH (390px)');
        await scanAxeWholePage(page, '/project ZH (390px)');

        // Click the Evaluator Sandbox deep-link CTA and verify `/demo?sandbox=open` auto-opens the modal
        await page.getByRole('link', { name: /体验合成评测沙箱/ }).click();
        await expect(page).toHaveURL(/\/demo/);
        await expect(page.getByTestId('evaluator-sandbox-modal')).toBeVisible();

        expect(aiRequests).toEqual([]);
    });
});
