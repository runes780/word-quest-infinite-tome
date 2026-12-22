import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from 'playwright/test';

/**
 * Pedagogy & Mastery V3 — browser spec (Q01–Q12).
 *
 * Five real-browser flows lock the V3 waves against the production build, on a 390px phone,
 * with NO API key and zero provider traffic (the same conventions as `pedagogy-joy-v2.spec.ts`):
 *
 *   Flow 1 · A learner desk with a due 24-hour and a due 7-day Memory Echo (seeded as synthetic,
 *            reviewed, independent `learningEvents` in IndexedDB). The Memory Echo Ready card names
 *            both stages, one tap opens a zero-support `delayed-probe` sitting, each correct answer is
 *            persisted as `delayed-independent` evidence that advances objective mastery, the Story
 *            Codex turns Gold, and the echo is gone from the desk (Q01, Q03). The sitting restores two
 *            chapter pages, so the page Read-Along toolbar (0.75× Slow Story + Read-Aloud self-check)
 *            is checked on a tablet with no speech engine: the audio fails with zero penalty (Q06).
 *   Flow 2 · The untimed Daily Warm-Up & Memory Quest (Q04): no countdown anywhere, the manual Next
 *            button is the only way forward, a Memory Echo answered with no hint earns retention
 *            evidence, a hinted practice answer is honestly `supported`, and the summary closes cleanly.
 *   Flow 3 · The bilingual Gremlin Casebook (Q05): mistakes are grouped by their Misconception Gremlin
 *            with a bilingual strategy tip and the authored trap cue, never a junk "Option 1", and a
 *            Counter-Attack Practice launches a real zero-AI session.
 *   Flow 4 · Chapter 4 launches from the Storybook Shelf (Q02) and the Educator Pack Studio's
 *            Measurement Readiness Matrix shows the full 4-chapter library at 28 / 28 and re-counts
 *            live when a teacher toggles an item off (Q07).
 *   Flow 5 · The public `/project` showcase (Q10) at 390px in English and in 中文: V3 parity, the
 *            honest research boundary, full-page WCAG AA, and no horizontal overflow.
 *
 * Every screen named in a flow gets a full-page `@axe-core/playwright` scan (serious / critical
 * WCAG 2.1 / 2.2 violations fail the run) and a no-horizontal-overflow check. All learner records
 * are synthetic; nothing here is a claim about real-student learning.
 */

const AI_HOST_REGEX = /openrouter\.ai|api\.deepseek\.com|api\.openai\.com|anthropic\.com|generativelanguage\.googleapis|googleapis\.com\/.*\ai\b/i;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

// ---------------------------------------------------------------------------
// Synthetic learner evidence (IndexedDB seeds)
// ---------------------------------------------------------------------------

/** A raw Dexie row as this spec seeds or reads it (only the fields it asserts on are typed). */
type IndexedRow = Record<string, unknown>;

/**
 * Three synthetic, reviewed learning events that leave exactly two Memory Echoes due, both carried
 * by a same-family probe of Chapter 1 (so the sitting restores one chapter):
 *
 *   E1  practice, independent, 8 days ago     `past-visited-spot-fix`   (Basic Past Tense)
 *   E2  day-1 probe, correct, 7 days ago      `past-visited-day-1`      (closes the 24h echo)
 *   E3  practice, independent, 25 hours ago   `present-walks-spot-fix`  (Present Simple)
 *
 * `buildDueRetentionProbes` therefore schedules the 7-day echo of `family_past_regular_visited`
 * (a day overdue) and the 24-hour echo of `family_present_routine_third_person` (an hour overdue):
 * a returning learner, not a fresh one. Most overdue first, so the sitting serves
 * `past-visited-day-7` and then `present-walks-day-1`.
 */
function memoryEchoBaselineEvents(now: number): IndexedRow[] {
    return [
        {
            eventType: 'answer',
            source: 'battle',
            timestamp: now - 8 * DAY_MS,
            result: 'correct',
            skillTag: 'past_tense:regular_ed',
            learningObjectiveId: 'past_tense_basic',
            objectiveConfidence: 1,
            objectiveCatalogVersion: 2,
            objectiveClassificationStatus: 'canonical',
            evidenceContractVersion: 1,
            itemFamilyId: 'family_past_regular_visited',
            contextId: 'golden_past_visited_context_1',
            equivalenceGroup: 'equiv_past_regular_ed',
            assessmentRole: 'practice',
            reviewerStatus: 'system-reviewed',
            evidenceStrength: 'independent',
            attemptKind: 'practice',
            supportLevel: 1,
            mode: 'typing',
            hintUsed: false,
            latencyMs: 6400,
            sourceContextSpan: 'Yesterday, Mia visited the clockwork library.'
        },
        {
            eventType: 'answer',
            source: 'srs',
            timestamp: now - 7 * DAY_MS,
            result: 'correct',
            skillTag: 'past_tense:regular_ed',
            learningObjectiveId: 'past_tense_basic',
            objectiveConfidence: 1,
            objectiveCatalogVersion: 2,
            objectiveClassificationStatus: 'canonical',
            evidenceContractVersion: 1,
            itemFamilyId: 'family_past_regular_visited',
            contextId: 'golden_past_visited_context_4',
            equivalenceGroup: 'equiv_past_regular_ed',
            assessmentRole: 'delayed-probe',
            probeStage: 'day-1',
            reviewerStatus: 'system-reviewed',
            evidenceStrength: 'delayed-independent',
            attemptKind: 'review',
            supportLevel: 0,
            mode: 'choice',
            hintUsed: false,
            latencyMs: 5200,
            sourceContextSpan: 'Last Saturday, Leo visited the museum.'
        },
        {
            eventType: 'answer',
            source: 'battle',
            timestamp: now - 25 * HOUR_MS,
            result: 'correct',
            skillTag: 'present_tense:third_person_s',
            learningObjectiveId: 'present_simple',
            objectiveConfidence: 1,
            objectiveCatalogVersion: 2,
            objectiveClassificationStatus: 'canonical',
            evidenceContractVersion: 1,
            itemFamilyId: 'family_present_routine_third_person',
            contextId: 'golden_present_walks_context_1',
            equivalenceGroup: 'equiv_present_routine_s',
            assessmentRole: 'practice',
            reviewerStatus: 'system-reviewed',
            evidenceStrength: 'independent',
            attemptKind: 'practice',
            supportLevel: 1,
            mode: 'typing',
            hintUsed: false,
            latencyMs: 7100,
            sourceContextSpan: 'Every morning, Mia walks to the library.'
        }
    ];
}

