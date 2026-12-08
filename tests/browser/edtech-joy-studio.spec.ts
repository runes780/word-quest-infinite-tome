import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from 'playwright/test';

/**
 * EdTech Joy Studio release flows (T14).
 *
 * Everything below runs against the production build with NO API key. The
 * synthetic pack and receipts carry sentinel strings on purpose: they must
 * never reach a classroom receipt or leave the device.
 */

const AI_HOST_REGEX = /openrouter\.ai|api\.deepseek\.com|api\.openai\.com|anthropic\.com|generativelanguage\.googleapis|googleapis\.com\/.*\bai\b/i;
const SENTINEL = 'SENTINEL_STUDENT_NAME';

const PACK_JSON = JSON.stringify({
    format: 'word-quest-unit-pack',
    version: 1,
    packId: 'e2e-storybook-pack',
    title: 'E2E Storybook Pack',
    description: `Synthetic pack for browser tests. Contains ${SENTINEL} on purpose so receipts can prove it never leaks.`,
    gradeBand: 'upper-primary',
    reviewerStatus: 'system-reviewed',
    createdAt: '2026-12-02T00:00:00.000Z',
    items: [
        {
            id: 'infer-rain-evidence',
            type: 'reading',
            question: 'Read: "Ava packed an umbrella. The sky above the library turned grey." What can you infer?',
            options: ['It may rain soon.', 'It is lunchtime.', 'The bag is empty.', 'The room is warm.'],
            correctIndex: 0,
            correctAnswer: 'It may rain soon.',
            explanation: `An umbrella and grey sky are clues that it may rain. (${SENTINEL})`,
            hint: 'Connect the umbrella and the grey sky.',
            skillTag: 'reading_inference:weather',
            difficulty: 'medium',
            questionMode: 'choice',
            learningObjectiveId: 'reading_inference',
            assessmentRole: 'practice',
            sourceContextSpan: 'Ava packed an umbrella. The sky turned grey.',
            itemFamilyId: 'family_inference_rain',
            contextId: 'e2e_infer_rain_context_1',
            interactionPayload: {
                kind: 'evidence-highlight',
                passageSegments: ['Ava packed an umbrella.', 'The sky above the library turned grey.', 'The bell rang at noon.'],
                evidenceIndices: [0, 1],
                scaffoldCandidateIndices: [0, 1, 2]
            }
        },
        {
            id: 'past-visited-spot-fix',
            type: 'grammar',
            question: 'Yesterday, Mia ___ (visit) the library. Choose the correct past-tense verb.',
            options: ['visited', 'visits', 'visit', 'visiting'],
            correctIndex: 0,
            correctAnswer: 'visited',
            explanation: 'Yesterday signals the past, so visited is correct.',
            hint: 'Find the past-time word first.',
            skillTag: 'past_tense:regular_ed',
            difficulty: 'medium',
            questionMode: 'typing',
            learningObjectiveId: 'past_tense_basic',
            assessmentRole: 'practice',
            sourceContextSpan: 'Yesterday, Mia visited the library.',
            itemFamilyId: 'family_past_regular_visited',
            contextId: 'e2e_past_visited_context_1',
            gremlinId: 'clock-thief',
            interactionPayload: {
                kind: 'spot-fix',
                tokens: ['Yesterday', 'Mia', 'visit', 'the', 'library', '.'],
                bugIndex: 2,
                correctFix: 'visited',
                fixOptions: ['visited', 'visits', 'visit', 'visiting'],
                clueIndex: 0,
                gremlinId: 'clock-thief'
            }
        },
        {
            id: 'present-walks-build',
            type: 'grammar',
            question: 'Choose the sentence that is built correctly.',
            options: ['Every morning Mia walks to the library.', 'Mia every morning walks to the library.', 'Every morning walks Mia to the library.', 'To the library every morning Mia walks.'],
            correctIndex: 0,
            correctAnswer: 'Every morning Mia walks to the library.',
            explanation: 'The time phrase comes first, then Mia, then walks.',
            hint: 'Begin with the time phrase, then the subject.',
            skillTag: 'present_simple:daily_routine',
            difficulty: 'medium',
            questionMode: 'typing',
            learningObjectiveId: 'present_simple',
            assessmentRole: 'practice',
            sourceContextSpan: 'Every morning, Mia walks to the library.',
            itemFamilyId: 'family_present_routine_third_person',
            contextId: 'e2e_present_walks_context_1',
            interactionPayload: {
                kind: 'sentence-build',
                tiles: ['library', 'Mia', 'morning', 'Every', 'walks', 'to', 'the', '.'],
                correctOrder: ['Every', 'morning', 'Mia', 'walks', 'to', 'the', 'library', '.']
            }
        },
        {
            id: 'prep-at-listen',
            type: 'grammar',
            question: 'The library opens ___ nine o’clock. Choose the preposition for the clock time.',
            options: ['at', 'in', 'on', 'under'],
            correctIndex: 0,
            correctAnswer: 'at',
            explanation: 'Use at before a clock time such as nine o’clock.',
            hint: 'Think about clock times.',
            skillTag: 'preposition_time:at',
            difficulty: 'medium',
            questionMode: 'choice',
            learningObjectiveId: 'preposition_place_time',
            assessmentRole: 'practice',
            sourceContextSpan: 'The library opens at nine o’clock.',
            itemFamilyId: 'family_preposition_clock_at',
            contextId: 'e2e_prep_at_context_1',
            interactionPayload: {
                kind: 'listen-first',
                spokenText: 'The library opens at nine o’clock.',
                transcriptHint: 'The library opens ___ nine o’clock.',
                hideTextByDefault: true
            }
        }
    ]
});

