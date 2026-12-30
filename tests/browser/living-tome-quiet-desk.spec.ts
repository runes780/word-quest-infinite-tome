import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from 'playwright/test';

/**
 * True Quiet Kid Focus Desk & "My Living Tome Anthology" (Living Tome V6, 390px phone, zero AI).
 *
 *  - Flow 1 (light): a learner with two lit pages and an inscribed Page 6 sees the anthology button on the
 *    full desk (where the Daily Flame still is); one tap of Kid Focus Mode removes the streak / XP counter and
 *    folds the plan to its quiet invitation while the expedition stays; the desk keeps its calm order; the
 *    anthology opens as a modal dialog with the lit pages and the Page 6 quote (never a fogged page); and
 *    "Print My Storybook Keepsake" opens a print view that holds the book and the local-only notice and
 *    nothing else. Every screen passes a whole-page WCAG 2.1/2.2 AA axe scan and a no-overflow check.
 *  - Flow 2 (dark): the quiet desk and the anthology pass the same gates on the dark theme.
 *
 * All learner records below are synthetic and seeded straight into the local IndexedDB / localStorage of a
 * cold-started profile; nothing resembles a real student.
 */

const AI_HOST_REGEX = /openrouter\.ai|api\.deepseek\.com|api\.openai\.com|anthropic\.com|generativelanguage\.googleapis|googleapis\.com\/.*\bai\b/i;
const HOUR_MS = 60 * 60 * 1000;
const GOLDEN_PACK_ID = 'golden-lost-clockwork-library';
const PAGE6_TEXT = 'Yesterday the owl flew to the garden and found a golden key.';
const PRIVACY_NOTICE = 'Personal local storybook keepsake — no student name, no scores, never uploaded';
/** The first page of Chapter 1 that stays under mist when only two pages are lit. */
const STILL_FOGGED_PAGE_TEXT = 'Last night Leo saw a glowing owl near the brass shelves';
const SHAME_FREE = /wrong|fail|locked|punish/i;

type IndexedRow = Record<string, unknown>;

/** Two independent, correct practice answers an hour ago: the first two story pages of Chapter 1 light up. */
function litPagesEvents(now: number): IndexedRow[] {
    return [
        { itemFamilyId: 'family_past_regular_visited', contextId: 'golden_past_visited_context_1', skillTag: 'past_tense:regular_ed', sourceContextSpan: 'Yesterday Mia visited the clockwork library.' },
        { itemFamilyId: 'family_past_regular_played', contextId: 'golden_past_played_context_1', skillTag: 'past_tense:regular_played', sourceContextSpan: 'Leo played chess with Ava.' }
    ].map((item, index) => ({
        eventType: 'answer',
        source: 'battle',
        timestamp: now - (2 - index) * HOUR_MS,
        result: 'correct',
        skillTag: item.skillTag,
        learningObjectiveId: 'past_tense_basic',
        objectiveConfidence: 1,
        objectiveCatalogVersion: 2,
        objectiveClassificationStatus: 'canonical',
        evidenceContractVersion: 1,
        itemFamilyId: item.itemFamilyId,
        contextId: item.contextId,
        assessmentRole: 'practice',
        reviewerStatus: 'system-reviewed',
        evidenceStrength: 'independent',
        attemptKind: 'practice',
        supportLevel: 1,
        mode: 'choice',
        hintUsed: false,
        latencyMs: 6400,
        sourceContextSpan: item.sourceContextSpan
    }));
}

// ---------------------------------------------------------------------------
// Harness helpers (same conventions as pedagogy-mastery-v3.spec.ts)
// ---------------------------------------------------------------------------