/** Only the third baseline: one due 24-hour Memory Echo, exactly what the Daily Warm-Up should pick up. */
function dueDay1BaselineEvent(now: number): IndexedRow {
    return memoryEchoBaselineEvents(now)[2];
}

/**
 * Two synthetic mistakes for the Gremlin Casebook, one per Gremlin, newest first:
 *
 *   R2 (1 hour ago)  a reviewed Chapter 1 reading stem            -> Fog-Clue (by its reviewed item)
 *   R1 (2 hours ago) the reviewed `goed` trap of `past-went-spot-fix` -> Clock-Thief (by its reviewed item),
 *                    whose authored coaching for `goed` becomes the card's Trap cue
 *
 * Neither record carries a Gremlin id: the Casebook files them itself, from the reviewed library.
 */
function casebookMistakes(now: number): IndexedRow[] {
    return [
        {
            questionId: 9201,
            questionText: 'Read: "The clockwork owl perched on a brass branch. Its eyes were two small gears. At noon it hooted three times." Where did the clockwork owl perch?',
            wrongAnswer: 'on a bookshelf',
            correctAnswer: 'on a brass branch',
            explanation: 'The first sentence directly states the owl perched on a brass branch.',
            options: ['on a brass branch', 'on a bookshelf', 'by a window', 'under a ladder'],
            correctIndex: 0,
            type: 'reading',
            skillTag: 'reading_detail:location',
            timestamp: now - 1 * HOUR_MS
        },
        {
            questionId: 9202,
            questionText: 'Yesterday, Mia ___ (go) up the clock tower stairs. Choose the correct past-tense verb.',
            wrongAnswer: 'goed',
            correctAnswer: 'went',
            explanation: 'Yesterday signals the past. Go is a shape-shifting irregular verb, so its past form is went, never goed.',
            options: ['went', 'go', 'goes', 'goed'],
            correctIndex: 0,
            type: 'grammar',
            skillTag: 'past_tense:irregular_went',
            timestamp: now - 2 * HOUR_MS
        }
    ];
}

// ---------------------------------------------------------------------------
// Harness helpers (same conventions as pedagogy-joy-v2.spec.ts)
// ---------------------------------------------------------------------------

async function coldStartMobile(page: Page, options: { width?: number; theme?: 'light' | 'dark'; tts?: boolean; noSpeechEngine?: boolean } = {}) {
    const { width = 390, theme = 'light', tts = false, noSpeechEngine = false } = options;
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript((settings) => {
        localStorage.setItem('word-quest-settings', JSON.stringify({
            state: {
                apiKey: '',
                apiProvider: 'deepseek',
                model: 'deepseek-v4-flash',
                language: 'en',
                theme: settings.theme,
                soundEnabled: false,
                ttsEnabled: settings.tts
            },
            version: 1
        }));
    }, { theme, tts });
    if (noSpeechEngine) {
        // A classroom tablet with no speech engine at all: the Web Speech API is removed before any
        // app code runs, which is what a locked-down or older device looks like to the page.
        await page.addInitScript(() => {
            Object.defineProperty(window, 'speechSynthesis', { configurable: true, enumerable: true, get: () => undefined });
            Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, enumerable: true, get: () => undefined });
        });
    }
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

/** Lets framer-motion opacity entrances finish before a scan (reduced motion does not disable them). */
async function settle(page: Page) {
    await page.waitForTimeout(1000);
}

/**
 * Full-page automated accessibility gate: every serious and critical WCAG 2.1 / 2.2 violation
 * on the whole page (dialogs, drawers and toasts included) fails the run.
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

async function readStore(page: Page, storeName: string): Promise<IndexedRow[]> {
    return page.evaluate((store) => new Promise<Record<string, unknown>[]>((resolve, reject) => {
        const request = indexedDB.open('WordQuestDB');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            const db = request.result;
            const read = db.transaction(store, 'readonly').objectStore(store).getAll();
            read.onsuccess = () => { db.close(); resolve(read.result as Record<string, unknown>[]); };
            read.onerror = () => { db.close(); reject(read.error); };
        };
    }), storeName) as Promise<IndexedRow[]>;
}

/** Answer events in the order they were recorded (the table is keyed by an auto-incrementing id). */
async function readAnswerEvents(page: Page) {
    const rows = await readStore(page, 'learningEvents');
    return rows.filter((row) => row.eventType === 'answer');
}

async function waitForAnswerEventCount(page: Page, minimum: number) {
    await expect.poll(async () => (await readAnswerEvents(page)).length, { timeout: 10_000 }).toBeGreaterThanOrEqual(minimum);
}

const continueButton = (page: Page) => page.getByRole('button', { name: 'Next Level' });
const correctDrawer = (page: Page) => page.getByRole('status').filter({ hasText: /Correct answer/i });

/** The feedback drawer's green state, Lumi's line, then Continue. */
async function expectCorrectDrawerThenContinue(page: Page) {
    await expect(correctDrawer(page)).toBeVisible();
    await expect(correctDrawer(page)).toContainText('Correct answer');
    await expect(page.getByTestId('companion-line')).toContainText('Lumi');
    await expect(page.getByTestId('feedback-continue-caption')).toHaveText('Continue');
    await continueButton(page).click();
}

/**
 * Picks a plain choice option by its own text (before any Strategy Pouch tool is used, the choice grid
 * holds the only button with that exact name), and checks it is a >= 44px target.
 */
async function answerChoice(page: Page, answer: string) {
    await expect(page.getByTestId('battle-question-stem')).toBeVisible();
    const option = page.getByRole('button', { name: answer, exact: true });
    await expect(option).toBeEnabled();
    const box = await option.boundingBox();
    expect(box?.height || 0, `choice "${answer}" height`).toBeGreaterThanOrEqual(44);
    expect(box?.width || 0, `choice "${answer}" width`).toBeGreaterThanOrEqual(44);
    await option.click();
}

/** Answers a Spot & Fix item: tap the buggy token (this opens the fix options), then pick the fix by its own text. */
async function answerSpotFix(page: Page, bugTokenIndex: number, fix: string) {
    await expect(page.getByTestId('spot-fix')).toBeVisible();
    await page.getByTestId(`spot-token-${bugTokenIndex}`).click();
    await expect(page.getByTestId('spot-fix-options')).toBeVisible();
    await page.getByTestId(`spot-option-${fix}`).click();
}