/** A second class receipt with a visible (>= 3 attempts) weak objective. */
const SECOND_RECEIPT_JSON = JSON.stringify({
    format: 'word-quest-classroom-receipt',
    version: 1,
    packId: null,
    dateBucket: '2026-12-02',
    totalAttempts: 3,
    hintUsedCount: 1,
    objectives: {
        past_tense_basic: { supported: 2, independent: 1, delayed: 0, transfer: 0, correct: 1, total: 3 }
    },
    causeTagCounts: { tense_confusion: 2 }
});

async function coldStartMobile(page: Page, width = 390) {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript(() => {
        localStorage.setItem('word-quest-settings', JSON.stringify({
            state: {
                apiKey: '',
                apiProvider: 'deepseek',
                model: 'deepseek-v4-flash',
                language: 'en',
                theme: 'light',
                soundEnabled: false,
                ttsEnabled: false
            },
            version: 1
        }));
    });
    const aiRequests: string[] = [];
    page.on('request', (request) => {
        if (AI_HOST_REGEX.test(request.url())) aiRequests.push(request.url());
    });
    await page.route(AI_HOST_REGEX, (route) => route.abort());
    await page.setViewportSize({ width, height: 812 });
    await page.goto('/demo');
    await expect(page.getByRole('heading', { name: 'Local practice is ready' })).toBeVisible();
    return aiRequests;
}

/**
 * Automated accessibility gate: a FULL-PAGE scan of the surface on screen for serious and
 * critical WCAG 2.1/2.2 violations. The gate used to be scoped to branch-owned selectors because
 * the legacy home chips (theme `--muted-foreground` on `bg-secondary`), the guardian header
 * (`text-slate-500`), and the Continue caption (`opacity-80`) carried contrast debt. Pedagogy V2 /
 * P08 paid that debt, so every scan now sees the whole page, including dialogs and toasts.
 */
async function expectNoSeriousAxeViolations(page: Page, label: string) {
    // Measure the settled screen: framer-motion opacity entrances are not disabled by reduced motion,
    // and a half-faded panel would be reported as a contrast failure that no learner ever sees.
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

/** Lets framer-motion opacity entrances finish (~0.6s) before a scan, with margin for slow CI machines. */
async function settle(page: Page) {
    await page.waitForTimeout(1200);
}

async function expectNoHorizontalOverflow(page: Page) {
    await expect.poll(() => page.evaluate(() =>
        document.documentElement.scrollWidth <= document.documentElement.clientWidth
    )).toBe(true);
}

async function expectTouchTargetsAtLeast44(page: Page, selector: string) {
    const targets = page.locator(selector);
    const visible = targets.filter({ visible: true });
    const count = await visible.count();
    expect(count).toBeGreaterThan(0);
    for (let index = 0; index < count; index += 1) {
        const box = await visible.nth(index).boundingBox();
        expect(box?.height || 0).toBeGreaterThanOrEqual(44);
        expect(box?.width || 0).toBeGreaterThanOrEqual(44);
    }
}

async function readLearningEvents(page: Page) {
    return page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open('WordQuestDB');
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        const rows = await new Promise<Array<Record<string, unknown>>>((resolve, reject) => {
            const request = db.transaction('learningEvents', 'readonly').objectStore('learningEvents').getAll();
            request.onsuccess = () => resolve(request.result as Array<Record<string, unknown>>);
            request.onerror = () => reject(request.error);
        });
        db.close();
        return rows;
    });
}

