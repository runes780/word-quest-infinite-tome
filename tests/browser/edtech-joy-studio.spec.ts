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
 * Automated accessibility gate scoped to the surfaces this branch owns (new components, panels,
 * dialogs, drawers). Pre-existing contrast debt elsewhere on the legacy home screen and guardian
 * dashboard is tracked as a separate follow-up rather than silently widened or hidden here.
 */
const BRANCH_SURFACES = [
    '[data-testid="pack-shortcuts"]',
    '[data-testid="evidence-highlight"]',
    '[data-testid="spot-fix"]',
    '[data-testid="sentence-build"]',
    '[data-testid="listen-first"]',
    '[data-testid="tome-companion"]',
    '[role="status"][class*="rounded-2xl"]',
    '[data-testid="educator-tabs"]',
    '[data-testid="adult-three-questions"]',
    '[data-testid="educator-pack-studio"]',
    '[data-testid="classroom-summary"]',
    '[role="dialog"]'
].join(', ');

async function expectNoSeriousAxeViolations(page: Page, label: string) {
    const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
    const serious: string[] = [];
    for (const violation of results.violations) {
        if (violation.impact !== 'serious' && violation.impact !== 'critical') continue;
        for (const node of violation.nodes) {
            const inBranchSurface = await page.evaluate(({ surfaces, target }) => {
                const element = document.querySelector(target);
                return Boolean(element && element.closest(surfaces));
            }, { surfaces: BRANCH_SURFACES, target: node.target.join(' ') });
            if (inBranchSurface) serious.push(`${violation.id} (${violation.impact}): ${node.target.join(' ')}`);
        }
    }
    expect(serious, label).toEqual([]);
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

    // 1 · Evidence Highlight: find the proof sentence, then answer.
    await expectNoHorizontalOverflow(page);
    await expectTouchTargetsAtLeast44(page, '[data-testid^="evidence-segment-"]');
    await page.getByTestId('evidence-segment-1').click();
    await expect(page.getByTestId('evidence-choices')).toBeVisible();
    await page.getByRole('button', { name: 'It may rain soon.', exact: true }).click();
    await expectFeedbackDrawerThenContinue(page, /lit up the Fog-Clue/i);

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
    await expectNoSeriousAxeViolations(page, 'battle screen with a mechanic');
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