/** The zero-penalty Storybook Pack HUD, with none of the legacy RPG chrome. */
async function expectStorybookPackHud(page: Page, chapterTitle: string | RegExp) {
    const hud = page.getByTestId('storybook-pack-hud');
    await expect(hud).toBeVisible();
    await expect(hud).toHaveAccessibleName('Storybook restoration');
    await expect(page.getByTestId('storybook-pack-chapter')).toContainText(chapterTitle);
    await expect(page.getByTestId('storybook-pack-reassurance')).toHaveText('A miss opens a repair round — no health or gold lost.');
    await expect(page.getByTestId('story-progress-bar')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Merchant:/ })).toHaveCount(0);
    await expect(page.getByText('Inventory Empty')).toHaveCount(0);
    await expect(page.getByText(/^SCORE/)).toHaveCount(0);
}

/** No timer anywhere: no `timer` role, no mm:ss / seconds countdown, and the calm copy says so in words. */
async function expectNoCountdown(page: Page, scope: ReturnType<Page['locator']>) {
    await expect(scope.getByRole('timer')).toHaveCount(0);
    await expect(scope.getByText(/\b\d{1,2}:\d{2}\b/)).toHaveCount(0);
    await expect(scope.getByText(/\b\d+\s*(s|sec|secs|seconds)\b.*\bleft\b|\btime(left| remaining| is running out)\b/i)).toHaveCount(0);
    await expect(scope.locator('[data-countdown], [data-timer], [data-testid*="countdown"], [data-testid*="timer"]')).toHaveCount(0);
}

// ---------------------------------------------------------------------------
// Flow 1
// ---------------------------------------------------------------------------

test('Flow 1 · Memory Echo Ready: two due echoes become delayed-independent evidence and Gold Seals, with zero API key; the restored page Read-Along falls back with zero penalty', async ({ page }) => {
    test.setTimeout(120_000);
    // Narration is ON for this flow so the story page offers its Read-Along toolbar, and the speech
    // engine is removed: the device cannot play audio, which must never cost the learner anything.
    const aiRequests = await coldStartMobile(page, { tts: true, noSpeechEngine: true });

    // ---- A returning learner: one 7-day and one 24-hour Memory Echo are due -----------------------
    const now = Date.now();
    await seedStore(page, 'learningEvents', memoryEchoBaselineEvents(now));
    await page.goto('/demo');
    const card = page.getByTestId('memory-echo-card');
    await expect(card).toBeVisible();
    await expect(card).toHaveAttribute('data-stage-day-1', 'true');
    await expect(card).toHaveAttribute('data-stage-day-7', 'true');
    await expect(card.getByRole('heading', { name: 'Memory Echo Ready' })).toBeVisible();
    await expect(page.getByTestId('memory-echo-count')).toHaveText('2 ready');
    await expect(page.getByTestId('memory-echo-stage-day-7')).toHaveText('7d');
    await expect(page.getByTestId('memory-echo-stage-day-1')).toHaveText('24h');
    const skills = page.getByTestId('memory-echo-skills');
    await expect(skills).toContainText('Basic Past Tense');
    await expect(skills).toContainText('基础过去时');
    await expect(skills).toContainText('Present Simple');
    await expect(skills).toContainText('一般现在时');
    await expect(card).toContainText('Zero-hint Memory Echoes of skills you already learned');
    await expect(card).toContainText('No AI request is made.');
    await expect(page.getByTestId('memory-echo-waiting')).toHaveCount(0);
    const launch = page.getByTestId('launch-memory-echo');
    await expect(launch).toHaveText('Start Memory Echo (2)');
    await expectTouchTargetsAtLeast44(page, '[data-testid="launch-memory-echo"]');
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'home screen with the Memory Echo Ready card');

    // ---- One tap: a zero-support `delayed-probe` sitting, most overdue (7-day) first -----------------
    await launch.click();
    await expect(card).toHaveCount(0);
    await expectStorybookPackHud(page, 'Lost Clockwork Library: Past Tense & Story Clues');
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 1 / 2');
    await expect(page.getByTestId('battle-question-stem')).toContainText('Two days ago, Ava');
    // A probe is a check of something already learned: no clue is showing and the pouch stays calmly shut.
    await expect(page.locator('[data-testid^="spot-clue-"]')).toHaveCount(0);
    await expect(page.getByTestId('strategy-pouch-toggle')).toHaveAttribute('aria-expanded', 'false');
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'Memory Echo sitting on its 7-day probe');
    await answerChoice(page, 'visited');
    await expectCorrectDrawerThenContinue(page);

    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 2 / 2');
    await expect(page.getByTestId('battle-question-stem')).toContainText('Every afternoon, Leo');
    await answerChoice(page, 'walks');
    await expectCorrectDrawerThenContinue(page);
    await expect(page.getByRole('heading', { name: /MISSION/ })).toBeVisible();

    // ---- Persisted evidence: both echoes are `delayed-independent`, and mastery advanced ----------------
    await waitForAnswerEventCount(page, 5);
    const answers = await readAnswerEvents(page);
    expect(answers).toHaveLength(5);
    const echoes = answers.slice(3);
    expect(echoes.every((row) => row.source === 'srs' && row.result === 'correct')).toBe(true);
    expect(echoes.map((row) => row.assessmentRole)).toEqual(['delayed-probe', 'delayed-probe']);
    expect(echoes.map((row) => row.probeStage)).toEqual(['day-7', 'day-1']);
    expect(echoes.map((row) => row.evidenceStrength)).toEqual(['delayed-independent', 'delayed-independent']);
    expect(echoes.map((row) => row.hintUsed)).toEqual([false, false]);
    expect(echoes.map((row) => row.supportLevel)).toEqual([0, 0]);
    // The original learning contexts are never re-served: each echo ran in its probe's own fresh context.
    expect(echoes.map((row) => row.contextId)).toEqual(['golden_past_visited_context_5', 'golden_present_walks_context_4']);
    expect(echoes.map((row) => row.learningObjectiveId)).toEqual(['past_tense_basic', 'present_simple']);
    expect(echoes.map((row) => row.reviewerStatus)).toEqual(['system-reviewed', 'system-reviewed']);
    expect(echoes.every((row) => row.strategyUsed === undefined)).toBe(true);
    expect(JSON.stringify(answers)).not.toMatch(/apiKey|openrouter|sk-/i);

    const mastery = await readStore(page, 'objectiveMastery');
    const retained = (objectiveId: string) => {
        const record = mastery.find((row) => row.objectiveId === objectiveId);
        expect(record, `objective mastery for ${objectiveId}`).toBeTruthy();
        return record!;
    };
    expect(Number(retained('past_tense_basic').delayedProbeCorrect)).toBeGreaterThanOrEqual(1);
    expect(Number(retained('present_simple').delayedProbeCorrect)).toBeGreaterThanOrEqual(1);

    // ---- The sitting restored two chapter pages: Read-Along toolbar on a device with no speech engine ------
    const chapterCard = page.getByTestId('story-chapter-card');
    await expect(chapterCard).toBeVisible();
    await expect(chapterCard).toHaveAttribute('data-restored-pages', '2');
    await expect(page.getByTestId('story-chapter-progress')).toContainText('2');
    await expect(page.locator('[data-testid^="story-page-tab-"][data-restored="true"]')).toHaveCount(2);
    const readAlong = page.getByTestId('story-read-along-button');
    const speedToggle = page.getByTestId('story-speed-toggle');
    const readAloudCheck = page.getByTestId('story-read-aloud-check');
    await expect(readAlong).toBeEnabled();
    await expect(readAlong).toHaveText('Read Page Along');
    await expect(speedToggle).toHaveAttribute('aria-pressed', 'false');
    await expect(speedToggle).toHaveText('1× Normal');
    await expectTouchTargetsAtLeast44(page, '[data-testid="story-read-along-button"], [data-testid="story-speed-toggle"], [data-testid="story-read-aloud-check"], [data-testid="story-chapter-toggle-zh"]');

    // Zero-penalty fallback: the engine is missing, so the page says so in words and stays fully readable.
    await readAlong.click();
    await expect(readAlong).toBeDisabled();
    await expect(readAlong).toHaveAttribute('data-read-along-status', 'unsupported');
    const audioNote = page.getByTestId('story-audio-note');
    await expect(audioNote).toBeVisible();
    await expect(audioNote).toHaveAttribute('data-fallback-reason', 'unsupported');
    await expect(audioNote).toContainText('Audio is not available on this device');
    await expect(audioNote).toContainText('Nothing is lost.');

    // 0.75× Slow Story is a reading aid that leaves its state on the card; nothing is scored or stored.
    await speedToggle.click();
    await expect(speedToggle).toHaveAttribute('aria-pressed', 'true');
    await expect(speedToggle).toHaveText('0.75× Slow Story');
    await expect(chapterCard).toHaveAttribute('data-read-speed', 'slow');

    // The Read-Aloud self-check is a learner's own tick, per restored page, with a count in words.
    await expect(readAloudCheck).toHaveAttribute('aria-pressed', 'false');
    await readAloudCheck.click();
    await expect(readAloudCheck).toHaveAttribute('aria-pressed', 'true');
    await expect(readAloudCheck).toHaveText('Read Aloud ✓');
    await expect(page.getByTestId('story-read-aloud-progress')).toHaveText('Read aloud: 1/2 pages');
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'mission report with the restored chapter and its Read-Along toolbar');

    // ---- The Gold Seals: genuine delayed evidence, on both echoed objectives, and the desk is quiet again --
    await page.goto('/demo');
    await expect(page.getByTestId('launch-memory-echo')).toHaveCount(0);
    await expect(page.getByTestId('memory-echo-card')).toHaveCount(0);
    await page.getByRole('button', { name: 'Open Story Codex' }).click();
    await expect(page.getByRole('dialog', { name: 'Story Codex' })).toBeVisible();
    await expect(page.getByTestId('codex-seal-past_tense_basic')).toHaveAttribute('data-tier', 'gold');
    await expect(page.getByTestId('codex-seal-present_simple')).toHaveAttribute('data-tier', 'gold');
    // Untouched objectives stay locked: seals are never handed out for showing up.
    await expect(page.getByTestId('codex-seal-reading_inference')).toHaveAttribute('data-tier', 'locked');
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'story codex with two Gold seals');

    expect(aiRequests).toEqual([]);
});