async function expectFeedbackDrawerThenContinue(page: Page, expectedLine: RegExp) {
    const drawer = page.getByRole('status').filter({ hasText: /Correct answer/i });
    await expect(drawer).toBeVisible();
    await expect(drawer).toContainText('Correct answer');
    await expect(page.getByTestId('companion-line')).toContainText('Lumi');
    await expect(page.getByTestId('companion-line')).toContainText(expectedLine);
    await expect(page.getByTestId('feedback-continue-caption')).toHaveText('Continue');
    const next = page.getByRole('button', { name: 'Next Level' });
    await expect(next).toBeInViewport();
    const box = await next.boundingBox();
    expect(box?.height || 0).toBeGreaterThanOrEqual(48);
    await next.click();
}

for (const width of [375, 390]) {
    test(`zero-key unit pack runs all four interactive mechanics on a ${width}px phone with no AI requests`, async ({ page }) => {
    test.setTimeout(90_000);
    const aiRequests = await coldStartMobile(page, width);
    await expectNoSeriousAxeViolations(page, 'home screen');

    await page.getByRole('button', { name: 'Import Unit Pack (.wqpack.json)' }).waitFor();
    await expectNoHorizontalOverflow(page);
    await page.getByTestId('pack-file-input').setInputFiles({
        name: 'lesson.wqpack.json',
        mimeType: 'application/json',
        buffer: Buffer.from(PACK_JSON)
    });

    // The import launches the session immediately, so the home notice is gone; the battle shows the pack's first item.
    await expect(page.getByTestId('evidence-highlight')).toBeVisible();
    await expect(page.getByTestId('evidence-segment-0')).toContainText('Ava packed an umbrella.');

    // A pack session restores a storybook: one calm HUD (chapter, live pages, no RPG chrome).
    const hud = page.getByTestId('storybook-pack-hud');
    await expect(hud).toBeVisible();
    await expect(hud).toHaveAccessibleName('Storybook restoration');
    await expect(page.getByTestId('storybook-pack-chapter')).toContainText('E2E Storybook Pack');
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 1 / 4');
    await expect(page.getByTestId('storybook-pack-reassurance')).toHaveText('A miss opens a repair round — no health or gold lost.');
    await expect(page.getByTestId('story-progress-bar')).toHaveAttribute('aria-valuenow', '0');
    await expect(page.getByRole('button', { name: /^Merchant:/ })).toHaveCount(0);
    await expect(page.getByText('Inventory Empty')).toHaveCount(0);
    await expect(page.getByText(/^SCORE/)).toHaveCount(0);

    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'battle screen with a mechanic (storybook pack HUD)');

    // 1 · Evidence Highlight: find the proof sentence, then answer.
    await expectNoHorizontalOverflow(page);
    await expectTouchTargetsAtLeast44(page, '[data-testid^="evidence-segment-"]');
    await page.getByTestId('evidence-segment-1').click();
    await expect(page.getByTestId('evidence-choices')).toBeVisible();
    await page.getByRole('button', { name: 'It may rain soon.', exact: true }).click();
    await expectFeedbackDrawerThenContinue(page, /lit up the Fog-Clue/i);
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 2 / 4');
    await expect(page.getByTestId('story-progress-bar')).toHaveAttribute('aria-valuenow', '1');

    // 2 · Spot & Fix: catch the Clock-Thief's missing -ed.
    await expect(page.getByTestId('spot-fix')).toBeVisible();
    await expectTouchTargetsAtLeast44(page, '[data-testid^="spot-token-"]');
    await page.getByTestId('spot-token-2').click();
    await expectTouchTargetsAtLeast44(page, '[data-testid^="spot-option-"]');
    await page.getByTestId('spot-option-visited').click();
    await expectFeedbackDrawerThenContinue(page, /lock the Clock-Thief out/i);

    // 3 · Sentence Builder: tap the tiles in order.
    await expect(page.getByTestId('sentence-build')).toBeVisible();
    await expectTouchTargetsAtLeast44(page, '[data-testid^="sentence-tile-"]');
    for (const tile of ['Every', 'morning', 'Mia', 'walks', 'to', 'the', 'library', '.']) {
        await page.getByTestId('sentence-build').getByRole('button', { name: tile, exact: true }).first().click();
    }
    await expectTouchTargetsAtLeast44(page, '[data-testid="sentence-submit"]');
    await page.getByTestId('sentence-submit').click();
    await expectFeedbackDrawerThenContinue(page, /kept the -s safe from the Echo-Skip/i);

    // 4 · Listen First: listen, reveal the text clue (recorded as a hint), answer.
    await expect(page.getByTestId('listen-first')).toBeVisible();
    await expectTouchTargetsAtLeast44(page, '[data-testid="listen-play"]');
    await expectTouchTargetsAtLeast44(page, '[data-testid="listen-show-text"]');
    await page.getByTestId('listen-play').click();
    await page.getByTestId('listen-show-text').click();
    await expect(page.getByTestId('listen-transcript')).toContainText('nine o’clock');
    await page.getByRole('button', { name: 'at', exact: true }).click();
    await expectFeedbackDrawerThenContinue(page, /set the Signpost straight/i);

    await expectNoHorizontalOverflow(page);
    await expect(page.getByRole('heading', { name: /MISSION/ })).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'mission report after a pack session');
    expect(aiRequests).toEqual([]);

    // Evidence persisted locally with real strength values; the text clue made the last answer supported.
    await expect.poll(async () => (await readLearningEvents(page)).filter((row) => row.eventType === 'answer').length).toBeGreaterThanOrEqual(4);
    const events = await readLearningEvents(page);
    const answers = events.filter((row) => row.eventType === 'answer');
    expect(answers.some((row) => row.evidenceStrength === 'independent')).toBe(true);
    expect(answers.some((row) => row.evidenceStrength === 'supported' && row.hintUsed === true)).toBe(true);
    expect(answers.every((row) => typeof row.learningObjectiveId === 'string')).toBe(true);
    expect(JSON.stringify(answers)).not.toMatch(/apiKey|openrouter|sk-/i);
    });
}