async function coldStartMobile(page: Page, options: { width?: number; theme?: 'light' | 'dark'; page6?: boolean } = {}) {
    const { width = 390, theme = 'light', page6 = true } = options;
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(({ settingsTheme, withPage6, page6Text }) => {
        localStorage.setItem('word-quest-settings', JSON.stringify({
            state: {
                apiKey: '',
                apiProvider: 'deepseek',
                model: 'deepseek-v4-flash',
                language: 'en',
                theme: settingsTheme,
                soundEnabled: false,
                ttsEnabled: false,
                learnerFocusMode: false,
                readingComfortMode: false
            },
            version: 1
        }));
        // The learner's own Page 6 for Chapter 1, on the default seat (synthetic). Only when a flow wants it.
        if (withPage6) {
            localStorage.setItem('word-quest-tome-my-pages', JSON.stringify({
                'golden-lost-clockwork-library': { packId: 'golden-lost-clockwork-library', text: page6Text, updatedAt: Date.now() }
            }));
        } else {
            localStorage.removeItem('word-quest-tome-my-pages');
        }
    }, { settingsTheme: theme, withPage6: page6, page6Text: PAGE6_TEXT });
    const aiRequests: string[] = [];
    const pageErrors: string[] = [];
    page.on('request', (request) => {
        if (AI_HOST_REGEX.test(request.url())) aiRequests.push(request.url());
    });
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.route(AI_HOST_REGEX, (route) => route.abort());
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/demo');
    await expect(page.getByTestId('continue-tome-card')).toBeVisible();
    return { aiRequests, pageErrors };
}

/** Lets framer-motion opacity entrances finish before a scan (reduced motion does not disable them). */
async function settle(page: Page) {
    await page.waitForTimeout(700);
}

/**
 * Full-page automated accessibility gate: every serious and critical WCAG 2.1 / 2.2 violation
 * on the whole page (dialogs included) fails the run.
 */
async function expectNoSeriousAxeViolations(page: Page, label: string) {
    await settle(page);
    const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
    const serious: string[] = [];
    for (const violation of results.violations) {
        if (violation.impact !== 'serious' && violation.impact !== 'critical') continue;
        for (const node of violation.nodes) {
            serious.push(`${violation.id} (${violation.impact}): ${node.target.join(' ')}`);
        }
    }
    expect(serious, label).toEqual([]);
}

async function expectNoHorizontalOverflow(page: Page) {
    await expect.poll(() => page.evaluate(() =>
        document.documentElement.scrollWidth <= document.documentElement.clientWidth
    )).toBe(true);
    // A dialog is laid out on top of the page: its own box must never stick out of a 390px phone either.
    const dialogOverflow = await page.evaluate(() => {
        const dialog = document.querySelector('[role="dialog"]') as HTMLElement | null;
        if (!dialog) return false;
        const box = dialog.getBoundingClientRect();
        return box.left < -1 || box.right > document.documentElement.clientWidth + 1 || dialog.scrollWidth > dialog.clientWidth + 1;
    });
    expect(dialogOverflow, 'no horizontal overflow inside the open dialog').toBe(false);
}

async function expectTouchTargetsAtLeast44(page: Page, selector: string) {
    const visible = page.locator(selector).filter({ visible: true });
    const count = await visible.count();
    expect(count, `${selector} should have at least one visible control`).toBeGreaterThan(0);
    for (let index = 0; index < count; index += 1) {
        const box = await visible.nth(index).boundingBox();
        expect(box?.height || 0, `${selector} #${index} height`).toBeGreaterThanOrEqual(44);
        expect(box?.width || 0, `${selector} #${index} width`).toBeGreaterThanOrEqual(44);
    }
}

/** Writes synthetic rows into one Dexie store of the already-created `WordQuestDB`. */
async function seedStore(page: Page, storeName: string, rows: IndexedRow[]) {
    await page.evaluate(({ store, entries }) => new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('WordQuestDB');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            const db = request.result;
            const transaction = db.transaction(store, 'readwrite');
            transaction.objectStore(store).clear();
            entries.forEach((entry) => transaction.objectStore(store).add(entry));
            transaction.oncomplete = () => { db.close(); resolve(); };
            transaction.onerror = () => { db.close(); reject(transaction.error); };
            transaction.onabort = () => { db.close(); reject(transaction.error); };
        };
    }), { store: storeName, entries: rows });
}

/** The `data-testid` of every direct child of the desk container that has one, top to bottom. */
async function deskChildTestIds(page: Page): Promise<string[]> {
    return page.evaluate(() => {
        const row = document.querySelector('[data-testid="offline-status-row"]') as HTMLElement;
        return Array.from((row.parentElement as HTMLElement).children)
            .map((child) => child.getAttribute('data-testid'))
            .filter((id): id is string => id !== null);
    });
}