// ---------------------------------------------------------------------------
// Flow 2
// ---------------------------------------------------------------------------

test('Flow 2 · Untimed Daily Warm-Up & Memory Quest: no countdown, manual Next only, an unhinted Memory Echo earns retention evidence, and a hinted answer stays supported', async ({ page }) => {
    test.setTimeout(120_000);
    const aiRequests = await coldStartMobile(page);
    await seedStore(page, 'learningEvents', [dueDay1BaselineEvent(Date.now())]);
    await page.goto('/demo');
    await expect(page.getByTestId('launch-memory-echo')).toHaveText('Start Memory Echo (1)');

    // ---- Open from the desk: the intro promises "Untimed" and nothing on screen is counting down ----------
    await page.getByRole('button', { name: 'Daily Challenge', exact: true }).click();
    const dialog = page.getByTestId('daily-warmup-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveRole('dialog');
    await expect(dialog).toHaveAccessibleName('Daily Warm-Up & Memory Quest');
    await expect(dialog).toHaveAttribute('data-reduced-motion', 'true');
    await expect(page.getByRole('heading', { name: 'Warm up at your own pace' })).toBeVisible();
    await expect(dialog).toContainText('There is no timer and no penalty for taking your time.');
    await expect(dialog.getByText('Untimed', { exact: true })).toBeVisible();
    await expect(dialog.getByText('6 questions', { exact: true })).toBeVisible();
    await expect(page.getByTestId('daily-intro-echo-note')).toContainText('Includes 1 no-hint Memory Echo check');
    await expectNoCountdown(page, dialog);
    await expectTouchTargetsAtLeast44(page, '[data-testid="daily-start-button"], [data-testid="daily-exit-button"]');
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'Daily Warm-Up intro');

    // ---- Play: the only way forward is the learner's own Next ------------------------------------------
    await page.getByTestId('daily-start-button').click();
    await expect(page.getByTestId('daily-progress')).toHaveText('Question 1 of 6');
    await expect(page.getByTestId('daily-progress')).toBeFocused();
    await expectNoCountdown(page, dialog);

    // Item 1 is the due 24-hour Memory Echo: no hint is offered, and a correct answer is retention evidence.
    await expect(dialog.getByText('Memory Echo · Independent Check')).toBeVisible();
    await expect(dialog.getByText('24-hour check · Gold Seal check · No hints')).toBeVisible();
    await expect(page.getByTestId('daily-hint-button')).toHaveCount(0);
    await expect(dialog.getByRole('heading', { level: 4 })).toContainText('Every afternoon, Leo');
    await expectTouchTargetsAtLeast44(page, '[data-testid^="daily-option-"]');
    await dialog.getByRole('button', { name: 'walks', exact: true }).click();
    await expect(page.getByTestId('daily-feedback')).toBeVisible();
    await expect(page.getByTestId('daily-feedback')).toContainText('Correct!');
    await expect(page.getByTestId('daily-echo-earned')).toContainText('Retention evidence earned toward a Gold Seal for Present Simple.');
    await expect(page.getByTestId('daily-next-button')).toBeFocused();
    await expect(page.getByTestId('daily-next-button')).toHaveText('Next Question');
    await expectNoCountdown(page, dialog);
    // Nothing auto-advances: a second later the same question is still on screen until Next is tapped.
    await page.waitForTimeout(1500);
    await expect(page.getByTestId('daily-progress')).toHaveText('Question 1 of 6');
    await expect(page.getByTestId('daily-feedback')).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'Daily Warm-Up after a correct Memory Echo answer');
    await page.getByTestId('daily-next-button').click();
    await expect(page.getByTestId('daily-progress')).toHaveText('Question 2 of 6');
    await expect(page.getByTestId('daily-feedback')).toHaveCount(0);

    // Item 2 is practice: the hint is optional and honest, and still nothing counts down.
    await expect(dialog.getByText('Warm-Up Practice', { exact: true })).toBeVisible();
    const hintButton = page.getByTestId('daily-hint-button');
    await expect(hintButton).toHaveAttribute('aria-expanded', 'false');
    await hintButton.click();
    await expect(hintButton).toHaveAttribute('aria-expanded', 'true');
    await expect(dialog.getByRole('note', { name: 'Hint' })).toBeVisible();
    await expectTouchTargetsAtLeast44(page, '[data-testid="daily-hint-button"], [data-testid="daily-option-"]');
    await page.getByTestId('daily-option-0').click();
    await expect(page.getByTestId('daily-feedback')).toBeVisible();
    await expect(page.getByTestId('daily-feedback')).toContainText('Recorded as supported practice because a hint was used.');
    await expect(page.getByTestId('daily-echo-earned')).toHaveCount(0);
    await expectNoCountdown(page, dialog);
    await page.getByTestId('daily-next-button').click();
    await expect(page.getByTestId('daily-progress')).toHaveText('Question 3 of 6');

    // Items 3–6: reviewed practice items, answered, then Next (the last one says See Summary).
    for (const questionNumber of [3, 4, 5]) {
        await expect(page.getByTestId('daily-progress')).toHaveText(`Question ${questionNumber} of 6`);
        await expect(page.getByTestId('daily-gremlin')).toBeVisible();
        await expect(dialog.getByText('Warm-Up Practice', { exact: true })).toBeVisible();
        await expectNoCountdown(page, dialog);
        await page.getByTestId('daily-option-0').click();
        await expect(page.getByTestId('daily-feedback')).toBeVisible();
        await expect(page.getByTestId('daily-next-button')).toBeFocused();
        await page.getByTestId('daily-next-button').click();
    }
    await expect(page.getByTestId('daily-progress')).toHaveText('Question 6 of 6');
    await page.getByTestId('daily-option-0').click();
    await expect(page.getByTestId('daily-next-button')).toHaveText('See Summary');
    await page.getByTestId('daily-next-button').click();

    // ---- Summary: the echo result is said in words, focus lands on Close, and Exit is clean ----------------
    await expect(page.getByRole('heading', { name: 'Warm-Up Complete!' })).toBeVisible();
    await expect(page.getByTestId('daily-result-echo')).toHaveText('Memory Echo: 1 of 1 retained');
    await expect(page.getByTestId('daily-close-button')).toBeFocused();
    await expectNoCountdown(page, dialog);
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'Daily Warm-Up summary');
    await page.getByTestId('daily-close-button').click();
    await expect(page.getByTestId('daily-warmup-backdrop')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Daily Challenge', exact: true })).toBeFocused();

    // ---- Persisted evidence: every answer carries the reviewed identity; evidence is never inflated ---------
    await waitForAnswerEventCount(page, 7);
    const answers = await readAnswerEvents(page);
    const warmup = answers.slice(1);
    expect(warmup).toHaveLength(6);
    expect(warmup.every((row) => row.source === 'daily' && typeof row.learningObjectiveId === 'string' && typeof row.itemFamilyId === 'string')).toBe(true);
    expect(warmup.every((row) => row.reviewerStatus === 'system-reviewed' || row.reviewerStatus === 'educator-approved')).toBe(true);
    expect(warmup.every((row) => ['independent', 'supported', 'no-credit', 'delayed-independent'].includes(String(row.evidenceStrength)))).toBe(true);
    // The echo: no hint was even offered, so a correct answer is delayed retention evidence, never practice.
    expect(warmup[0]).toMatchObject({
        result: 'correct',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-1',
        evidenceStrength: 'delayed-independent',
        hintUsed: false,
        supportLevel: 0,
        itemFamilyId: 'family_present_routine_third_person',
        learningObjectiveId: 'present_simple'
    });
    // The hinted practice answer is supported by the learner's own request, whatever its result.
    expect(warmup[1]).toMatchObject({ hintUsed: true, assessmentRole: 'practice' });
    expect(warmup[1].evidenceStrength).not.toBe('independent');
    // Every other practice answer was given with nothing open: correct ones are independent, a miss is no credit.
    for (const row of warmup.slice(2)) {
        expect(row).toMatchObject({ hintUsed: false, assessmentRole: 'practice' });
        expect(row.evidenceStrength).toBe(row.result === 'correct' ? 'independent' : 'no-credit');
    }
    expect(JSON.stringify(answers)).not.toMatch(/apiKey|openrouter|sk-/i);
    const mastery = await readStore(page, 'objectiveMastery');
    const presentSimple = mastery.find((row) => row.objectiveId === 'present_simple');
    expect(presentSimple, 'objective mastery for present_simple').toBeTruthy();
    expect(Number(presentSimple!.delayedProbeCorrect)).toBe(1);

    // The echo is closed: the desk no longer offers a Memory Echo.
    await expect(page.getByTestId('launch-memory-echo')).toHaveCount(0);
    expect(aiRequests).toEqual([]);
});