test('Story Codex seals, the Adult Three Questions card, and privacy-safe class receipts round-trip locally', async ({ page }) => {
    test.setTimeout(90_000);
    const aiRequests = await coldStartMobile(page);
    await page.getByTestId('pack-file-input').setInputFiles({
        name: 'lesson.wqpack.json',
        mimeType: 'application/json',
        buffer: Buffer.from(PACK_JSON)
    });
    await expect(page.getByTestId('evidence-highlight')).toBeVisible();

    // Answer the first (evidence-highlight) item independently, then leave the session.
    await page.getByTestId('evidence-segment-0').click();
    await page.getByRole('button', { name: 'It may rain soon.', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: /Correct answer/i })).toBeVisible();
    await expect.poll(async () => (await readLearningEvents(page)).filter((row) => row.eventType === 'answer').length).toBeGreaterThanOrEqual(1);

    await page.goto('/demo');

    // Story Codex: the practised objective shows a real seal tier (never a number to farm).
    await page.getByRole('button', { name: 'Open Story Codex' }).click();
    const codex = page.getByRole('dialog', { name: 'Story Codex' });
    await expect(codex).toBeVisible();
    await expect(page.getByTestId('codex-seal-reading_inference')).toHaveAttribute('data-tier', /^(bronze|silver|gold)$/);
    await expect(page.getByTestId('codex-pages')).toContainText('1 pages restored');
    await expectNoHorizontalOverflow(page);
    // The Anti-Gremlin Playbook is the bridge into P08 practice: it must itself pass the full-page gate.
    await page.getByTestId('codex-gremlin-toggle-fog-clue').click();
    await expect(page.getByTestId('codex-gremlin-playbook-fog-clue')).toBeVisible();
    await expect(page.getByTestId('codex-gremlin-practice-fog-clue')).toBeVisible();
    await expectTouchTargetsAtLeast44(page, '[data-testid="codex-gremlin-practice-fog-clue"]');
    await expectNoSeriousAxeViolations(page, 'story codex with an open playbook');
    await page.keyboard.press('Escape');
    await expect(codex).toHaveCount(0);

    // Educator dashboard: Adult Three Questions card on the Overview tab.
    await page.getByRole('button', { name: 'Open Guardian Dashboard' }).click();
    await expect(page.getByRole('heading', { name: 'Good morning, Guardian!' })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('adult-three-questions')).toBeVisible();
    await expect(page.getByTestId('adult-q1')).toContainText('1 independent correct answers');
    await expect(page.getByTestId('adult-q3-step')).toContainText(/Memory Echo|New Story Quest|Spend 10 minutes/);
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'guardian dashboard overview');

    await page.getByRole('tab', { name: 'Pack Studio' }).click();
    await expect(page.getByTestId('educator-pack-studio')).toBeVisible();
    await expect(page.getByTestId('studio-privacy')).toHaveAttribute('data-export-private', 'true');
    // P11: the built-in chapter pills sit under the source buttons; Chapter 1 (the Golden Pack) is pressed by default.
    await expect(page.getByTestId('studio-starter-golden-lost-clockwork-library')).toHaveAttribute('aria-pressed', 'true');
    await expectTouchTargetsAtLeast44(page, '[data-testid^="studio-starter-"]');
    await expectNoSeriousAxeViolations(page, 'pack studio');
    await expectNoHorizontalOverflow(page);

    // Class Heatmap: export this device's receipt after the mandatory privacy confirmation.
    await page.getByRole('tab', { name: 'Class Heatmap' }).click();
    await expect(page.getByTestId('classroom-summary')).toBeVisible();
    const exportButton = page.getByTestId('classroom-export-button');
    await expect(exportButton).toBeDisabled();
    await page.getByTestId('classroom-confirm').check();
    const downloadPromise = page.waitForEvent('download');
    await exportButton.click();
    const download = await downloadPromise;
    const downloadPath = await download.path();
    if (!downloadPath) throw new Error('Expected a downloaded receipt file.');
    const deviceReceipt = await readFile(downloadPath, 'utf-8');
    expect(download.suggestedFilename()).toMatch(/^classroom-receipt-\d{4}-\d{2}-\d{2}\.json$/);
    expect(deviceReceipt).toContain('"word-quest-classroom-receipt"');
    expect(deviceReceipt).not.toContain(SENTINEL);
    expect(Object.keys(JSON.parse(deviceReceipt)).sort()).toEqual([
        'causeTagCounts', 'dateBucket', 'format', 'hintUsedCount', 'objectives', 'packId', 'totalAttempts', 'version'
    ]);

    // Import the device receipt plus a second synthetic receipt: the weak objective becomes visible.
    await page.getByTestId('classroom-file-input').setInputFiles([
        { name: 'device.json', mimeType: 'application/json', buffer: Buffer.from(deviceReceipt) },
        { name: 'peer.json', mimeType: 'application/json', buffer: Buffer.from(SECOND_RECEIPT_JSON) }
    ]);
    await expect(page.getByTestId('classroom-loaded')).toHaveText('2 valid receipts loaded');
    await expect(page.getByRole('table')).toBeVisible();
    await expect(page.getByTestId('classroom-row-past_tense_basic')).toBeVisible();
    await expect(page.getByTestId('classroom-focus')).toContainText(/Next 5 minutes/);
    await expect(page.getByTestId('classroom-gremlin-clock-thief')).toContainText('Clock-Thief Gremlin');
    await expect(page.getByTestId('classroom-print')).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'class heatmap');
    await expect(page.locator('body')).not.toContainText(SENTINEL);

    expect(aiRequests).toEqual([]);
});