/** A cold-started learner with two lit pages in Chapter 1 and their own Page 6 for it. */
async function startLearnerWithLitPages(page: Page, theme: 'light' | 'dark' = 'light') {
    const captured = await coldStartMobile(page, { theme });
    await seedStore(page, 'learningEvents', litPagesEvents(Date.now()));
    await page.goto('/demo');
    await expect(page.getByTestId('continue-tome-book-progress')).toContainText('2/30');
    return captured;
}

/** What the quiet Kid Focus desk must look like, in either theme. */
async function expectQuietKidFocusDesk(page: Page, label: string) {
    await expect(page.getByTestId('learner-focus-desk')).toBeVisible();
    await expect(page.getByTestId('learner-focus-toggle')).toHaveAttribute('aria-pressed', 'true');
    // The streak / XP counter is gone from the document, not merely faded.
    await expect(page.getByRole('region', { name: 'Flexible learning rhythm' })).toHaveCount(0);
    // The plan is only its quiet invitation: the name, one >= 44px expedition button, and nothing else.
    const quiet = page.getByTestId('practice-plan-quiet');
    await expect(quiet).toBeVisible();
    await expect(quiet).toContainText("Today's Learning Path");
    await expect(quiet.getByRole('button')).toHaveCount(1);
    const expedition = page.getByRole('button', { name: 'Start Evidence Expedition' });
    await expect(expedition).toBeVisible();
    await expectTouchTargetsAtLeast44(page, '[data-testid="start-evidence-expedition"]');
    await expect(page.getByRole('button', { name: 'Refresh practice plan' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'SRS Review' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Daily Challenge' })).toHaveCount(0);
    await expect(page.getByText(/Route choices change support and encounter type/)).toHaveCount(0);
    // Bookstore order: toggle, Continue card, anthology, expedition invitation, storybook shelf, Lumi, status row.
    expect(await deskChildTestIds(page)).toEqual([
        'learner-focus-bar',
        'continue-tome-card',
        'open-tome-anthology',
        'practice-plan-quiet',
        'pack-shortcuts',
        'learner-focus-desk',
        'offline-status-row'
    ]);
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, label);
}

/** The anthology dialog on the pages this learner has lit, with the same gates in either theme. */
async function expectAnthologyDialog(page: Page, label: string) {
    const dialog = page.getByRole('dialog', { name: 'My Living Tome Anthology' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('aria-modal', 'true');
    await expect(dialog).toHaveAttribute('data-export-private', 'true');
    await expect(dialog).toHaveAttribute('data-lit-pages', '2');
    await expect(page.getByTestId('tome-anthology-summary')).toHaveText('2 of 30 pages lit · 1 page of your own');
    await expect(page.getByTestId('tome-anthology-privacy')).toContainText(PRIVACY_NOTICE);

    // Chapter by chapter: the two lit pages with their lit illustrations and paragraphs, then the Page 6 quote.
    const chapter = page.getByTestId(`tome-anthology-chapter-${GOLDEN_PACK_ID}`);
    await expect(chapter).toBeVisible();
    await expect(page.getByTestId(`tome-anthology-chapter-progress-${GOLDEN_PACK_ID}`)).toHaveText('2 of 5 pages lit');
    await expect(page.getByTestId('tome-anthology-pageheading-' + GOLDEN_PACK_ID + '-1')).toHaveText('The Stuck Clock Gate');
    await expect(page.getByTestId('tome-anthology-pageheading-' + GOLDEN_PACK_ID + '-2')).toHaveText('The Brass Shelves');
    await expect(page.getByTestId(`tome-anthology-scene-${GOLDEN_PACK_ID}-2`)).toHaveAttribute('data-restored', 'true');
    await expect(page.getByTestId(`tome-anthology-paragraph-${GOLDEN_PACK_ID}-2`)).toContainText('Yesterday Mia visited the clockwork library');
    await expect(page.getByTestId(`tome-anthology-mypage-${GOLDEN_PACK_ID}`)).toContainText(PAGE6_TEXT);
    // Spoiler guard: the third page is still under mist and is nowhere in the dialog.
    await expect(dialog).not.toContainText(STILL_FOGGED_PAGE_TEXT);
    await expect(page.getByTestId(`tome-anthology-page-${GOLDEN_PACK_ID}-3`)).toHaveCount(0);
    // The book holds no control; Close and Print are the only buttons, and both are >= 44px.
    await expect(page.getByTestId('tome-anthology-book').locator('button, input, textarea, select, a')).toHaveCount(0);
    await expect(dialog.locator('button')).toHaveCount(2);
    await expectTouchTargetsAtLeast44(page, '[data-testid="tome-anthology-modal"] button');
    await expect(page.getByRole('button', { name: 'Print My Storybook Keepsake' })).toBeVisible();
    // Shame-free: no penalty vocabulary anywhere in the dialog, substrings included.
    const text = (await dialog.textContent()) ?? '';
    expect(text).not.toMatch(SHAME_FREE);
    expect(text).not.toMatch(/percentile|ability label|\bmastery\b|\bXP\b/i);
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, label);
    return dialog;
}

// ---------------------------------------------------------------------------

test.describe('True Quiet Kid Focus Desk & My Living Tome Anthology (390px, zero AI)', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('Flow 1 (light): the quiet desk, the whole-book anthology, and a clean printable keepsake', async ({ page }) => {
        test.setTimeout(120_000);
        const { aiRequests, pageErrors } = await startLearnerWithLitPages(page, 'light');

        // ---- Full desk: the Daily Flame is here, and so is the calm anthology button ----------------
        await expect(page.getByRole('region', { name: 'Flexible learning rhythm' })).toBeVisible();
        const open = page.getByTestId('open-tome-anthology');
        await expect(open).toBeVisible();
        await expect(open).toHaveAttribute('type', 'button');
        await expect(open).toHaveAttribute('aria-haspopup', 'dialog');
        await expect(open).toContainText('My Living Tome Anthology');
        await expect(open).toContainText('2 of 30 pages lit · 1 page of your own');
        await expectTouchTargetsAtLeast44(page, '[data-testid="open-tome-anthology"]');
        await expectNoHorizontalOverflow(page);
        await expectNoSeriousAxeViolations(page, 'full desk with the anthology button (light, 390px)');

        // ---- One tap: the truly quiet Kid Focus desk ------------------------------------------------
        await page.getByTestId('learner-focus-toggle').click();
        await expectQuietKidFocusDesk(page, 'quiet Kid Focus desk (light, 390px)');

        // ---- The anthology, on the quiet desk -------------------------------------------------------
        await page.getByTestId('open-tome-anthology').click();
        const dialog = await expectAnthologyDialog(page, 'My Living Tome Anthology dialog (light, 390px)');
        await expect(dialog).toBeFocused();

        // ---- Print My Storybook Keepsake: a print view with the book and the notice, and nothing else -------
        const [printPage] = await Promise.all([
            page.waitForEvent('popup'),
            page.getByTestId('print-tome-anthology').click()
        ]);
        await printPage.waitForLoadState('domcontentloaded');
        await expect.poll(async () => (await printPage.content()).length).toBeGreaterThan(500);
        const html = await printPage.content();
        await expect(printPage).toHaveTitle(/My Living Tome Anthology · Storybook Keepsake/);
        expect(html).toContain(PRIVACY_NOTICE);
        expect(html).toContain('My Living Tome Anthology');
        expect(html).toContain('Behind them, the tall clock gate is stuck, and its big hands do not move.');
        expect(html).toContain('Brass shelves lined the walls');
        expect(html).toContain(PAGE6_TEXT);
        expect(html).toContain('data-testid="tome-anthology-print-sheet"');
        expect(html).toContain('<svg');
        // Zero dialog chrome, zero controls, zero private nodes, zero spoilers, zero penalty vocabulary.
        expect(html).not.toContain('data-export-private');
        expect(html).not.toContain('<button');
        expect(html).not.toContain('<input');
        expect(html).not.toContain('tome-anthology-close');
        expect(html).not.toContain('print-tome-anthology');
        expect(html).not.toContain(STILL_FOGGED_PAGE_TEXT);
        // Shame-free and judgement-free: the sheet's own words, not the document's stylesheets.
        const sheetText = (await printPage.getByTestId('tome-anthology-print-sheet').textContent()) ?? '';
        expect(sheetText).toContain(PRIVACY_NOTICE);
        expect(sheetText).not.toMatch(SHAME_FREE);
        expect(sheetText).not.toMatch(/percentile|ability label|\bmastery\b|\bXP\b/i);
        await printPage.close();

        // The sheet existed only for that print call; the dialog is untouched and still the quiet desk's.
        await expect(page.getByTestId('tome-anthology-print-sheet')).toHaveCount(0);
        await expect(dialog).toBeVisible();
        await expect(page.getByTestId('learner-focus-desk')).toHaveCount(1);

        // ---- Escape closes it and hands focus straight back to its button --------------------------
        await page.keyboard.press('Escape');
        await expect(page.getByTestId('tome-anthology-modal')).toHaveCount(0);
        await expect(page.getByTestId('open-tome-anthology')).toBeFocused();
        await expect(page.getByTestId('learner-focus-desk')).toBeVisible();

        // Zero AI requests and no page error anywhere in the flow.
        expect(aiRequests).toEqual([]);
        expect(pageErrors).toEqual([]);
    });

    test('Flow 2 (dark): the quiet desk and the anthology hold the same WCAG AA and no-overflow gates', async ({ page }) => {
        test.setTimeout(120_000);
        const { aiRequests, pageErrors } = await startLearnerWithLitPages(page, 'dark');
        await expect(page.locator('html')).toHaveClass(/dark/);

        await page.getByTestId('learner-focus-toggle').click();
        await expectQuietKidFocusDesk(page, 'quiet Kid Focus desk (dark, 390px)');

        await page.getByTestId('open-tome-anthology').click();
        await expectAnthologyDialog(page, 'My Living Tome Anthology dialog (dark, 390px)');

        // Tab is trapped inside the dialog: it cycles between Close and Print and never leaves.
        await page.getByTestId('print-tome-anthology').focus();
        await page.keyboard.press('Tab');
        await expect(page.getByTestId('tome-anthology-close')).toBeFocused();
        await page.keyboard.press('Shift+Tab');
        await expect(page.getByTestId('print-tome-anthology')).toBeFocused();

        await page.keyboard.press('Escape');
        await expect(page.getByTestId('tome-anthology-modal')).toHaveCount(0);
        await expect(page.getByTestId('open-tome-anthology')).toBeFocused();
        await expectNoSeriousAxeViolations(page, 'quiet desk after closing the anthology (dark, 390px)');

        expect(aiRequests).toEqual([]);
        expect(pageErrors).toEqual([]);
    });

    test('Flow 3: a brand-new desk offers no anthology, and the quiet desk is exactly one tap away and back', async ({ page }) => {
        test.setTimeout(120_000);
        const { aiRequests } = await coldStartMobile(page, { theme: 'light', page6: false });
        // Fresh profile: no page lit, no Page 6, so there is nothing to show in an anthology yet.
        await expect(page.getByTestId('continue-tome-book-progress')).toContainText('0/30');
        await expect(page.getByTestId('continue-tome-my-pages')).toHaveCount(0);
        await expect(page.getByTestId('open-tome-anthology')).toHaveCount(0);

        // Kid Focus Mode is OFF by default, and the quiet desk appears and disappears on exactly one tap each way.
        await expect(page.getByTestId('learner-focus-toggle')).toHaveAttribute('aria-pressed', 'false');
        await expect(page.getByTestId('learner-focus-desk')).toHaveCount(0);
        await page.getByTestId('learner-focus-toggle').click();
        await expect(page.getByTestId('learner-focus-desk')).toBeVisible();
        await expect(page.getByTestId('practice-plan-quiet')).toBeVisible();
        await expect(page.getByRole('button', { name: 'Start Evidence Expedition' })).toBeVisible();
        await expect(page.getByRole('region', { name: 'Flexible learning rhythm' })).toHaveCount(0);
        await expect(page.getByTestId('open-tome-anthology')).toHaveCount(0);
        await page.getByTestId('learner-focus-toggle').click();
        await expect(page.getByTestId('learner-focus-desk')).toHaveCount(0);
        await expect(page.getByRole('region', { name: 'Flexible learning rhythm' })).toBeVisible();
        await expect(page.getByTestId('practice-plan-quiet')).toHaveCount(0);
        await expect(page.getByRole('button', { name: 'SRS Review' })).toBeVisible();

        expect(aiRequests).toEqual([]);
    });
});