// ---------------------------------------------------------------------------
// Flow 3
// ---------------------------------------------------------------------------

test('Flow 3 · Gremlin Casebook: mistakes filed under their Misconception Gremlin with a bilingual strategy tip and no junk options; Counter-Attack Practice launches a zero-AI session', async ({ page }) => {
    test.setTimeout(120_000);
    const aiRequests = await coldStartMobile(page);
    await seedStore(page, 'mistakes', casebookMistakes(Date.now()));
    await page.goto('/demo');

    // ---- Open the Casebook from its floating trigger ---------------------------------------------
    const trigger = page.getByTestId('casebook-trigger');
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const dialog = page.getByTestId('casebook-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveRole('dialog');
    await expect(dialog).toHaveAccessibleName('Gremlin Casebook');
    await expect(dialog).toHaveAttribute('data-reduced-motion', 'true');
    await expect(page.getByTestId('casebook-total')).toHaveText('2 cases');

    // Grouped by Gremlin, most recent first: Fog-Clue (1 hour ago), then Clock-Thief (2 hours ago).
    const groups = page.locator('[data-testid^="casebook-group-"]');
    await expect(groups).toHaveCount(2);
    await expect(groups.nth(0)).toHaveAttribute('data-testid', 'casebook-group-fog-clue');
    await expect(groups.nth(1)).toHaveAttribute('data-testid', 'casebook-group-clock-thief');
    await expect(page.getByTestId('casebook-group-clock-thief').getByRole('heading', { level: 3 })).toContainText('Clock-Thief Gremlin');
    await expect(page.getByTestId('casebook-tagline-clock-thief')).toContainText('steals the -ed from regular past verbs');
    // Bilingual strategy tip: the UI language first, the other language right below it.
    const strategy = page.getByTestId('casebook-strategy-clock-thief');
    await expect(strategy).toContainText('Hunt for the past-time word (yesterday, last week, ago)');
    await expect(strategy.locator('[lang="zh-CN"]')).toContainText('先找过去时间词');
    await expect(page.getByTestId('casebook-group-general')).toHaveCount(0);

    // The Clock-Thief's case: both answers in words, and the reviewed item's own coaching for `goed` as the trap cue.
    const clockThiefCards = page.locator('[data-testid^="casebook-card-"]');
    await expect(clockThiefCards).toHaveCount(2);
    const trapCard = page.locator('[data-testid^="casebook-card-"]').filter({ hasText: 'clock tower stairs' });
    await expect(trapCard.getByTestId('casebook-badge-correct')).toContainText('went');
    await expect(trapCard.getByTestId('casebook-badge-wrong')).toContainText('goed');
    await expect(trapCard.getByTestId('casebook-trap-cue')).toContainText('Goed looks logical');
    await expect(trapCard.getByTestId('casebook-trap-cue')).toContainText('never takes -ed');
    await expect(trapCard.getByTestId('casebook-explanation')).toHaveCount(0);
    const fogClueCard = page.locator('[data-testid^="casebook-card-"]').filter({ hasText: 'clockwork owl' });
    await expect(fogClueCard.getByTestId('casebook-trap-cue')).toContainText('A bookshelf sounds like a library place');
    await expect(fogClueCard.getByTestId('casebook-explanation')).toHaveCount(0);
    // No junk placeholders anywhere: every option shown was the learner's own or the authored key.
    await expect(dialog).not.toContainText(/\bOption \d+\b/);
    await expect(page.getByTestId('casebook-practice-unavailable')).toHaveCount(0);
    await expectTouchTargetsAtLeast44(page, [
        '[data-testid="casebook-close"]',
        '[data-testid^="casebook-filter-"]',
        '[data-testid^="casebook-counter-attack-"]',
        '[data-testid^="casebook-practice-"]',
        '[data-testid^="casebook-remove-"]'
    ].join(', '));
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'Gremlin Casebook with two Gremlin groups');

    // ---- Filter by Gremlin: an exclusive pressed toggle that only re-arranges the view ---------------------
    await expect(page.getByTestId('casebook-filter-all')).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('casebook-filter-clock-thief').click();
    await expect(page.getByTestId('casebook-filter-clock-thief')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('casebook-filter-all')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('casebook-group-clock-thief')).toBeVisible();
    await expect(page.getByTestId('casebook-group-fog-clue')).toHaveCount(0);
    await expect(page.getByTestId('casebook-total')).toHaveText('2 cases');
    await page.getByTestId('casebook-filter-all').click();
    await expect(page.getByTestId('casebook-group-fog-clue')).toBeVisible();

    // ---- Counter-Attack Practice: the dialog closes and a real, zero-AI session starts ----------------------
    await page.getByTestId('casebook-counter-attack-clock-thief').click();
    await expect(page.getByTestId('casebook-backdrop')).toHaveCount(0);
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expectStorybookPackHud(page, 'Lost Clockwork Library: Past Tense & Story Clues');
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 1 / 3');
    await expect(page.getByTestId('battle-question-stem')).toContainText('past');
    await expect(page.locator('[data-testid="spot-fix"], [data-testid="listen-first"], [data-testid="evidence-highlight"], [data-testid="sentence-build"]').filter({ visible: true })).toHaveCount(1);
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'Casebook Counter-Attack session');
    // The session answers a Clock-Thief item with nothing open: honest independent practice, and the
    // Casebook's own record was measurement-stripped (a replay is review, never a fresh probe).
    if (await page.getByTestId('spot-fix').isVisible()) {
        const tokens = page.locator('[data-testid^="spot-token-"]');
        const fixByBugToken: Record<string, string> = { visit: 'visited', play: 'played', goed: 'went', seed: 'saw' };
        const count = await tokens.count();
        for (let index = 0; index < count; index += 1) {
            const fix = fixByBugToken[((await tokens.nth(index).textContent()) ?? '').trim()];
            if (!fix) continue;
            await answerSpotFix(page, index, fix);
            await expectCorrectDrawerThenContinue(page);
            break;
        }
    }
    await page.waitForTimeout(600);
    const answers = await readAnswerEvents(page);
    expect(answers.length).toBeLessThanOrEqual(1);
    for (const row of answers) {
        expect(row).toMatchObject({ result: 'correct', evidenceStrength: 'independent', hintUsed: false, assessmentRole: 'practice', learningObjectiveId: 'past_tense_basic' });
        expect(row.probeStage).toBeUndefined();
    }
    expect(JSON.stringify(answers)).not.toMatch(/apiKey|openrouter|sk-/i);
    // The Casebook records are untouched by the counter-attack.
    expect(await readStore(page, 'mistakes')).toHaveLength(2);
    expect(aiRequests).toEqual([]);
});