test('a wrong answer opens a repair round that reruns the same mechanic and is recorded honestly', async ({ page }) => {
    test.setTimeout(90_000);
    const aiRequests = await coldStartMobile(page);
    await page.getByTestId('pack-file-input').setInputFiles({
        name: 'lesson.wqpack.json',
        mimeType: 'application/json',
        buffer: Buffer.from(PACK_JSON)
    });
    await expect(page.getByTestId('evidence-highlight')).toBeVisible();

    // Evidence Highlight: a wrong choice is answered warmly and queues a same-pattern repair.
    await page.getByTestId('evidence-segment-0').click();
    await page.getByRole('button', { name: 'It is lunchtime.', exact: true }).click();
    const repairDrawer = page.getByRole('status').filter({ hasText: /Correct answer/i });
    await expect(repairDrawer).toContainText("Let's repair this page");
    await expect(page.getByTestId('companion-line')).toContainText('That Fog-Clue Gremlin is sneaky!');
    await expect(repairDrawer).toContainText(/same-pattern repair question has been added next/i);
    await expect(page.getByTestId('feedback-continue-caption')).toHaveText("Got it, let's fix the next one");
    await page.getByRole('button', { name: 'Next Level' }).click();

    // The repair round reruns the mechanic (not a text-only cloze) with the clue scaffold visible.
    await expect(page.getByTestId('evidence-highlight')).toBeVisible();
    await expect(page.getByTestId('evidence-candidate-0')).toBeVisible();
    await expect(page.getByTestId('battle-question-stem')).toHaveClass(/sr-only/);
    await page.getByTestId('evidence-segment-0').click();
    await page.getByRole('button', { name: 'It may rain soon.', exact: true }).click();
    await expectFeedbackDrawerThenContinue(page, /lit up the Fog-Clue/i);

    // Spot & Fix: catch the bug, choose the wrong fix, then repair it through the same tokens.
    await expect(page.getByTestId('spot-fix')).toBeVisible();
    await page.getByTestId('spot-token-2').click();
    await page.getByTestId('spot-option-visits').click();
    await expect(page.getByRole('status').filter({ hasText: /Correct answer/i })).toContainText("Let's repair this page");
    await expect(page.getByTestId('spot-your-fix')).toHaveText(/Your fix: visits/);
    await page.getByRole('button', { name: 'Next Level' }).click();

    await expect(page.getByTestId('spot-fix')).toBeVisible();
    await expect(page.getByTestId('spot-clue-0')).toBeVisible();
    await page.getByTestId('spot-token-2').click();
    await page.getByTestId('spot-option-visited').click();
    await expectFeedbackDrawerThenContinue(page, /lock the Clock-Thief out/i);

    expect(aiRequests).toEqual([]);
    await expect.poll(async () => (await readLearningEvents(page)).filter((row) => row.eventType === 'answer').length).toBeGreaterThanOrEqual(4);
    const answers = (await readLearningEvents(page)).filter((row) => row.eventType === 'answer');
    const repairs = answers.filter((row) => row.assessmentRole === 'immediate-repair');
    expect(repairs).toHaveLength(2);
    expect(repairs.every((row) => row.result === 'correct' && row.evidenceStrength === 'supported')).toBe(true);
    expect(repairs.every((row) => typeof row.learningObjectiveId === 'string')).toBe(true);
    const wrongAttempts = answers.filter((row) => row.result === 'wrong');
    expect(wrongAttempts).toHaveLength(2);
});

