import { expect, test, type Page } from 'playwright/test';
import AxeBuilder from '@axe-core/playwright';

/**
 * Living Tome V6 End-to-End Browser Regression Suite (390px phone, zero AI).
 *
 * Covers the complete V6.1–V6.4 + Interactive Story Glossary + Read My Tome + Offline Coaching Scripts loop:
 *  - Flow 1 (Light): Fresh desk (0/30) -> launch Chapter 6 -> pre-answer zero leakage -> solve Q1 ->
 *    live story unveiling + interactive tap-to-inspect Story Word Note + Chinese peek -> return to desk ->
 *    illuminated cover & 1/30 progress -> Read My Tome modal -> Word Sparks + PII refusal + Page 6 save ->
 *    desk Page 6 badge -> anonymous Owl Seat strict isolation -> return to Default Desk.
 *  - Flow 2 (Dark + Fixed-Light Guardian Island): Dark theme desk -> open Guardian Dashboard ->
 *    expand offline 2-Minute Home & Classroom Coaching Ideas card -> WCAG 2.1/2.2 AA axe scan + zero overflow.
 */

const AI_PROVIDER_HOSTS = /openrouter\.ai|api\.deepseek\.com|api\.openai\.com/i;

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
    // Allow Framer Motion opacity entrances (drawers, modals, achievement toasts) to settle before contrast checks.
    await page.waitForTimeout(600);
    const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
    const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
    expect(serious, `axe serious/critical violations on ${label}`).toEqual([]);
}