// ---------------------------------------------------------------------------
// Flow 4
// ---------------------------------------------------------------------------

test('Flow 4 · Chapter 4 launches from the Storybook Shelf with zero AI, and the Educator Studio Measurement Readiness Matrix shows 28 / 28 and re-counts live', async ({ page }) => {
    test.setTimeout(120_000);
    const aiRequests = await coldStartMobile(page);

    // ---- Chapter 4 · Lantern Market of Irregular Verbs on the desk, and its first page ----------------------
    const chapter4 = page.getByTestId('play-starter-pack-starter-lantern-market');
    await expect(chapter4).toBeVisible();
    await expect(chapter4).toContainText('Chapter 4');
    await expect(chapter4).toContainText('Lantern Market of Irregular Verbs');
    await expect(chapter4).toContainText('不规则动词灯笼集市');
    await expect(chapter4).toContainText('25 items');
    await chapter4.click();
    await expectStorybookPackHud(page, 'Lantern Market of Irregular Verbs: Shape-Shifters, Routines & Clues');
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 1 / 10');
    await expect(page.getByTestId('spot-fix')).toBeVisible();
    await expect(page.getByTestId('battle-question-stem')).toContainText('Yesterday, Kai');
    await expect(page.getByTestId('spot-token-2')).toHaveText('maked');
    await expectNoHorizontalOverflow(page);
    await answerSpotFix(page, 2, 'made');
    await expectCorrectDrawerThenContinue(page);
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 2 / 10');
    await waitForAnswerEventCount(page, 1);
    const [firstAnswer] = await readAnswerEvents(page);
    expect(firstAnswer).toMatchObject({ result: 'correct', evidenceStrength: 'independent', hintUsed: false, learningObjectiveId: 'past_tense_basic', itemFamilyId: 'family_past_irregular_made' });
    expect(JSON.stringify(firstAnswer)).not.toMatch(/apiKey|openrouter|sk-/i);

    // ---- Educator Studio: the Measurement Readiness Matrix, library scope --------------------------------
    await page.goto('/demo');
    await page.getByRole('button', { name: 'Open Guardian Dashboard' }).click();
    await page.getByRole('tab', { name: 'Pack Studio' }).click();
    await expect(page.getByTestId('educator-pack-studio')).toBeVisible();
    const matrix = page.getByTestId('coverage-matrix');
    await expect(matrix).toBeVisible();
    await expect(matrix).toHaveAttribute('data-export-private', 'true');
    // Default scope is the chapter being edited (Chapter 1), and it says so in words.
    await expect(matrix).toHaveAttribute('data-scope', 'pack');
    await expect(page.getByTestId('coverage-scope-pack')).toHaveAttribute('aria-pressed', 'true');
    const packCount = page.getByTestId('coverage-count');
    await expect(packCount).toHaveText('13 / 28 slots covered');
    await expect(page.getByTestId('coverage-badge')).toHaveAttribute('data-state', 'partial');
    // 28 slots − 13 covered = 15 still open (the badge counts what is missing, never what is filled).
    await expect(page.getByTestId('coverage-badge')).toHaveText('15 slots still open');
    await expect(page.getByTestId('coverage-library-hint')).toHaveText('With the built-in 6 chapters: 28 / 28 slots covered.');
    // Chapter 1 alone has no 7-day Memory Echo for Reading Inference: that cell is honestly empty in pack
    // scope (it is a later chapter that fills it, which library scope shows below).
    await expect(page.getByTestId('coverage-cell-reading_inference-day-7')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('coverage-cell-reading_inference-day-7')).toHaveAttribute('data-filled', 'false');

    await page.getByTestId('coverage-scope-library').click();
    await expect(page.getByTestId('coverage-scope-library')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('coverage-scope-pack')).toHaveAttribute('aria-pressed', 'false');
    await expect(matrix).toHaveAttribute('data-scope', 'library');
    await expect(page.getByTestId('coverage-count')).toHaveText('28 / 28 slots covered');
    await expect(page.getByTestId('coverage-badge')).toHaveAttribute('data-state', 'complete');
    await expect(page.getByTestId('coverage-badge')).toHaveText('All 7 Gold Seals Ready Offline');
    await expect(page.getByTestId('coverage-library-hint')).toHaveCount(0);
    await expect(matrix).toContainText('These count reviewed items, never student results.');
    await expect(matrix).not.toContainText('mastery');
    // Seven canonical objectives, four slots each, every cell filled with an explicit count.
    const rows = page.locator('[data-testid^="coverage-row-"]');
    await expect(rows).toHaveCount(7);
    await expect(page.locator('[data-testid^="coverage-cell-"][data-filled="false"]')).toHaveCount(0);
    await expect(page.locator('[data-testid^="coverage-cell-"]')).toHaveCount(28);
    await expect(page.getByTestId('coverage-cell-past_tense_basic-day-7')).toHaveAttribute('data-count', '1');
    await expect(page.getByTestId('coverage-gremlin-past_tense_basic')).toContainText('Clock-Thief');
    await expect(page.getByTestId('coverage-scroll-region')).toHaveRole('region', { name: 'Measurement readiness by objective (scrolls): Full 6-Chapter Library' });
    await expect(page.getByTestId('coverage-scroll-region')).toHaveAttribute('tabindex', '0');
    await expect(page.getByTestId('coverage-table').getByRole('columnheader')).toHaveText(['Objective', 'Practice', '24h Echo', '7d Echo', 'Transfer']);
    await expectTouchTargetsAtLeast44(page, '[data-testid="coverage-toggle"], [data-testid^="coverage-scope-"], [data-testid^="coverage-inspect-"]');
    // The per-chapter breakdown names all six chapters (four Foundations + two Bridge, V4 / R05) and lets the teacher inspect any other one.
    await expect(page.locator('[data-testid^="coverage-chapter-"]')).toHaveCount(6);
    await expect(page.getByTestId('coverage-chapter-golden-lost-clockwork-library')).toHaveAttribute('data-active', 'true');
    await expect(page.getByTestId('coverage-chapter-starter-lantern-market')).toContainText('Chapter 4');
    await expect(page.getByTestId('coverage-chapter-starter-cloudbridge-weather')).toContainText('Chapter 5');
    await expect(page.getByTestId('coverage-chapter-starter-cloudbridge-weather')).toContainText('13/28 slots');
    await expect(page.getByTestId('coverage-chapter-starter-forgotten-letters')).toContainText('Chapter 6');
    await expect(page.getByTestId('coverage-inspect-starter-lantern-market')).toHaveAccessibleName('Inspect Chapter 4: Lantern Market of Irregular Verbs');
    await expect(page.getByTestId('coverage-inspect-starter-forgotten-letters')).toHaveAccessibleName('Inspect Chapter 6: Archive of Forgotten Letters');
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'Educator Studio with the Measurement Readiness Matrix in library scope');

    // ---- Live re-count: untick Chapter 1's own 7-day past-tense echo, the one slot only it fills -------------
    const echoRow = page.getByTestId('studio-item-past-visited-day-7');
    const echoCheckbox = echoRow.getByRole('checkbox');
    await expect(echoCheckbox).toBeChecked();
    await echoCheckbox.click();
    await expect(echoCheckbox).not.toBeChecked();
    await expect(echoRow).toHaveAttribute('data-enabled', 'false');
    await expect(page.getByTestId('coverage-count')).toHaveText('27 / 28 slots covered');
    await expect(page.getByTestId('coverage-badge')).toHaveAttribute('data-state', 'partial');
    await expect(page.getByTestId('coverage-badge')).toHaveText('1 slot still open');
    await expect(page.getByTestId('coverage-cell-past_tense_basic-day-7')).toHaveAttribute('data-count', '0');
    await expect(page.getByTestId('coverage-cell-past_tense_basic-day-7')).toHaveAttribute('data-filled', 'false');
    await expect(page.locator('[data-testid^="coverage-cell-"][data-filled="false"]')).toHaveCount(1);
    // The editor's own live count follows the same tick. And the previous build is cleared on any edit, so a
    // stale "Pack ready" never describes a pack the teacher has since changed (it is rebuilt only on demand).
    const itemsHeading = page.getByRole('heading', { level: 3 }).filter({ hasText: 'items selected' });
    await expect(itemsHeading).toHaveText('Items · 22 of 23 items selected');
    await expect(page.getByTestId('studio-build-ready')).toHaveCount(0);
    // Ticking it back restores the honest 28 / 28: the matrix is a live count, never a cached claim.
    await echoCheckbox.click();
    await expect(page.getByTestId('coverage-count')).toHaveText('28 / 28 slots covered');
    await expect(page.getByTestId('coverage-badge')).toHaveAttribute('data-state', 'complete');
    await expect(page.locator('[data-testid^="coverage-cell-"][data-filled="false"]')).toHaveCount(0);
    await expect(itemsHeading).toHaveText('Items · 23 of 23 items selected');
    await expectNoHorizontalOverflow(page);

    expect(aiRequests).toEqual([]);
});