test('Kid Focus Mode folds the studio tools away in one tap and leaves a calm, accessible desk (P08)', async ({ page }) => {
    test.setTimeout(90_000);
    const aiRequests = await coldStartMobile(page);
    const composer = page.getByRole('group', { name: 'Learning material composer' });
    await composer.waitFor();
    const toggle = page.getByTestId('learner-focus-toggle');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect(toggle).toHaveText('Kid Focus Mode');
    await expectTouchTargetsAtLeast44(page, '[data-testid="learner-focus-toggle"]');

    await toggle.click();

    // One tap: the researcher/educator studio is gone from the document, not merely faded.
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await expect(toggle).toHaveText('Show All Studio Tools');
    await expect(composer).toHaveCount(0);
    await expect(page.getByPlaceholder('Paste text, screenshots, or notes here...')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Connect AI' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Start local quest' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Local practice is ready' })).toHaveCount(0);

    // The calm storybook desk: Lumi, the expedition, both pack entries, and the codex.
    await expect(page.getByTestId('learner-focus-desk')).toBeVisible();
    await expect(page.getByTestId('learner-focus-desk')).toContainText('Welcome to your reading desk.');
    await expect(page.getByTestId('learner-focus-desk').getByTestId('tome-companion')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start Evidence Expedition' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Import Unit Pack (.wqpack.json)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Play the Golden Storybook Pack' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Open Story Codex' })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'home screen in Kid Focus Mode');

    // One tap brings every studio tool back (persistence itself is covered by the settings-store tests:
    // this harness re-seeds storage through an init script on every navigation).
    await page.getByTestId('learner-focus-toggle').click();
    await expect(composer).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Local practice is ready' })).toBeVisible();
    await expect(page.getByTestId('learner-focus-desk')).toHaveCount(0);
    await expectNoSeriousAxeViolations(page, 'home screen after leaving Kid Focus Mode');
    expect(aiRequests).toEqual([]);
});

test('the Anti-Gremlin counter-attack launches a zero-AI pack session with the Storybook HUD and no RPG chrome (P08)', async ({ page }) => {
    test.setTimeout(90_000);
    const aiRequests = await coldStartMobile(page);
    await page.getByRole('button', { name: 'Open Story Codex' }).click();
    const codex = page.getByRole('dialog', { name: 'Story Codex' });
    await expect(codex).toBeVisible();
    await page.getByTestId('codex-gremlin-toggle-clock-thief').click();
    const practice = page.getByTestId('codex-gremlin-practice-clock-thief');
    await expect(practice).toHaveText('Practice beating this Gremlin');
    await expectNoSeriousAxeViolations(page, 'story codex with the Clock-Thief playbook open');

    await practice.click();

    // The playbook gives way to a real, targeted session that restores Golden Pack pages.
    await expect(codex).toHaveCount(0);
    const hud = page.getByTestId('storybook-pack-hud');
    await expect(hud).toBeVisible();
    await expect(hud).toHaveAccessibleName('Storybook restoration');
    await expect(page.getByTestId('storybook-pack-chapter')).toContainText('Lost Clockwork Library: Past Tense & Story Clues');
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 1 / 3');
    await expect(page.getByTestId('storybook-pack-reassurance')).toHaveText('A miss opens a repair round — no health or gold lost.');
    await expect(page.getByRole('button', { name: /^Merchant:/ })).toHaveCount(0);
    await expect(page.getByText('Inventory Empty')).toHaveCount(0);
    await expect(page.getByText(/^SCORE/)).toHaveCount(0);
    await expect(page.getByTestId('spot-fix')).toBeVisible();
    await expect(page.getByTestId('pack-notice')).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'storybook pack HUD on a Gremlin counter-attack');

    // A miss only opens a repair round: no health or gold exists on this HUD, and the session simply grows a page.
    await page.getByTestId('spot-token-2').click();
    await page.getByTestId('spot-option-visits').click();
    const repairDrawer = page.getByRole('status').filter({ hasText: /Correct answer/i });
    await expect(repairDrawer).toContainText("Let's repair this page");
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 1 / 4');
    await expect(page.getByTestId('storybook-pack-reassurance')).toHaveText('A miss opens a repair round — no health or gold lost.');
    await page.getByRole('button', { name: 'Next Level' }).click();
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 2 / 4');

    // Repair the page: it lights an amber repair spark on the live progress bar.
    await expect(page.getByTestId('spot-clue-0')).toBeVisible();
    await page.getByTestId('spot-token-2').click();
    await page.getByTestId('spot-option-visited').click();
    await expectFeedbackDrawerThenContinue(page, /lock the Clock-Thief out/i);
    await expect(page.getByTestId('story-page-1')).toHaveAttribute('data-state', 'repair');
    await expect(page.getByTestId('story-progress-repair')).toContainText('1 Repair spark');

    // Evidence stayed honest and local: a wrong attempt and a supported repair, no provider traffic.
    await expect.poll(async () => (await readLearningEvents(page)).filter((row) => row.eventType === 'answer').length).toBeGreaterThanOrEqual(2);
    const answers = (await readLearningEvents(page)).filter((row) => row.eventType === 'answer');
    expect(answers.some((row) => row.result === 'wrong' && row.learningObjectiveId === 'past_tense_basic')).toBe(true);
    expect(answers.some((row) => row.assessmentRole === 'immediate-repair' && row.evidenceStrength === 'supported')).toBe(true);
    expect(JSON.stringify(answers)).not.toMatch(/apiKey|openrouter|sk-/i);
    expect(aiRequests).toEqual([]);
});