test.describe('Living Tome V6 · Live Unveiling, Word Notes, Read My Tome, Page 6 & Coaching Ideas (390px, zero AI)', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('Flow 1: live story unveiling, interactive Story Word Note, Read My Tome Page 6 co-authorship, and anonymous seat isolation', async ({ page }) => {
        const aiRequests: string[] = [];
        const pageErrors: string[] = [];
        await blockAiRequests(page, aiRequests);
        page.on('pageerror', (err) => pageErrors.push(err.message));

        await page.addInitScript(() => {
            localStorage.setItem('word-quest-settings', JSON.stringify({
                state: {
                    apiKey: '',
                    apiProvider: 'deepseek',
                    model: 'deepseek-v4-flash',
                    language: 'en',
                    theme: 'light',
                    soundEnabled: false,
                    ttsEnabled: false,
                    learnerFocusMode: false,
                    readingComfortMode: false
                },
                version: 1
            }));
        });

        // 1. Fresh desk: 0/30 pages lit and no Read My Tome button yet.
        await page.goto('/demo');
        await expect(page.getByTestId('continue-tome-card')).toBeVisible();
        await expect(page.getByTestId('continue-tome-book-progress')).toContainText('0/30');
        await expect(page.getByTestId('read-tome-starter-forgotten-letters')).toHaveCount(0);

        // 2. Launch Chapter 6 (Archive of Forgotten Letters) and verify zero pre-answer story leakage.
        await page.getByTestId('shelf-filter-bridge').click();
        await page.getByTestId('play-starter-pack-starter-forgotten-letters').click();
        await expect(page.getByTestId('storybook-stage')).toBeVisible();
        await expect(page.getByTestId('storybook-stage-unveiled-story')).toHaveCount(0);

        // 3. Solve Q1 (Spot & Fix: Yesterday the harbor office sended -> sent) -> live story unveiling.
        await page.getByTestId('spot-token-4').click();
        await page.getByTestId('spot-fix-options').getByRole('button', { name: 'sent', exact: true }).click();
        await expect(page.getByTestId('storybook-stage-unveiled-story')).toBeVisible();
        await expect(page.getByTestId('storybook-stage')).toHaveAttribute('data-illuminated', 'true');

        // 4. Tap an interactive highlighted word inside the unveiled story paragraph to open its offline word note.
        const firstWordTrigger = page.getByTestId('story-word-trigger').first();
        await expect(firstWordTrigger).toBeVisible();
        await firstWordTrigger.click();
        await expect(page.getByTestId('story-word-note')).toBeVisible();
        await expectNoHorizontalOverflow(page);
        await expectNoSeriousAxeViolations(page, 'Light-theme live unveiled story with interactive Word Note open');
        await page.getByTestId('story-word-note-close').click();
        await expect(page.getByTestId('story-word-note')).toHaveCount(0);

        // 4b. Living Tome V6.2 · beat-by-beat story + phone story jump: Q1 of 10 over 5 pages is Beat 1 of Page 1, so the
        //     page unveils progressively with a calm continuation cue instead of repeating a full page, and the
        //     phone-only control inside the green drawer scrolls the lit story back to the top of the 390px viewport
        //     (the drawer's own scroll had pushed it off-screen).
        const storyPage = page.getByTestId('storybook-stage-unveiled-story');
        await expect(storyPage).toHaveAttribute('data-beat', '1/2');
        await expect(page.getByTestId('storybook-stage-beat-cue')).toContainText('Part 1 of 2');
        const storyJump = page.getByTestId('feedback-jump-to-story');
        await expect(storyJump).toBeVisible();
        await expect(storyJump).toContainText('Read the lit story page');
        await expect(storyJump).not.toContainText(/[\u3400-\u9FFF]/);
        // Reading the drawer on a phone means the lit story has scrolled off the top of the screen …
        await storyJump.evaluate((button) => button.scrollIntoView({ block: 'center' }));
        await expect(storyPage).not.toBeInViewport();
        // … and one calm tap brings it back to the top of the viewport (smooth scroll; instant under reduced motion).
        await storyJump.click();
        await expect.poll(async () => {
            const y = (await storyPage.boundingBox())?.y ?? -1;
            return y >= 0 && y <= 60;
        }, { message: 'the lit story page lands at the top of the 390px viewport after the jump' }).toBe(true);
        await expectNoHorizontalOverflow(page);

        // 5. Return to the desk and verify whole-book illumination updated (1/30) and Read My Tome unlocked.
        await page.goto('/demo');
        await expect(page.getByTestId('continue-tome-book-progress')).toContainText('1/30');
        await page.getByTestId('shelf-filter-bridge').click();
        await expect(page.getByTestId('shelf-progress-starter-forgotten-letters')).toContainText('1/5 lit');
        await page.getByTestId('read-tome-starter-forgotten-letters').click();

        // 6. Inside Read My Tome modal, inscribe Page 6: verify Word Sparks, PII refusal, and private save.
        await expect(page.getByTestId('tome-reader-modal')).toBeVisible();
        await expect(page.getByTestId('my-story-page-card')).toBeVisible();
        await page.getByTestId('my-page-toggle').click();
        const textarea = page.getByTestId('my-page-textarea');
        await textarea.fill('Contact me at child@example.com for the lost letter.');
        await page.getByTestId('my-page-save').click();
        await expect(page.getByTestId('my-page-error')).toBeVisible();

        await textarea.fill('');
        const firstSpark = page.locator('[data-testid^="my-page-spark-"]').first();
        await firstSpark.click();
        const sparkSeed = await textarea.inputValue();
        await textarea.fill(`Yesterday Clara ${sparkSeed.trim()} beside the brass mailbox.`);
        await page.getByTestId('my-page-save').click();
        await expect(page.getByTestId('my-page-inscribed')).toContainText('brass mailbox');
        await expect(page.getByTestId('my-page-sparks-woven')).toBeVisible();
        await expectNoHorizontalOverflow(page);
        await expectNoSeriousAxeViolations(page, 'Read My Tome modal with inscribed Page 6');
        await page.getByTestId('tome-reader-close').click();
        await expect(page.getByTestId('tome-reader-modal')).toHaveCount(0);

        // 7. Desk immediately reflects the inscribed Page 6 badge.
        await expect(page.getByTestId('continue-tome-my-pages')).toContainText('1 personal page');
        await expect(page.getByTestId('shelf-mypage-starter-forgotten-letters')).toBeVisible();

        // 8. Switch to Owl Seat: strict anonymous seat isolation hides Default Desk's lit pages & Page 6.
        await page.getByTestId('seat-switcher-trigger').click();
        await expect(page.getByTestId('seat-switcher-dialog')).toBeVisible();
        await page.getByTestId('select-seat-seat-owl').click();
        await expect(page.getByTestId('seat-switcher-dialog')).toHaveCount(0);

        await expect(page.getByTestId('continue-tome-book-progress')).toContainText('0/30');
        await expect(page.getByTestId('continue-tome-my-pages')).toHaveCount(0);

        // 9. Switch back to Default Desk: progress and Page 6 return intact.
        await page.getByTestId('seat-switcher-trigger').click();
        await expect(page.getByTestId('seat-switcher-dialog')).toBeVisible();
        await page.getByTestId('select-seat-seat-default').click();
        await expect(page.getByTestId('seat-switcher-dialog')).toHaveCount(0);

        await expect(page.getByTestId('continue-tome-book-progress')).toContainText('1/30');
        await expect(page.getByTestId('continue-tome-my-pages')).toContainText('1 personal page');

        expect(aiRequests).toEqual([]);
        expect(pageErrors).toEqual([]);
    });

    test('Flow 2: dark-theme desk opens fixed-light Guardian Dashboard and expands 2-Minute Coaching Ideas cleanly', async ({ page }) => {
        const aiRequests: string[] = [];
        const pageErrors: string[] = [];
        await blockAiRequests(page, aiRequests);
        page.on('pageerror', (err) => pageErrors.push(err.message));

        await page.addInitScript(() => {
            localStorage.setItem('word-quest-settings', JSON.stringify({
                state: {
                    apiKey: '',
                    apiProvider: 'deepseek',
                    model: 'deepseek-v4-flash',
                    language: 'en',
                    theme: 'dark',
                    soundEnabled: false,
                    ttsEnabled: false,
                    learnerFocusMode: false,
                    readingComfortMode: false
                },
                version: 1
            }));
        });

        await page.goto('/demo');
        await expect(page.getByTestId('continue-tome-card')).toBeVisible();
        await page.getByRole('button', { name: /Guardian Dashboard/i }).click();

        const coachingCard = page.getByTestId('coaching-ideas');
        await expect(coachingCard).toBeVisible();
        await expect(coachingCard).toHaveAttribute('data-expanded', 'false');

        await page.getByTestId('coaching-ideas-toggle').click();
        await expect(coachingCard).toHaveAttribute('data-expanded', 'true');
        await expect(page.getByTestId('coaching-ideas-panel')).toBeVisible();
        await expect(page.getByTestId('coaching-ideas-evidence-note')).toContainText('no AI');

        await expectNoHorizontalOverflow(page);
        await expectNoSeriousAxeViolations(page, 'Guardian Dashboard with expanded 2-Minute Coaching Ideas over dark host');
        expect(aiRequests).toEqual([]);
        expect(pageErrors).toEqual([]);
    });
});