// ---------------------------------------------------------------------------
// Flow 5
// ---------------------------------------------------------------------------

test('Flow 5 · Public /project showcase: V3 parity and the honest research boundary at 390px, English and 中文, full-page WCAG AA, no horizontal overflow', async ({ page }) => {
    test.setTimeout(120_000);
    const aiRequests = await coldStartMobile(page);
    await page.goto('/project');
    const main = page.getByRole('main');
    await expect(page.getByRole('heading', { level: 1, name: 'Word Quest: Infinite Tome' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2 })).toHaveCount(14);

    // ---- V3 facts, in English -----------------------------------------------------------------------
    const text = (await main.innerText()) ?? '';
    for (const chapter of ['Lost Clockwork Library', 'Moonlit Botanical Observatory', 'Harbor of Whispering Maps', 'Lantern Market of Irregular Verbs', 'Cloudbridge Weather Station', 'Archive of Forgotten Letters']) {
        expect(text).toContain(chapter);
    }
    expect(text).toMatch(/124/);
    expect(text).toContain('illustrated story pages');
    expect(text).toContain('28 / 28');
    for (const mechanic of ['Evidence Highlight', 'Spot & Fix', 'Sentence Builder', 'Listen First']) expect(text).toContain(mechanic);
    expect(text).toContain('Strategy Pouch');
    expect(text).toMatch(/supported evidence, never independent/);
    expect(text).toContain('Lumi the Tome Sprite');
    expect(text).toContain('Gremlin Casebook');
    expect(text).toContain('Counter-Attack Practice');
    expect(text).toContain('Memory Echo');
    expect(text).toMatch(/untimed Daily Warm-Up/);
    expect(text).toContain('0.75× Slow Story');
    expect(text).toContain('Read-Along');
    expect(text).toContain('7-Objective Readiness Matrix');
    expect(text).toContain('Teacher Answer Key that is off by default');
    expect(text).toMatch(/strict 8-key allowlist/);
    const receiptList = page.getByRole('list', { name: /exactly these 8 keys/ });
    await expect(receiptList.getByRole('listitem')).toHaveCount(8);
    // The honest research boundary: what the checks are, and what they are not.
    expect(text).toContain('500-seed simulations');
    expect(text).toMatch(/do not measure real-student learning gains/);
    expect(text).toMatch(/do not claim measured real-student learning gains/);
    expect(text).toMatch(/ethics-reviewed \(IRB\) classroom pilot/);
    expect(text).toMatch(/still await educator approval/);
    expect(text).not.toMatch(/\[object Object\]|\bundefined\b|\bNaN\b/);
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, '/project showcase in English at 390px');

    // ---- 中文: the mobile menu's language toggle, with the same facts and the same boundary -----------------
    const menuButton = page.getByRole('button', { name: 'Toggle menu' });
    await menuButton.click();
    await expect(menuButton).toHaveAttribute('aria-expanded', 'true');
    const zhToggle = page.getByRole('button', { name: 'Switch landing page to Chinese' });
    await expect(zhToggle).toHaveAttribute('aria-pressed', 'false');
    // WCAG 2.5.3 Label in Name: each accessible name leads with its visible shorthand, then the full action.
    await expect(zhToggle).toHaveAccessibleName('中文 — Switch landing page to Chinese');
    await expect(page.getByRole('button', { name: 'Switch landing page to English' })).toHaveAccessibleName('EN — Switch landing page to English');
    await expectTouchTargetsAtLeast44(page, '[aria-label$="Switch landing page to Chinese"], [aria-label$="Switch landing page to English"]');
    await zhToggle.click();
    await expect(zhToggle).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('button', { name: 'Switch landing page to English' })).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('heading', { level: 2, name: '四种真实的语言机制' })).toBeVisible();
    await expect(page.getByRole('link', { name: '首页' })).toBeVisible();
    await expect(page.getByRole('button', { name: '打开或关闭导航菜单' })).toHaveAttribute('aria-expanded', 'true');
    const zhText = (await main.innerText()) ?? '';
    for (const chapter of ['失落的发条图书馆', '月光植物天文台', '低语海港地图集', '不规则动词灯笼集市', '云桥气象站', '遗忘信件档案馆']) {
        expect(zhText).toContain(chapter);
    }
    expect(zhText).toMatch(/124/);
    expect(zhText).toContain('28 / 28');
    expect(zhText).toContain('书灵 Lumi');
    expect(zhText).toContain('捣蛋鬼档案');
    expect(zhText).toContain('反击练习');
    expect(zhText).toContain('记忆回声');
    expect(zhText).toContain('每日热身');
    expect(zhText).toContain('0.75× 慢速故事');
    expect(zhText).toContain('逐句跟读');
    expect(zhText).toContain('就绪矩阵');
    expect(zhText).toContain('教师答案页默认关闭');
    expect(zhText).toContain('班级热力图');
    expect(zhText).not.toMatch(/\[object Object\]|\bundefined\b|\bNaN\b/);
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, '/project showcase in 中文 at 390px');

    expect(aiRequests).toEqual([]);
});
