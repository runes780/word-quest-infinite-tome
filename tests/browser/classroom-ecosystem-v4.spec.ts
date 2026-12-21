import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from 'playwright/test';

/**
 * Classroom Ecosystem & Studio V4 — browser spec (R10).
 *
 * Five real-browser flows close the V4 queue against the production build, on a 390px phone,
 * with NO API key and zero provider traffic (the same conventions as `pedagogy-mastery-v3.spec.ts`):
 *
 *   Flow 1 · Offline-first PWA (R01): the web app manifest is served with `start_url: "/demo"`,
 *            `display: "standalone"` and two SVG icons that each load; `/sw.js` is served as
 *            JavaScript and, read as text, names no external host; the learner desk shows the calm
 *            Classroom Resilience badge, which turns `Offline Ready` once the worker is active. A
 *            real-browser audit of Cache Storage then proves the worker's privacy contract: only
 *            same-origin GET URLs are cached, never `/api/*`, never a query string, never an AI host.
 *   Flow 2 · Zero-server share link (R02): a tablet that opens `/demo#wqpack=b:…` cold-loads the
 *            shared Bridge chapter with a calm status notice, clears the hash from the address bar
 *            without a single extra document load, and can play the pack with zero AI requests; a
 *            tampered `#wqpack=invalid-garbage` fragment raises an honest `role="alert"` and never
 *            crashes the desk; a later valid fragment still imports, so a bad link never poisons
 *            the receiver.
 *   Flow 3 · Educator Studio (R03, R06, R09): the zero-key Passage Drafter turns a synthetic sample
 *            into practice drafts across all four mechanics; the step-by-step Educator Sign-Off Queue
 *            shows its automatic checks, approves exactly one item (honest `1 / N` progress, no
 *            "approve all", and not one free-text field anywhere in the queue); the share panel
 *            mints a `#wqpack=` link that a second tab imports as the same pack; the "Clear all" state
 *            keeps every deselected row readable (it used to dim its status chips to 2.9–3.4:1); and the
 *            Classroom Summary keeps the IRB cohort export locked below 3 anonymous receipts, even after
 *            two valid receipts are loaded.
 *   Flow 4 · Shared tablet, Bridge Track, dark theme and Reading Comfort (R04, R05, R08): the
 *            Storybook Shelf narrows to Chapters 5 and 6 and back; the anonymous Seat Switcher has
 *            no free-text name field and hands the desk to the Owl Seat, whose Memory Echoes are
 *            visibly separate from the Default Desk's; Dark Theme plus Reading Comfort put
 *            `class="dark reading-comfort"` on `<html>` and really change the reading typography;
 *            and the whole-page axe scan passes on the desk, a Bridge battle page, and the Guardian
 *            Dashboard, whose `data-light-surface="true"` island keeps the WCAG AA light tokens and
 *            ignores every `dark:` utility while the app is dark. R10: the Tailwind colour ALIASES
 *            (`--color-foreground`, ...) are asserted on the island too, and the "Pack Studio" and
 *            "Class Heatmap" headings must be the light ink — they used to inherit the root's dark
 *            foreground and render 1:1, invisible, on all three educator tabs.
 *   Flow 5 · Longitudinal digest (R07): with synthetic qualifying events seeded across two of the
 *            last four weeks, the Guardian Dashboard renders the 4-week semantic table with an honest
 *            trend badge and hidden shares for the empty weeks, and the printable Family Learning
 *            Note opens with no student-name field, an explicit disclaimer, and a print view that
 *            carries the paper and never the dialog chrome. One synthetic due review card makes the
 *            "Protect Due Memory" recommendation offer its Launch button, so the real axe scan covers
 *            the guardian recommendation rows too (R10: every button there is named by the word it shows).
 *
 * Every screen named in a flow gets a WHOLE-page `@axe-core/playwright` scan — serious / critical
 * WCAG 2.1 / 2.2 violations fail the run, and so does a ratio axe measured below its threshold but only
 * filed as "incomplete" — after the viewport has grown to the full height of the page or panel, because
 * axe only decides contrast and label-in-name for what is on screen (R10: the first fold hid 128
 * unreadable dark-theme nodes, two invisible headings and a handful of low-contrast status labels).
 * Every screen also gets a no-horizontal-overflow check and, for overlays that scroll inside themselves,
 * a nothing-clipped check. All learner records are synthetic; nothing here is a claim about
 * real-student learning.
 */

const AI_HOST_REGEX = /openrouter\.ai|api\.deepseek\.com|api\.openai\.com|anthropic\.com|generativelanguage\.googleapis|googleapis\.com\/.*\ai\b/i;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** The cache name `public/sw.js` opens; pinned here so a renamed worker must update this audit. */
const SERVICE_WORKER_CACHE = 'word-quest-v4-r01';

// ---------------------------------------------------------------------------
// Synthetic learner evidence and receipts (IndexedDB / file seeds)
// ---------------------------------------------------------------------------

/** A raw Dexie row as this spec seeds or reads it (only the fields it asserts on are typed). */
type IndexedRow = Record<string, unknown>;

/**
 * Three synthetic, reviewed learning events for one learner on the Default Desk (the same shape as
 * the V3 spec's baseline): they leave exactly two Memory Echoes due, so the desk shows the
 * **Memory Echo Ready** card. Flow 4 uses that card as the visible proof that a seat hand-off really
 * isolates learners: the fresh Owl Seat must not show it, and the Default Desk must show it again
 * on the way back.
 */
function seatIsolationEvents(now: number): IndexedRow[] {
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

/**
 * Synthetic qualifying events across two of the four rolling weeks `deriveLongitudinalTrajectory`
 * reads (weeks 1 and 4; weeks 2 and 3 stay empty on purpose):
 *
 *   week 1 (25 days ago)  1 unhinted correct + 3 hinted (`supported`, one of them a wrong
 *                         Clock-Thief answer)                                 -> attempts 4, share 1/4 = 25%
 *   week 4 (2 days ago)   3 unhinted correct on distinct families
 *                         + 1 unhinted 24-hour Memory Echo (`delayed-independent`)
 *                         + 1 hinted repair (`immediate-repair`)              -> attempts 5, share 4/5 = 80%
 *
 * The earliest and latest readable weeks therefore rise by 55 points, which the digest must call
 * `rising`; the two empty weeks must hide their share (below the 3-attempt floor) instead of
 * printing a number; and the single Clock-Thief slip (weeks 1–2: 1, weeks 3–4: 0) must appear in
 * the Gremlin Timeline as `1 → 0`.
 */
function trajectorySeedEvents(now: number): IndexedRow[] {
    const base = {
        eventType: 'answer',
        objectiveConfidence: 1,
        objectiveCatalogVersion: 2,
        objectiveClassificationStatus: 'canonical',
        evidenceContractVersion: 1,
        reviewerStatus: 'system-reviewed',
        mode: 'choice',
        latencyMs: 5000,
        sourceContextSpan: 'Synthetic trajectory seed.'
    };
    const week1 = now - 25 * DAY_MS;
    const week4 = now - 2 * DAY_MS;
    return [
        { ...base, source: 'battle', timestamp: week1, result: 'correct', skillTag: 'past_tense:regular_ed', learningObjectiveId: 'past_tense_basic', itemFamilyId: 'family_past_regular_visited', contextId: 'seed_w1_visited', assessmentRole: 'practice', evidenceStrength: 'independent', hintUsed: false, supportLevel: 1 },
        { ...base, source: 'battle', timestamp: week1 + HOUR_MS, result: 'correct', skillTag: 'past_tense:irregular_went', learningObjectiveId: 'past_tense_basic', itemFamilyId: 'family_past_irregular_went', contextId: 'seed_w1_went', assessmentRole: 'practice', evidenceStrength: 'supported', hintUsed: true, supportLevel: 1 },
        { ...base, source: 'battle', timestamp: week1 + 2 * HOUR_MS, result: 'correct', skillTag: 'present_tense:third_person_s', learningObjectiveId: 'present_simple', itemFamilyId: 'family_present_routine_third_person', contextId: 'seed_w1_walks', assessmentRole: 'practice', evidenceStrength: 'supported', hintUsed: true, supportLevel: 1 },
        { ...base, source: 'battle', timestamp: week1 + 3 * HOUR_MS, result: 'wrong', skillTag: 'past_tense:regular_ed', learningObjectiveId: 'past_tense_basic', itemFamilyId: 'family_past_regular_played', contextId: 'seed_w1_played', assessmentRole: 'practice', evidenceStrength: 'supported', hintUsed: true, supportLevel: 1, causeTag: 'tense_confusion' },
        { ...base, source: 'battle', timestamp: week4, result: 'correct', skillTag: 'past_tense:irregular_made', learningObjectiveId: 'past_tense_basic', itemFamilyId: 'family_past_irregular_made', contextId: 'seed_w4_made', assessmentRole: 'practice', evidenceStrength: 'independent', hintUsed: false, supportLevel: 1 },
        { ...base, source: 'battle', timestamp: week4 + HOUR_MS, result: 'correct', skillTag: 'preposition_time:at', learningObjectiveId: 'preposition_place_time', itemFamilyId: 'family_preposition_clock_at', contextId: 'seed_w4_at', assessmentRole: 'practice', evidenceStrength: 'independent', hintUsed: false, supportLevel: 1 },
        { ...base, source: 'battle', timestamp: week4 + 2 * HOUR_MS, result: 'correct', skillTag: 'reading_detail:location', learningObjectiveId: 'reading_detail', itemFamilyId: 'family_reading_explicit_location', contextId: 'seed_w4_detail', assessmentRole: 'practice', evidenceStrength: 'independent', hintUsed: false, supportLevel: 1 },
        { ...base, source: 'srs', timestamp: week4 + 3 * HOUR_MS, result: 'correct', skillTag: 'past_tense:regular_ed', learningObjectiveId: 'past_tense_basic', itemFamilyId: 'family_past_regular_visited', contextId: 'seed_w4_probe', assessmentRole: 'delayed-probe', probeStage: 'day-1', evidenceStrength: 'delayed-independent', hintUsed: false, supportLevel: 0 },
        { ...base, source: 'battle', timestamp: week4 + 4 * HOUR_MS, result: 'correct', skillTag: 'past_tense:irregular_went', learningObjectiveId: 'past_tense_basic', itemFamilyId: 'family_past_irregular_went', contextId: 'seed_w4_repair', assessmentRole: 'immediate-repair', evidenceStrength: 'supported', hintUsed: false, supportLevel: 1 }
    ];
}

/**
 * One synthetic review card that fell due yesterday (a raw Dexie `fsrsCards` row). It is the evidence the
 * dashboard's "Protect Due Memory" recommendation needs before it offers its **Launch** button, so the
 * browser axe scan really covers that row (R10: the button used to show "Launch" while being labelled
 * "Start Protect Due Memory", which hid the visible word from its accessible name).
 */
function syntheticDueCard(now: number): IndexedRow {
    return {
        questionHash: 'synthetic-due-card-clock-at',
        question: 'Synthetic review item: the clock strikes ___ noon.',
        options: ['at', 'on', 'in', 'by'],
        correct_index: 0,
        type: 'vocab',
        explanation: 'A clock time takes "at".',
        skillTag: 'preposition_time:at',
        learningObjectiveId: 'preposition_place_time',
        reviewerStatus: 'system-reviewed',
        due: now - DAY_MS,
        stability: 1,
        difficulty: 0.4,
        elapsed_days: 1,
        scheduled_days: 1,
        reps: 2,
        lapses: 0,
        state: 2
    };
}

/**
 * Two valid anonymous classroom receipts (the strict 8-key allowlist), each with three attempts on
 * one objective. Two is deliberately below `COHORT_MIN_RECEIPTS = 3`: Flow 3 proves the cohort
 * export stays locked with them loaded, while the Class Heatmap itself can already show the rows.
 */
function syntheticReceipt(index: number, dateBucket: string): string {
    return JSON.stringify({
        format: 'word-quest-classroom-receipt',
        version: 1,
        packId: 'starter-cloudbridge-weather',
        dateBucket,
        totalAttempts: 3,
        hintUsedCount: 1,
        objectives: index === 0
            ? { past_tense_basic: { supported: 1, independent: 2, delayed: 0, transfer: 0, correct: 2, total: 3 } }
            : { present_simple: { supported: 1, independent: 1, delayed: 0, transfer: 1, correct: 2, total: 3 } },
        causeTagCounts: index === 0 ? { tense_confusion: 1 } : { spelling_or_form: 1 }
    });
}

// ---------------------------------------------------------------------------
// Harness helpers (same conventions as pedagogy-mastery-v3.spec.ts)
// ---------------------------------------------------------------------------

interface DeskSettings {
    theme?: 'light' | 'dark';
    readingComfortMode?: boolean;
}

/** A cold tablet with no API key. Re-runs before every document load, so a reload never inherits a key. */
async function primeSettings(page: Page, settings: DeskSettings = {}) {
    const { theme = 'light', readingComfortMode = false } = settings;
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript((values) => {
        localStorage.setItem('word-quest-settings', JSON.stringify({
            state: {
                apiKey: '',
                apiProvider: 'deepseek',
                model: 'deepseek-v4-flash',
                language: 'en',
                theme: values.theme,
                soundEnabled: false,
                ttsEnabled: false,
                learnerFocusMode: false,
                readingComfortMode: values.readingComfortMode
            },
            version: 1
        }));
    }, { theme, readingComfortMode });
}

/** Records every request to an AI provider and aborts it, so a stray call both fails loudly and goes nowhere. */
function blockAiRequests(page: Page): string[] {
    const aiRequests: string[] = [];
    page.on('request', (request) => {
        if (AI_HOST_REGEX.test(request.url())) aiRequests.push(request.url());
    });
    void page.route(AI_HOST_REGEX, (route) => route.abort());
    return aiRequests;
}

/**
 * A 390px phone, cold-started on the learner desk (or on `path`, e.g. a share link). Resolves once
 * the desk rendered, so IndexedDB exists and the service worker had its first tick.
 */
async function coldStartMobile(page: Page, options: DeskSettings & { path?: string; width?: number } = {}) {
    const { path = '/demo', width = 390 } = options;
    await primeSettings(page, options);
    const aiRequests = blockAiRequests(page);
    await page.setViewportSize({ width, height: 812 });
    await page.goto(path);
    await expect(page.getByRole('heading', { name: 'Local practice is ready' })).toBeVisible();
    return aiRequests;
}

/** Counts real document loads (`load` fires only on a navigation, never on a hash change or replaceState). */
function countDocumentLoads(page: Page): () => number {
    let loads = 0;
    const onLoad = () => { loads += 1; };
    page.on('load', onLoad);
    return () => loads;
}

/** Lets framer-motion opacity entrances finish before a scan (reduced motion does not disable them). */
async function settle(page: Page) {
    await page.waitForTimeout(1000);
}

/**
 * Full-page automated accessibility gate: every serious and critical WCAG 2.1 / 2.2 violation
 * on the whole page (dialogs, drawers and toasts included) fails the run.
 *
 * "Whole page" has to be enforced (Classroom Ecosystem V4 / R10). axe decides colour contrast and label-in-name
 * only for what is on screen right now, so a page or a panel that scrolls inside itself was only ever
 * checked down to its first fold: that is how 128 unreadable nodes of the dark-theme Pack Studio, two
 * invisible tab headings and three low-contrast status labels stayed invisible to the earlier flows. So
 * before the scan the viewport grows to the height at which nothing needs to scroll any more (the width
 * stays 390 px, so every line wraps exactly as on the phone), anything that still scrolls on its own (a
 * fixed-max-height list) is stepped through with a scan at every step, and the phone viewport is restored.
 *
 * A second rule closes axe's other blind spot: when axe cannot trust its own background reading it files a
 * measured, insufficient ratio as "incomplete" instead of a violation — a 1:1 ratio ("equalRatio", exactly
 * what an invisible heading produces) or a single-character text. Those incomplete nodes are decided here
 * with axe's own numbers, so the 1:1 "Pack Studio" heading can no longer pass a violations-only gate.
 */
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
/** Chromium renders viewports far taller than this, but a runaway page must not hang the gate. */
const MAX_SCAN_VIEWPORT_HEIGHT = 14000;

interface AxeNodeLike { target: string[]; html?: string; failureSummary?: string; any?: Array<{ message: string; data?: { contrastRatio?: number; expectedContrastRatio?: string; bgColor?: string; fgColor?: string } }> }
interface AxeResultsLike { violations: Array<{ id: string; impact?: string | null; nodes: AxeNodeLike[] }>; incomplete: Array<{ id: string; nodes: AxeNodeLike[] }> }

/** One axe run of the whole page, appended to `problems` as readable lines. */
async function scanOnce(page: Page, problems: string[]) {
    const results: AxeResultsLike = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
    for (const violation of results.violations) {
        if (violation.impact !== 'serious' && violation.impact !== 'critical') continue;
        for (const node of violation.nodes) {
            const why = (node.failureSummary ?? '').split('\n').slice(1).map((line) => line.trim()).filter(Boolean).join(' ');
            problems.push(`${violation.id} (${violation.impact}): ${node.target.join(' ')} — ${why || 'no details'} — ${(node.html ?? '').slice(0, 120)}`);
        }
    }
    // axe files a measured-but-insufficient ratio as "incomplete" instead of a violation whenever it
    // cannot trust its own background reading: a 1:1 ratio ("equalRatio", which is exactly what an invisible
    // heading produces) or a single-character text. Those are decided here, with axe's own numbers.
    for (const undecided of results.incomplete.filter((entry) => entry.id === 'color-contrast')) {
        for (const node of undecided.nodes) {
            for (const check of node.any ?? []) {
                const measured = check.data;
                if (!measured || typeof measured.bgColor !== 'string' || typeof measured.contrastRatio !== 'number') continue;
                const required = Number.parseFloat(measured.expectedContrastRatio ?? '4.5');
                if (!(measured.contrastRatio < required)) continue;
                const onTheLightIsland = await page.evaluate((selector) => {
                    try {
                        return Boolean(document.querySelector(selector)?.closest('[data-light-surface="true"]'));
                    } catch {
                        return false;
                    }
                }, node.target[0]);
                problems.push(`${onTheLightIsland ? 'on the fixed-light island, ' : ''}color contrast was measured at ${measured.contrastRatio}:1 (needs ${required}:1) but only reported as incomplete: ${node.target[0]} — ${check.message}`);
            }
        }
    }
}

/**
 * Every element that still scrolls inside itself (form fields excepted: their inner scroll is not content
 * to audit), with how far it can scroll. Tagged so a later evaluate can move exactly these elements.
 */
async function remainingScrollers(page: Page): Promise<Array<{ key: number; max: number; step: number }>> {
    return page.evaluate(() => {
        const found: Array<{ key: number; max: number; step: number }> = [];
        document.querySelectorAll<HTMLElement>('*').forEach((node, index) => {
            if (/^(textarea|input|select)$/i.test(node.tagName)) return;
            const style = getComputedStyle(node);
            if (!/(auto|scroll)/.test(style.overflowY)) return;
            const max = node.scrollHeight - node.clientHeight;
            if (max <= 1) return;
            node.setAttribute('data-wq-scan-scroller', String(index));
            found.push({ key: index, max, step: Math.max(160, Math.floor(node.clientHeight * 0.75)) });
        });
        return found;
    });
}

async function scrollToKey(page: Page, key: number, top: number) {
    await page.evaluate(({ key: scrollerKey, top: offset }) => {
        const node = document.querySelector<HTMLElement>(`[data-wq-scan-scroller="${scrollerKey}"]`);
        if (node) node.scrollTop = offset;
    }, { key, top });
    await page.waitForTimeout(120);
}

/**
 * The viewport height at which nothing needs to scroll any more: the document's full height, or for a
 * scroller that grows with the viewport (the `100vh` Guardian Dashboard panel, a `max-h-[..vh]` dialog) the
 * current height plus exactly what the scroller is missing. `0` when the page already fits.
 */
async function heightThatFitsEverything(page: Page): Promise<number> {
    return page.evaluate(() => {
        let needed = document.documentElement.scrollHeight;
        for (const node of document.querySelectorAll<HTMLElement>('*')) {
            const style = getComputedStyle(node);
            if (!/(auto|scroll)/.test(style.overflowY)) continue;
            const missing = node.scrollHeight - node.clientHeight;
            if (missing <= 1) continue;
            needed = Math.max(needed, window.innerHeight + missing);
        }
        return needed > window.innerHeight ? needed : 0;
    });
}

async function expectNoSeriousAxeViolations(page: Page, label: string) {
    await settle(page);
    const phone = page.viewportSize();
    if (!phone) throw new Error(`${label}: the harness always sets a viewport before scanning`);
    const problems: string[] = [];
    try {
        const fullHeight = await heightThatFitsEverything(page);
        if (fullHeight > 0) {
            await page.setViewportSize({ width: phone.width, height: Math.min(fullHeight + 24, MAX_SCAN_VIEWPORT_HEIGHT) });
            await page.waitForTimeout(300);
        }
        await scanOnce(page, problems);
        // What still scrolls on its own (a list with a fixed max height, or a page taller than the cap) is
        // stepped through: 75 % of its visible height per step, so every element is fully on screen once.
        for (const scroller of await remainingScrollers(page)) {
            for (let top = 0; top <= scroller.max; top += scroller.step) {
                await scrollToKey(page, scroller.key, top);
                await scanOnce(page, problems);
            }
            await scrollToKey(page, scroller.key, 0);
        }
        const pageLeft = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
        for (let top = 0; top < pageLeft; top += Math.floor(page.viewportSize()!.height * 0.75)) {
            await page.evaluate((offset) => window.scrollTo(0, offset), top);
            await page.waitForTimeout(120);
            await scanOnce(page, problems);
        }
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.evaluate(() => document.querySelectorAll('[data-wq-scan-scroller]').forEach((node) => node.removeAttribute('data-wq-scan-scroller')));
    } finally {
        await page.setViewportSize(phone);
    }
    await page.waitForTimeout(200);
    expect([...new Set(problems)], label).toEqual([]);
}

async function expectNoHorizontalOverflow(page: Page) {
    await expect.poll(() => page.evaluate(() =>
        document.documentElement.scrollWidth <= document.documentElement.clientWidth
    )).toBe(true);
}

/**
 * Nothing-clipped check for an overlay that scrolls inside itself (the Guardian Dashboard panel,
 * a bottom-sheet dialog): the document never scrolls sideways there, so a too-wide child would be
 * cut off rather than scrollable. Every rendered descendant must sit inside the scope's box,
 * except inside a region that is a horizontal scroll container by design (a semantic table).
 */
async function expectNoContentClippedHorizontally(page: Page, scopeSelector: string, label: string) {
    const offenders = await page.evaluate((selector) => {
        const scope = document.querySelector(selector);
        if (!scope) return [`scope not found: ${selector}`];
        const scopeRect = scope.getBoundingClientRect();
        const problems: string[] = [];
        const insideHorizontalScroller = (element: Element) => {
            for (let node = element.parentElement; node && node !== scope; node = node.parentElement) {
                if (/(auto|scroll)/.test(getComputedStyle(node).overflowX)) return true;
            }
            return false;
        };
        const describe = (element: Element) => {
            const classes = typeof element.className === 'string' ? element.className.split(/\s+/).filter(Boolean).slice(0, 3).join('.') : '';
            const id = element.id ? `#${element.id}` : '';
            return `${element.tagName.toLowerCase()}${id}${classes ? `[${classes}]` : ''}`;
        };
        scope.querySelectorAll<HTMLElement>('*').forEach((element) => {
            if (element.classList.contains('sr-only') || insideHorizontalScroller(element)) return;
            const style = getComputedStyle(element);
            if (style.display === 'none' || style.visibility === 'hidden') return;
            const rect = element.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0) return;
            if (rect.right > scopeRect.right + 1 || rect.left < scopeRect.left - 1) {
                problems.push(`${describe(element)} [${Math.round(rect.left)}, ${Math.round(rect.right)}] outside [${Math.round(scopeRect.left)}, ${Math.round(scopeRect.right)}]`);
            }
        });
        return problems;
    }, scopeSelector);
    expect(offenders, label).toEqual([]);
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

// sRGB channel (0–1) → linear-light component, as WCAG relative luminance defines it.
function linearChannel(channel: number): number {
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

/** `"235 60% 52%"` (a theme token) → relative luminance. */
function luminanceOfHslToken(token: string): number {
    const [h, s, l] = token.trim().split(/\s+/).map((part) => parseFloat(part));
    const saturation = s / 100;
    const lightness = l / 100;
    const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
    const hue = (((h % 360) + 360) % 360) / 60;
    const second = chroma * (1 - Math.abs((hue % 2) - 1));
    const [r1, g1, b1] = hue < 1 ? [chroma, second, 0] : hue < 2 ? [second, chroma, 0] : hue < 3 ? [0, chroma, second]
        : hue < 4 ? [0, second, chroma] : hue < 5 ? [second, 0, chroma] : [chroma, 0, second];
    const m = lightness - chroma / 2;
    return 0.2126 * linearChannel(r1 + m) + 0.7152 * linearChannel(g1 + m) + 0.0722 * linearChannel(b1 + m);
}

/** WCAG contrast ratio of a theme token against a `#rrggbb` surface. */
function contrastOfHslTokenOnHex(token: string, hex: string): number {
    const channels = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
    const surface = 0.2126 * linearChannel(channels[0]) + 0.7152 * linearChannel(channels[1]) + 0.0722 * linearChannel(channels[2]);
    const ink = luminanceOfHslToken(token);
    const lighter = Math.max(surface, ink);
    const darker = Math.min(surface, ink);
    return (lighter + 0.05) / (darker + 0.05);
}

/** Computed typography of the first rendered element a selector matches: sizes in px, ratios unitless. */
async function readTypography(page: Page, selector: string) {
    return page.evaluate((target) => {
        const element = Array.from(document.querySelectorAll<HTMLElement>(target)).find((node) => {
            const rect = node.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
        });
        if (!element) return null;
        const style = getComputedStyle(element);
        const fontSize = parseFloat(style.fontSize);
        return {
            fontSize,
            lineHeightRatio: style.lineHeight === 'normal' ? Number.NaN : parseFloat(style.lineHeight) / fontSize,
            letterSpacingPx: style.letterSpacing === 'normal' ? 0 : parseFloat(style.letterSpacing),
            wordSpacingPx: style.wordSpacing === 'normal' ? 0 : parseFloat(style.wordSpacing)
        };
    }, selector);
}

/**
 * Proves an element's text colour is exactly what the given utility class resolves to in the same
 * place of the tree. Colours are normalised through a canvas (Tailwind v4 ships `oklch()`), so the
 * comparison never depends on how the browser serialises a colour.
 */
async function expectTextColorMatchesUtility(element: Locator, utilityClass: string, label: string) {
    const result = await element.evaluate((node, referenceClass) => {
        const normalize = (color: string) => {
            const canvas = document.createElement('canvas');
            canvas.width = 1;
            canvas.height = 1;
            const context = canvas.getContext('2d');
            if (!context) return color;
            context.fillStyle = color;
            return context.fillStyle;
        };
        const reference = document.createElement('span');
        reference.className = referenceClass;
        reference.textContent = 'reference';
        node.parentElement?.appendChild(reference);
        const actual = normalize(getComputedStyle(node).color);
        const expected = normalize(getComputedStyle(reference).color);
        reference.remove();
        return { actual, expected };
    }, utilityClass);
    expect(result.actual, label).toBe(result.expected);
}

/**
 * Proves an element's text colour is exactly the given theme token (`"220 25% 15%"`), i.e. that a token
 * utility such as `text-foreground` resolved against the LIGHT tokens inside the fixed-light island while
 * the app is dark (R10: Tailwind's `--color-*` aliases used to inherit the root's dark answer).
 */
async function expectTextColorToBeHslToken(element: Locator, token: string, label: string) {
    const result = await element.evaluate((node, hslToken) => {
        const normalize = (color: string) => {
            const canvas = document.createElement('canvas');
            canvas.width = 1;
            canvas.height = 1;
            const context = canvas.getContext('2d');
            if (!context) return color;
            context.fillStyle = color;
            return context.fillStyle;
        };
        const reference = document.createElement('span');
        reference.style.color = `hsl(${hslToken})`;
        node.parentElement?.appendChild(reference);
        const actual = normalize(getComputedStyle(node).color);
        const expected = normalize(getComputedStyle(reference).color);
        reference.remove();
        return { actual, expected };
    }, token);
    expect(result.actual, label).toBe(result.expected);
}

async function openGuardianDashboard(page: Page) {
    await page.getByRole('button', { name: 'Open Guardian Dashboard' }).click();
    await expect(page.getByTestId('guardian-dashboard-surface')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Good morning, Guardian!' })).toBeVisible();
}

// ---------------------------------------------------------------------------
// Flow 1
// ---------------------------------------------------------------------------

test('Flow 1 · Offline-first PWA: a standalone manifest with working SVG icons, a same-origin-only service worker, and the Classroom Resilience badge turning Offline Ready on a 390px desk', async ({ page, request }) => {
    test.setTimeout(120_000);

    // ---- The manifest: an installable desk that starts at /demo -------------------------------------
    const manifestResponse = await request.get('/manifest.webmanifest');
    expect(manifestResponse.status(), '/manifest.webmanifest status').toBe(200);
    expect(manifestResponse.headers()['content-type'] ?? '', '/manifest.webmanifest content-type').toMatch(/application\/manifest\+json|application\/json/i);
    const manifest = await manifestResponse.json() as Record<string, unknown>;
    expect(manifest.name).toBe('Word Quest: Infinite Tome');
    expect(manifest.short_name).toBe('Word Quest');
    expect(manifest.start_url).toBe('/demo');
    expect(manifest.display).toBe('standalone');
    expect(manifest.scope).toBe('/');
    const icons = (manifest.icons as Array<{ src: string; sizes?: string; type?: string; purpose?: string }>) ?? [];
    expect(icons.length).toBeGreaterThanOrEqual(2);
    expect(icons.map((icon) => icon.purpose).sort()).toEqual(['any', 'maskable']);
    // Hand-authored vector icons: every declared icon URL really loads, as SVG, with an accessible name.
    for (const icon of icons) {
        expect(icon.src).toMatch(/^\/icons\/.+\.svg$/);
        expect(icon.type).toBe('image/svg+xml');
        const iconResponse = await request.get(icon.src);
        expect(iconResponse.status(), `${icon.src} status`).toBe(200);
        expect(iconResponse.headers()['content-type'] ?? '', `${icon.src} content-type`).toMatch(/image\/svg\+xml/i);
        const svg = (await iconResponse.text()).trim();
        expect(svg.startsWith('<svg'), `${icon.src} is an SVG document`).toBe(true);
        expect(svg).toContain('role="img"');
        expect(svg).toMatch(/<title[\s>]/);
    }

    // ---- The service worker: served as JavaScript, and its text names no external host -----------------
    const workerResponse = await request.get('/sw.js');
    expect(workerResponse.status(), '/sw.js status').toBe(200);
    expect(workerResponse.headers()['content-type'] ?? '', '/sw.js content-type').toMatch(/javascript/i);
    const workerSource = await workerResponse.text();
    for (const fragment of ["addEventListener('fetch'", "self.addEventListener('install'", "self.addEventListener('activate'", 'PRECACHE_URLS', "'/demo'", "'/icons/icon.svg'", "'/_next/static/'"]) {
        expect(workerSource, `public/sw.js should contain ${fragment}`).toContain(fragment);
    }
    // Privacy contract, read from the worker itself: no absolute URL (so no third-party precache), no
    // AI host, and the guards that keep API traffic, credentials and secret-like queries out of Cache Storage.
    expect(workerSource).not.toMatch(/https?:\/\//i);
    expect(workerSource).not.toMatch(AI_HOST_REGEX);
    expect(workerSource).toMatch(/startsWith\('\/api\/'\)/);
    expect(workerSource).toMatch(/has\('authorization'\)/);
    expect(workerSource).toContain('SENSITIVE_QUERY_PARTS');

    // ---- The desk: the badge reports device state only, and goes Offline Ready once the worker is active -----
    const aiRequests = await coldStartMobile(page);
    const badge = page.getByTestId('offline-status-badge');
    await expect(badge).toBeVisible();
    await expect(page.getByTestId('offline-status-row')).toBeVisible();
    await expect(badge).toHaveAttribute('data-online', 'true');
    // Production build on a secure (loopback) origin: the worker registers, installs, and claims the page.
    await expect(badge).toHaveAttribute('data-sw-ready', 'true', { timeout: 20_000 });
    await expect(badge).toHaveAttribute('data-status', 'offline-ready');
    await expect(badge).toContainText('Offline Ready · Local-first');
    await expect(badge).toContainText('离线就绪 · 纯本地运行');
    await expect(badge.locator('span[lang="en"]')).toHaveCount(1);
    await expect(badge.locator('span[lang="zh-CN"]')).toHaveCount(1);
    // While online no live region exists at all, so the desk never chatter-announces connectivity.
    await expect(page.getByTestId('offline-status-announcement')).toHaveCount(0);
    await expectTouchTargetsAtLeast44(page, '[data-testid="offline-status-badge"], [data-testid="seat-switcher-trigger"]');
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'home desk with the Offline Ready resilience badge');

    // ---- Real-browser audit of what the worker actually cached -------------------------------------
    await expect.poll(() => page.evaluate(async (cacheName) => {
        const cache = await caches.open(cacheName);
        return (await cache.keys()).length;
    }, SERVICE_WORKER_CACHE), { timeout: 20_000 }).toBeGreaterThan(5);
    const audit = await page.evaluate(async () => {
        const keys = await caches.keys();
        const cachedUrls: string[] = [];
        for (const key of keys) {
            const cache = await caches.open(key);
            for (const cached of await cache.keys()) cachedUrls.push(cached.url);
        }
        const registrations = await navigator.serviceWorker.getRegistrations();
        return {
            keys,
            cachedUrls,
            scopes: registrations.map((registration) => registration.scope),
            controller: navigator.serviceWorker.controller?.scriptURL ?? null
        };
    });
    const pageOrigin = new URL(page.url()).origin;
    expect(audit.keys).toContain(SERVICE_WORKER_CACHE);
    expect(audit.scopes).toEqual([`${pageOrigin}/`]);
    expect(audit.controller).toBe(`${pageOrigin}/sw.js`);
    const cachedUrls = audit.cachedUrls.map((url) => new URL(url));
    expect(cachedUrls.length).toBeGreaterThan(5);
    for (const url of cachedUrls) {
        expect(url.origin, `only same-origin URLs are cached (${url.href})`).toBe(pageOrigin);
        expect(url.pathname, `never an /api/ path (${url.href})`).not.toMatch(/^\/api(\/|$)/);
        expect(url.search, `never a query string, so never a credential (${url.href})`).toBe('');
        expect(url.href, `never an AI host (${url.href})`).not.toMatch(AI_HOST_REGEX);
    }
    const cachedPathnames = cachedUrls.map((url) => url.pathname);
    for (const precached of ['/demo', '/project', '/manifest.webmanifest', '/icons/icon.svg', '/icons/icon-maskable.svg']) {
        expect(cachedPathnames, `precache ${precached}`).toContain(precached);
    }
    expect(cachedPathnames.some((pathname) => pathname.startsWith('/_next/static/')), 'the hashed app shell is cached').toBe(true);

    expect(aiRequests).toEqual([]);
});

// ---------------------------------------------------------------------------
// Flow 2
// ---------------------------------------------------------------------------

test('Flow 2 · Zero-server share link: a cold tablet loads the shared Bridge chapter from #wqpack= with a calm notice and no reload, a tampered fragment raises an honest alert, and a later valid link still imports — zero AI', async ({ page }) => {
    test.setTimeout(120_000);

    // ---- Cold start straight on a share link, as a tablet that scanned a QR code would -------------------
    // The load counter starts before the very first navigation, so a reload loop on arrival cannot hide.
    await primeSettings(page);
    const aiRequests = blockAiRequests(page);
    await page.setViewportSize({ width: 390, height: 812 });
    const documentLoads = countDocumentLoads(page);
    await page.goto('/demo#wqpack=b:starter-cloudbridge-weather');
    await expect(page.getByRole('heading', { name: 'Local practice is ready' })).toBeVisible();
    const notice = page.getByTestId('pack-notice');
    await expect(notice).toBeVisible();
    await expect(notice).toHaveAttribute('role', 'status');
    await expect(notice).toHaveText('Loaded shared pack: "Cloudbridge Weather Station: Shape-Shifters, Logbooks & Storm Clues" (20 items). It arrived through the link alone — nothing was sent to any server and no AI request was made.');
    await expect(page.getByTestId('pack-error')).toHaveCount(0);
    const playShared = page.getByTestId('play-shared-pack');
    await expect(playShared).toBeVisible();
    await expect(playShared).toContainText('Play the shared pack: Cloudbridge Weather Station: Shape-Shifters, Logbooks & Storm Clues');
    await expectTouchTargetsAtLeast44(page, '[data-testid="play-shared-pack"]');
    // The fragment is consumed exactly once: gone from the address bar, and the document never reloaded.
    await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('');
    await page.waitForTimeout(1500);
    expect(documentLoads(), 'exactly one document load: the arrival navigation').toBe(1);
    expect(await page.evaluate(() => (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming).type)).toBe('navigate');
    // The shared chapter sits beside the shelf, so the shelf itself still lists every later chapter.
    await expect(page.getByTestId('shelf-chapters')).toHaveAttribute('data-chapter-count', '5');
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'desk that imported a shared Bridge chapter from a #wqpack= link');

    // ---- It is the real reviewed pack: one tap starts the chapter, with zero AI ------------------------
    await playShared.click();
    const hud = page.getByTestId('storybook-pack-hud');
    await expect(hud).toBeVisible();
    await expect(hud).toHaveAccessibleName('Storybook restoration');
    await expect(page.getByTestId('storybook-pack-chapter')).toContainText('Cloudbridge Weather Station');
    await expect(page.getByTestId('battle-question-stem')).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'shared Bridge chapter on its first page');

    // ---- A tampered fragment: the same calm, honest error as a bad .wqpack.json, and no crash ------------
    await page.goto('/demo');
    await expect(page.getByRole('heading', { name: 'Local practice is ready' })).toBeVisible();
    const loadsBeforeTamper = documentLoads();
    await page.evaluate(() => { window.location.hash = '#wqpack=invalid-garbage'; });
    const error = page.getByTestId('pack-error');
    await expect(error).toBeVisible();
    await expect(error).toHaveAttribute('role', 'alert');
    await expect(error).toHaveText('That share link is not a valid unit pack (unknown-encoding:in). Nothing was loaded.');
    await expect(notice).toHaveCount(0);
    await expect(playShared).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('');
    await page.waitForTimeout(1500);
    expect(documentLoads(), 'a tampered link never reloads the desk').toBe(loadsBeforeTamper);
    await expect(page.getByRole('heading', { name: 'Local practice is ready' })).toBeVisible();
    await expect(page.getByTestId('offline-status-badge')).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'desk after a tampered #wqpack= fragment');

    // ---- The receiver keeps listening: a valid fragment sent later still imports (hashchange path) -------
    await page.evaluate(() => { window.location.hash = '#wqpack=b:starter-forgotten-letters'; });
    await expect(error).toHaveCount(0);
    await expect(notice).toHaveText('Loaded shared pack: "Archive of Forgotten Letters: Shape-Shifters, Pronouns & Postmark Clues" (20 items). It arrived through the link alone — nothing was sent to any server and no AI request was made.');
    await expect(playShared).toContainText('Play the shared pack: Archive of Forgotten Letters: Shape-Shifters, Pronouns & Postmark Clues');
    await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('');
    await page.waitForTimeout(1500);
    expect(documentLoads(), 'a second valid link never reloads the desk').toBe(loadsBeforeTamper);
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'desk after a second, valid #wqpack= fragment');

    expect(aiRequests).toEqual([]);
});

// ---------------------------------------------------------------------------
// Flow 3
// ---------------------------------------------------------------------------

test('Flow 3 · Educator Studio: the zero-key Passage Drafter, a step-by-step sign-off with honest progress and zero PII fields, a share link that a second tab imports, and the IRB cohort export locked below 3 receipts', async ({ page, context }) => {
    test.setTimeout(150_000);
    const aiRequests = await coldStartMobile(page);
    await openGuardianDashboard(page);
    await page.getByRole('tab', { name: 'Pack Studio' }).click();
    await expect(page.getByTestId('educator-pack-studio')).toBeVisible();

    // ---- The third source: the Passage Drafter, empty until a passage is drafted -----------------------
    await page.getByTestId('studio-source-passage').click();
    await expect(page.getByTestId('studio-source-passage')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('studio-source-golden')).toHaveAttribute('aria-pressed', 'false');
    const draftPanel = page.getByTestId('passage-draft-panel');
    await expect(draftPanel).toBeVisible();
    await expect(draftPanel).toHaveAttribute('data-export-private', 'true');
    await expect(draftPanel).toContainText('Passage-to-Pack Draft Assistant');
    await expect(draftPanel).toContainText('Zero AI · On this device');
    await expect(draftPanel).toContainText('Nothing is uploaded and no AI is used.');
    await expect(page.getByTestId('studio-passage-empty')).toBeVisible();
    await expect(page.getByTestId('open-signoff-queue')).toBeDisabled();
    await expect(page.getByTestId('passage-privacy-warning')).toHaveCount(0);
    await expect(page.getByTestId('passage-privacy-reminder')).toContainText('never paste student names, emails, or phone numbers');

    // ---- Sample 1 (synthetic): loaded verbatim, so no privacy warning ----------------------------------
    await page.getByTestId('passage-sample-0').click();
    await expect(page.getByTestId('passage-sample-0')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('passage-draft-input')).toHaveValue(/kite festival by the river/);
    await expect(page.getByTestId('passage-privacy-warning')).toHaveCount(0);

    // ---- Generate, with zero AI: drafts across all four mechanics land in the ordinary item list ----------
    await page.getByTestId('generate-passage-draft').click();
    const draftStatus = page.getByTestId('passage-draft-status');
    await expect(draftStatus).toBeVisible();
    await expect(draftStatus).toHaveAttribute('role', 'status');
    await expect(draftStatus).toHaveAttribute('data-state', 'ready');
    const draftedCount = Number(await draftStatus.getAttribute('data-items'));
    expect(draftedCount).toBeGreaterThanOrEqual(6);
    await expect(draftStatus).toHaveAttribute('data-mechanics', '4');
    await expect(draftStatus).toContainText(`Generated ${draftedCount} practice drafts across 4 mechanics`);
    for (const mechanic of ['spot-fix', 'sentence-build', 'evidence-highlight', 'listen-first']) {
        await expect(page.getByTestId(`passage-draft-mechanic-${mechanic}`)).toBeVisible();
    }
    await expect(page.getByTestId('studio-passage-empty')).toHaveCount(0);
    await expect(page.getByTestId('passage-draft-current-count')).toContainText(`${draftedCount} drafts in the list below`);
    await expect(page.locator('[data-testid="studio-items"] > li')).toHaveCount(draftedCount);
    const pendingPills = page.locator('[data-testid="studio-items"] [data-testid^="studio-signoff-pill-"][data-state="pending"]');
    const approvedPills = page.locator('[data-testid="studio-items"] [data-testid^="studio-signoff-pill-"][data-state="approved"]');
    await expect(pendingPills).toHaveCount(draftedCount);
    await expect(approvedPills).toHaveCount(0);
    // Every draft is practice an educator must still vouch for: nothing arrives pre-approved or pre-stamped.
    await expect(page.locator('[data-testid="studio-items"]')).toContainText('practice · educator-edited');
    await expect(page.locator('[data-testid="studio-items"]')).not.toContainText('educator-approved');
    await expect(page.getByTestId('studio-title')).toHaveValue('The Kite Festival');
    const signOffButton = page.getByTestId('open-signoff-queue');
    await expect(signOffButton).toBeEnabled();
    await expect(signOffButton).toContainText(`Sign-Off: 0 / ${draftedCount} approved`);
    await expect(page.getByTestId('studio-signoff-status')).toHaveAttribute('data-state', 'pending');
    await expectTouchTargetsAtLeast44(page, [
        '[data-testid^="studio-source-"]',
        '[data-testid="passage-sample-0"]',
        '[data-testid="generate-passage-draft"]',
        '[data-testid="open-signoff-queue"]'
    ].join(', '));
    await expectNoHorizontalOverflow(page);
    await expectNoContentClippedHorizontally(page, '[data-testid="guardian-dashboard-surface"]', 'Pack Studio with a drafted passage');
    await expectNoSeriousAxeViolations(page, 'Pack Studio with zero-key passage drafts');

    // ---- The step-by-step Educator Sign-Off Queue: one item at a time, with its automatic checks ---------
    await signOffButton.click();
    const signOff = page.getByTestId('signoff-modal');
    await expect(signOff).toBeVisible();
    await expect(signOff).toHaveRole('dialog');
    await expect(signOff).toHaveAccessibleName('Educator Sign-Off Queue');
    await expect(page.getByTestId('signoff-close')).toBeFocused();
    await expect(page.getByTestId('signoff-position')).toHaveText(`Item 1 of ${draftedCount}`);
    await expect(page.getByTestId('signoff-queue-progress')).toHaveText(`Sign-Off: 0 / ${draftedCount} approved`);
    await expect(page.getByTestId('signoff-approval-state')).toHaveAttribute('data-state', 'pending');
    await expect(page.getByTestId('signoff-all-approved')).toHaveCount(0);
    await expect(page.getByTestId('signoff-stem')).toBeVisible();
    await expect(page.locator('[data-testid^="signoff-option-"][data-answer="true"]')).toHaveCount(1);
    await expect(page.getByTestId('signoff-hint')).toBeVisible();
    await expect(page.getByTestId('signoff-explanation')).toBeVisible();
    await expect(page.locator('[data-testid="signoff-coaching"] > li[data-state="bilingual"]')).not.toHaveCount(0);
    await expect(page.locator('[data-testid^="signoff-check-"]')).toHaveCount(5);
    expect(await page.locator('[data-testid^="signoff-check-"][data-state="pass"]').count(), 'passing checks').toBeGreaterThan(0);
    await expect(page.locator('[data-testid^="signoff-check-"][data-state="blocking"]')).toHaveCount(0);
    await expect(page.getByTestId('signoff-blocked')).toHaveCount(0);
    await expect(page.getByTestId('signoff-privacy')).toContainText('approvals are anonymous local workflow stamps');
    await expect(page.getByTestId('signoff-privacy')).toContainText('No teacher name, email, school, or device detail is stored or exported');
    // Zero PII: the queue holds no form field of any kind, and there is no "approve all" shortcut.
    await expect(signOff.locator('input, textarea, select, [contenteditable="true"]')).toHaveCount(0);
    await expect(signOff).not.toContainText(/approve all|approve every/i);
    await expect(page.getByTestId('signoff-approve-item')).toBeEnabled();
    await expect(page.getByTestId('signoff-approve-item')).toHaveText('Approve This Item');
    await expectTouchTargetsAtLeast44(page, [
        '[data-testid="signoff-close"]',
        '[data-testid="signoff-previous"]',
        '[data-testid="signoff-next"]',
        '[data-testid="signoff-next-unapproved"]',
        '[data-testid="signoff-approve-item"]',
        '[data-testid="signoff-edit-item"]'
    ].join(', '));
    await expectNoContentClippedHorizontally(page, '[data-testid="signoff-modal"]', 'Educator Sign-Off Queue');
    await expectNoSeriousAxeViolations(page, 'Educator Sign-Off Queue on its first item');

    // ---- Approve exactly one item: honest progress, the queue steps to the next item still waiting -------
    await page.getByTestId('signoff-approve-item').click();
    await expect(page.getByTestId('signoff-position')).toHaveText(`Item 2 of ${draftedCount}`);
    await expect(page.getByTestId('signoff-queue-progress')).toHaveText(`Sign-Off: 1 / ${draftedCount} approved`);
    await expect(page.getByTestId('signoff-approval-state')).toHaveAttribute('data-state', 'pending');
    await expect(page.getByTestId('signoff-all-approved')).toHaveCount(0);
    await expect(page.getByTestId('signoff-next-unapproved')).toBeEnabled();
    // Going back shows the first item as approved, with Revoke in place of Approve.
    await page.getByTestId('signoff-previous').click();
    await expect(page.getByTestId('signoff-position')).toHaveText(`Item 1 of ${draftedCount}`);
    await expect(page.getByTestId('signoff-approval-state')).toHaveAttribute('data-state', 'approved');
    await expect(page.getByTestId('signoff-approve-item')).toHaveCount(0);
    await expect(page.getByTestId('signoff-revoke-item')).toBeVisible();
    await expect(signOff.locator('input, textarea, select, [contenteditable="true"]')).toHaveCount(0);
    await expectNoContentClippedHorizontally(page, '[data-testid="signoff-modal"]', 'Educator Sign-Off Queue after one approval');
    await expectNoSeriousAxeViolations(page, 'Educator Sign-Off Queue after one approval');

    // ---- Back in the studio: the pill, the count and the status all say the same honest thing -------------
    await page.getByTestId('signoff-close').click();
    await expect(page.getByTestId('signoff-backdrop')).toHaveCount(0);
    await expect(signOffButton).toBeFocused();
    await expect(signOffButton).toContainText(`Sign-Off: 1 / ${draftedCount} approved`);
    const studioStatus = page.getByTestId('studio-signoff-status');
    await expect(studioStatus).toHaveAttribute('data-state', 'partial');
    await expect(studioStatus).toHaveText(`${draftedCount - 1} of ${draftedCount} items still need your review · exports stay below educator-approved`);
    await expect(approvedPills).toHaveCount(1);
    await expect(approvedPills).toHaveText('Approved');
    await expect(pendingPills).toHaveCount(draftedCount - 1);

    // ---- Zero-server share panel: a live #wqpack= link for exactly this pack, with no QR service ------------
    const sharePanel = page.getByTestId('pack-share-panel');
    await expect(sharePanel).toBeVisible();
    await expect(sharePanel).toHaveAttribute('data-export-private', 'true');
    await expect(sharePanel).toHaveAttribute('data-encoding', 'custom');
    const shareLink = await page.getByTestId('share-link-input').inputValue();
    expect(shareLink.startsWith(`${new URL(page.url()).origin}/demo#wqpack=`)).toBe(true);
    expect(shareLink.slice(shareLink.indexOf('#wqpack=') + '#wqpack='.length)).toMatch(/^[uz]:[A-Za-z0-9_-]+$/);
    await expect(sharePanel.getByRole('status')).toHaveCount(1);
    await expect(page.getByTestId('share-copy-status')).toHaveAttribute('data-state', 'idle');
    await expect(page.getByTestId('pack-share-kind')).toContainText('Custom pack: a compressed bundle of the lesson content');
    await expect(page.getByTestId('pack-share-kind')).toContainText(`${draftedCount} items`);
    await expect(page.getByTestId('pack-share-privacy')).toContainText('never send it to a server');
    // A link past the camera limit gets no code and says so in words; a scannable one gets a real offline SVG.
    const qrCount = await page.getByTestId('pack-share-qr').count();
    const omittedCount = await page.getByTestId('pack-share-qr-omitted').count();
    expect(qrCount + omittedCount, 'exactly one of QR code / honest omission').toBe(1);
    if (qrCount === 1) {
        await expect(page.getByTestId('pack-share-qr').locator('svg')).toHaveCount(1);
    } else {
        await expect(page.getByTestId('pack-share-qr-omitted')).toContainText('No QR code for this pack');
    }
    await expectTouchTargetsAtLeast44(page, '[data-testid="pack-share-toggle"], [data-testid="copy-share-link"]');
    await expectNoContentClippedHorizontally(page, '[data-testid="guardian-dashboard-surface"]', 'Pack Studio after one approval');
    await expectNoSeriousAxeViolations(page, 'Pack Studio with one approved draft and its share link');

    // ---- The link really is zero-server: a second tab imports it as the same pack, through the same gate ----
    const receiverAiRequests: string[] = [];
    const receiver = await context.newPage();
    try {
        await receiver.setViewportSize({ width: 390, height: 812 });
        receiver.on('request', (req) => { if (AI_HOST_REGEX.test(req.url())) receiverAiRequests.push(req.url()); });
        await receiver.route(AI_HOST_REGEX, (route) => route.abort());
        await receiver.goto(shareLink);
        await expect(receiver.getByRole('heading', { name: 'Local practice is ready' })).toBeVisible();
        await expect(receiver.getByTestId('pack-notice')).toHaveText(`Loaded shared pack: "The Kite Festival" (${draftedCount} items). It arrived through the link alone — nothing was sent to any server and no AI request was made.`);
        await expect(receiver.getByTestId('pack-error')).toHaveCount(0);
        await expect(receiver.getByTestId('play-shared-pack')).toContainText('Play the shared pack: The Kite Festival');
        await expect.poll(() => receiver.evaluate(() => window.location.hash)).toBe('');
        await expectNoHorizontalOverflow(receiver);
    } finally {
        await receiver.close();
    }

    // ---- A deselected item is still text an educator reads: the "Clear all" state keeps AA on the whole panel -----
    await page.getByRole('button', { name: 'Clear all' }).click();
    await expect(page.locator('[data-testid="studio-items"] > li label[data-enabled="false"]')).toHaveCount(draftedCount);
    await expectNoContentClippedHorizontally(page, '[data-testid="guardian-dashboard-surface"]', 'Pack Studio after Clear all');
    await expectNoSeriousAxeViolations(page, 'Pack Studio after Clear all: deselected items stay readable');
    await page.getByRole('button', { name: 'Select all' }).click();
    await expect(page.locator('[data-testid="studio-items"] > li label[data-enabled="true"]')).toHaveCount(draftedCount);

    // ---- Classroom Summary: the IRB cohort export stays locked below 3 anonymous receipts ------------------
    await page.getByRole('tab', { name: 'Class Heatmap' }).click();
    await expect(page.getByTestId('classroom-summary')).toBeVisible();
    const cohort = page.getByTestId('cohort-research-export');
    await expect(cohort).toBeVisible();
    const cohortStatus = page.getByTestId('cohort-research-export-status');
    await expect(cohortStatus).toContainText('Locked: at least 3 anonymous receipts are needed before a cohort table can be exported (0 loaded).');
    await expect(cohortStatus).toContainText('nothing is written');
    await expect(page.getByTestId('export-cohort-csv')).toBeDisabled();
    await expect(page.getByTestId('export-cohort-jsonl')).toBeDisabled();
    await expect(page.getByTestId('cohort-export-message')).toHaveCount(0);
    await expect(page.getByTestId('cohort-research-export-reminder')).toContainText('no names or individual rows');

    // Two valid anonymous receipts are enough for the heatmap rows, and still not enough for a cohort row.
    const today = new Date().toISOString().slice(0, 10);
    await page.getByTestId('classroom-file-input').setInputFiles([
        { name: 'receipt-a.json', mimeType: 'application/json', buffer: Buffer.from(syntheticReceipt(0, today)) },
        { name: 'receipt-b.json', mimeType: 'application/json', buffer: Buffer.from(syntheticReceipt(1, today)) }
    ]);
    await expect(page.getByTestId('classroom-loaded')).toHaveText('2 valid receipts loaded');
    await expect(page.getByTestId('classroom-receipts-count')).toContainText('2');
    await expect(cohortStatus).toContainText('Locked: at least 3 anonymous receipts are needed before a cohort table can be exported (2 loaded).');
    await expect(cohortStatus).toContainText('nothing is written');
    await expect(page.getByTestId('export-cohort-csv')).toBeDisabled();
    await expect(page.getByTestId('export-cohort-jsonl')).toBeDisabled();
    await expect(page.getByTestId('cohort-export-message')).toHaveCount(0);
    await expect(cohort).toContainText('not a high-stakes grade');
    await expectTouchTargetsAtLeast44(page, '[data-testid="cohort-research-export"] button');
    await expectNoContentClippedHorizontally(page, '[data-testid="guardian-dashboard-surface"]', 'Class Heatmap with the locked cohort export');
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'Class Heatmap with the cohort export locked below 3 receipts');

    expect(receiverAiRequests).toEqual([]);
    expect(aiRequests).toEqual([]);
});

// ---------------------------------------------------------------------------
// Flow 4
// ---------------------------------------------------------------------------

test('Flow 4 · Shared tablet: Bridge Track filtering, anonymous seat switching with visibly separate Memory Echoes, Dark Theme + Reading Comfort on <html>, and a Guardian Dashboard that stays light and AA while the app is dark', async ({ page, context }) => {
    test.setTimeout(180_000);
    const aiRequests = await coldStartMobile(page);
    const html = page.locator('html');

    // ---- The Storybook Shelf narrows to the Bridge Track and back ------------------------------------
    const shelf = page.getByTestId('storybook-shelf');
    await expect(shelf).toHaveAttribute('data-track-filter', 'all');
    await expect(page.getByTestId('shelf-chapters')).toHaveAttribute('data-chapter-count', '5');
    await expect(page.getByTestId('shelf-filter-all')).toHaveAttribute('aria-pressed', 'true');
    await expectTouchTargetsAtLeast44(page, '[data-testid^="shelf-filter-"]');
    await page.getByTestId('shelf-filter-bridge').click();
    await expect(page.getByTestId('shelf-filter-bridge')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('shelf-filter-all')).toHaveAttribute('aria-pressed', 'false');
    await expect(shelf).toHaveAttribute('data-track-filter', 'bridge');
    await expect(page.getByTestId('shelf-chapters')).toHaveAttribute('data-chapter-count', '2');
    const cloudbridge = page.getByTestId('play-starter-pack-starter-cloudbridge-weather');
    const forgottenLetters = page.getByTestId('play-starter-pack-starter-forgotten-letters');
    await expect(cloudbridge).toBeVisible();
    await expect(cloudbridge).toContainText('Chapter 5');
    await expect(cloudbridge).toContainText('Cloudbridge Weather Station');
    await expect(cloudbridge).toHaveAttribute('data-track', 'bridge');
    await expect(page.getByTestId('shelf-track-starter-cloudbridge-weather')).toHaveText('Bridge');
    await expect(forgottenLetters).toBeVisible();
    await expect(forgottenLetters).toContainText('Chapter 6');
    await expect(forgottenLetters).toContainText('Archive of Forgotten Letters');
    for (const foundationsChapter of ['starter-moonlit-botanical-observatory', 'starter-harbor-of-whispering-maps', 'starter-lantern-market']) {
        await expect(page.getByTestId(`play-starter-pack-${foundationsChapter}`)).toHaveCount(0);
    }
    await expectNoHorizontalOverflow(page);
    await page.getByTestId('shelf-filter-foundations').click();
    await expect(page.getByTestId('shelf-chapters')).toHaveAttribute('data-chapter-count', '3');
    await expect(page.getByTestId('play-starter-pack-starter-lantern-market')).toBeVisible();
    await expect(cloudbridge).toHaveCount(0);
    await page.getByTestId('shelf-filter-all').click();
    await expect(page.getByTestId('shelf-chapters')).toHaveAttribute('data-chapter-count', '5');
    await expect(cloudbridge).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'desk with the full six-chapter shelf');

    // ---- A returning learner on the Default Desk: two Memory Echoes are due --------------------------
    await seedStore(page, 'learningEvents', seatIsolationEvents(Date.now()));
    await page.goto('/demo');
    await expect(page.getByTestId('memory-echo-card')).toBeVisible();
    await expect(page.getByTestId('memory-echo-count')).toHaveText('2 ready');

    // ---- The Seat Switcher: anonymous by construction, with no free-text name field anywhere ------------
    const seatTrigger = page.getByTestId('seat-switcher-trigger');
    await expect(seatTrigger).toHaveAttribute('data-seat', 'seat-default');
    await expect(seatTrigger).toContainText('Default Desk');
    await seatTrigger.click();
    const seatDialog = page.getByTestId('seat-switcher-dialog');
    await expect(seatDialog).toBeVisible();
    await expect(seatDialog).toHaveRole('dialog');
    await expect(seatDialog).toHaveAccessibleName('Who is at this desk?');
    await expect(seatDialog).toHaveAttribute('data-reduced-motion', 'true');
    await expect(page.getByTestId('seat-privacy-banner')).toContainText('No real student names are ever stored');
    await expect(seatDialog).toHaveAttribute('data-view', 'seats');
    // Zero free-text: no text input, no textarea, no select, nothing editable. A name cannot be typed here.
    await expect(seatDialog.locator('input, textarea, select, [contenteditable="true"]')).toHaveCount(0);
    await expect(page.getByTestId('seat-grid').getByRole('button')).toHaveCount(6);
    for (const seat of ['seat-default', 'seat-owl', 'seat-fox', 'seat-otter', 'seat-robin', 'seat-turtle']) {
        await expect(page.getByTestId(`select-seat-${seat}`)).toBeVisible();
    }
    await expect(page.getByTestId('select-seat-seat-default')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('active-seat-tag-seat-default')).toHaveText('Current seat');
    await expect(page.getByTestId('select-seat-seat-owl')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('seat-switch-error')).toHaveCount(0);
    await expectTouchTargetsAtLeast44(page, [
        '[data-testid="seat-switcher-close"]',
        '[data-testid^="select-seat-"]',
        '[data-testid="seat-reset-trigger"]'
    ].join(', '));
    await expectNoContentClippedHorizontally(page, '[data-testid="seat-switcher-dialog"]', 'Seat Switcher');
    await expectNoSeriousAxeViolations(page, 'Seat Switcher with six anonymous seats');

    // ---- Hand the desk to the Owl Seat: the desk restarts on a fresh, separate learner record -----------
    const owlReload = page.waitForEvent('load');
    await page.getByTestId('select-seat-seat-owl').click();
    await owlReload;
    await expect(page.getByRole('heading', { name: 'Local practice is ready' })).toBeVisible();
    await expect(seatTrigger).toHaveAttribute('data-seat', 'seat-owl');
    await expect(seatTrigger).toContainText('Owl Seat');
    await expect(seatTrigger).toHaveAttribute('title', 'Owl Seat · 猫头鹰席位');
    await expect(page.getByTestId('seat-switcher-backdrop')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('word-quest-active-seat'))).toBe('seat-owl');
    // The Owl Seat owns its own IndexedDB database beside the Default Desk's, with zero schema change.
    const databases = await page.evaluate(async () => (await indexedDB.databases()).map((database) => database.name));
    expect(databases).toContain('WordQuestDB');
    expect(databases).toContain('WordQuestDB__seat-owl');
    // Isolation is visible on the desk: the Default Desk's two due echoes do not follow the learner.
    await expect(page.getByTestId('memory-echo-card')).toHaveCount(0);
    await expect(page.getByTestId('launch-memory-echo')).toHaveCount(0);
    // Shared device settings were never touched: the theme is still the light one this test started with.
    await expect(html).not.toHaveClass(/\bdark\b/);
    await expect(page.getByTestId('offline-status-badge')).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'desk after handing over to the Owl Seat');

    // ---- Back to the Default Desk: its own Memory Echoes are right where they were ---------------------
    await seatTrigger.click();
    await expect(page.getByTestId('select-seat-seat-owl')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('active-seat-tag-seat-owl')).toBeVisible();
    const defaultReload = page.waitForEvent('load');
    await page.getByTestId('select-seat-seat-default').click();
    await defaultReload;
    await expect(page.getByRole('heading', { name: 'Local practice is ready' })).toBeVisible();
    await expect(seatTrigger).toHaveAttribute('data-seat', 'seat-default');
    await expect(seatTrigger).toContainText('Default Desk');
    expect(await page.evaluate(() => localStorage.getItem('word-quest-active-seat'))).toBe('seat-default');
    await expect(page.getByTestId('memory-echo-card')).toBeVisible();
    await expect(page.getByTestId('memory-echo-count')).toHaveText('2 ready');

    // ---- Dark Theme AND Reading Comfort: both land on <html>, and the reading typography really changes ----
    const shelfHintSelector = '[data-testid="storybook-shelf"] > p';
    const shelfHintBefore = await readTypography(page, shelfHintSelector);
    expect(shelfHintBefore, 'the shelf hint is rendered').not.toBeNull();
    expect(shelfHintBefore!.lineHeightRatio).toBeLessThan(1.7);
    expect(Math.abs(shelfHintBefore!.letterSpacingPx)).toBeLessThan(0.1);
    await page.getByRole('button', { name: 'Open settings' }).click();
    const settings = page.getByRole('dialog', { name: 'Settings' });
    await expect(settings).toBeVisible();
    // Every control in this dialog is named by its visible text (R10: the model <select> used to have no
    // name at all, a critical axe `select-name` violation no earlier flow had ever scanned for).
    await expect(settings.getByRole('combobox', { name: 'AI Model' })).toBeVisible();
    await expect(settings.getByRole('group', { name: 'Language' })).toBeVisible();
    await expect(settings.getByRole('group', { name: 'Theme' })).toBeVisible();
    await expect(settings.getByRole('group', { name: 'Sound Effects' })).toBeVisible();
    await expect(settings.getByRole('group', { name: 'Narration (TTS)' })).toBeVisible();
    await expect(settings.getByRole('group', { name: 'API Provider' })).toBeVisible();
    await settings.getByRole('group', { name: 'Theme' }).getByRole('button', { name: 'Dark', exact: true }).click();
    await expect(html).toHaveClass(/\bdark\b/);
    const comfortToggle = page.getByTestId('toggle-reading-comfort');
    await expect(comfortToggle).toHaveAttribute('role', 'switch');
    await expect(settings.getByRole('switch', { name: 'Reading Comfort' })).toHaveAttribute('data-testid', 'toggle-reading-comfort');
    await expect(comfortToggle).toHaveAttribute('aria-checked', 'false');
    await expect(comfortToggle).toBeEnabled();
    await comfortToggle.click();
    await expect(comfortToggle).toHaveAttribute('aria-checked', 'true');
    await expect(html).toHaveClass(/\breading-comfort\b/);
    await expect(html).toHaveClass(/\bdark\b/);
    await expectNoSeriousAxeViolations(page, 'Settings dialog in dark theme with Reading Comfort switched on');
    await page.getByRole('button', { name: 'Close settings' }).click();
    await expect(settings).toHaveCount(0);
    const htmlClass = await html.getAttribute('class');
    expect(htmlClass?.split(/\s+/).filter(Boolean).sort()).toEqual(['dark', 'reading-comfort']);
    const shelfHintAfter = await readTypography(page, shelfHintSelector);
    expect(shelfHintAfter, 'the shelf hint is still rendered').not.toBeNull();
    expect(shelfHintAfter!.lineHeightRatio, 'Reading Comfort line height').toBeGreaterThanOrEqual(1.7);
    expect(shelfHintAfter!.letterSpacingPx, 'Reading Comfort letter spacing').toBeGreaterThanOrEqual(0.3);
    expect(shelfHintAfter!.wordSpacingPx, 'Reading Comfort word spacing').toBeGreaterThanOrEqual(1.2);
    // Both are presentational settings on the existing settings key: nothing else about the profile changed.
    const savedSettings = await page.evaluate(() => JSON.parse(localStorage.getItem('word-quest-settings') ?? '{}') as { state?: Record<string, unknown> });
    expect(savedSettings.state).toMatchObject({ theme: 'dark', readingComfortMode: true, apiKey: '', language: 'en' });
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'home desk in dark theme with Reading Comfort');

    // ---- A Bridge chapter in dark + Reading Comfort, in a second tab: the settings persisted, and the -----
    // ---- reading surfaces really get the comfort metrics                                                   ----
    const battleAiRequests: string[] = [];
    const battleTab = await context.newPage();
    try {
        await battleTab.setViewportSize({ width: 390, height: 812 });
        await battleTab.emulateMedia({ reducedMotion: 'reduce' });
        battleTab.on('request', (req) => { if (AI_HOST_REGEX.test(req.url())) battleAiRequests.push(req.url()); });
        await battleTab.route(AI_HOST_REGEX, (route) => route.abort());
        // This tab was never primed by the harness: whatever <html> carries here was persisted by the first tab.
        await battleTab.goto('/demo');
        await expect(battleTab.getByRole('heading', { name: 'Local practice is ready' })).toBeVisible();
        const battleHtmlClass = await battleTab.locator('html').getAttribute('class');
        expect(battleHtmlClass?.split(/\s+/).filter(Boolean).sort()).toEqual(['dark', 'reading-comfort']);
        await battleTab.getByTestId('play-starter-pack-starter-cloudbridge-weather').click();
        await expect(battleTab.getByTestId('storybook-pack-hud')).toBeVisible();
        await expect(battleTab.getByTestId('storybook-pack-chapter')).toContainText('Cloudbridge Weather Station');
        await expect(battleTab.getByTestId('battle-question-stem')).toHaveAttribute('data-reading-comfort', 'heading');
        const stemTypography = await readTypography(battleTab, '[data-testid="battle-question-stem"]');
        expect(stemTypography, 'the question stem is rendered').not.toBeNull();
        expect(stemTypography!.lineHeightRatio, 'the stem heading gets air (1.4, not leading-tight 1.25)').toBeGreaterThanOrEqual(1.35);
        expect(stemTypography!.lineHeightRatio).toBeLessThanOrEqual(1.5);
        expect(stemTypography!.letterSpacingPx).toBeGreaterThanOrEqual(0.5);
        const comfortText = battleTab.locator('[data-reading-comfort="text"]');
        await expect(comfortText.first()).toBeAttached();
        expect(await comfortText.count()).toBeGreaterThan(0);
        const comfortTypography = await comfortText.first().evaluate((element) => {
            const style = getComputedStyle(element);
            return { lineHeightRatio: parseFloat(style.lineHeight) / parseFloat(style.fontSize), letterSpacingPx: parseFloat(style.letterSpacing) };
        });
        expect(comfortTypography.lineHeightRatio, 'a reading surface under Reading Comfort').toBeGreaterThanOrEqual(1.7);
        expect(comfortTypography.letterSpacingPx).toBeGreaterThan(0);
        await expectNoHorizontalOverflow(battleTab);
        await expectNoSeriousAxeViolations(battleTab, 'Bridge chapter battle page in dark theme with Reading Comfort');
    } finally {
        await battleTab.close();
    }

    // ---- The Guardian Dashboard while the app is dark: a fixed-light island that keeps the AA light tokens --
    await expect(page.getByRole('heading', { name: 'Local practice is ready' })).toBeVisible();
    await expect(html).toHaveClass(/\bdark\b/);
    await openGuardianDashboard(page);
    const surface = page.getByTestId('guardian-dashboard-surface');
    await expect(surface).toHaveAttribute('data-light-surface', 'true');
    await expect(page.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
    // `.dark` is still on <html> (the island opts out; it never switches the app back), yet the island resolves
    // the light tokens: the deep indigo `--primary` and the AA `--muted-foreground`, not the dark theme's violet.
    await expect(html).toHaveClass(/\bdark\b/);
    const tokens = await page.evaluate(() => {
        const read = (element: Element, name: string) => getComputedStyle(element).getPropertyValue(name).trim();
        const dashboard = document.querySelector('[data-testid="guardian-dashboard-surface"]');
        const root = document.documentElement;
        return dashboard ? {
            surfacePrimary: read(dashboard, '--primary'),
            surfaceMutedForeground: read(dashboard, '--muted-foreground'),
            surfaceForeground: read(dashboard, '--foreground'),
            // The Tailwind aliases every token utility really reads (`text-foreground` is `var(--color-foreground)`).
            surfaceColorPrimary: read(dashboard, '--color-primary'),
            surfaceColorMutedForeground: read(dashboard, '--color-muted-foreground'),
            surfaceColorForeground: read(dashboard, '--color-foreground'),
            surfaceColorBackground: read(dashboard, '--color-background'),
            rootPrimary: read(root, '--primary'),
            rootMutedForeground: read(root, '--muted-foreground'),
            rootColorForeground: read(root, '--color-foreground')
        } : null;
    });
    expect(tokens).not.toBeNull();
    expect(tokens!.rootPrimary, 'the app itself is dark').toBe('263 70% 60%');
    expect(tokens!.rootMutedForeground).toBe('215 20% 65%');
    expect(tokens!.rootColorForeground, 'the root alias carries the dark foreground').toBe('hsl(210 40% 98%)');
    expect(tokens!.surfacePrimary, 'the island keeps the light primary').toBe('235 60% 52%');
    expect(tokens!.surfaceMutedForeground).toBe('215 19% 35%');
    expect(tokens!.surfaceForeground).toBe('220 25% 15%');
    // R10: the aliases are re-declared on the island, so they resolve against the island's own light tokens
    // instead of inheriting the root's finished dark colours (which painted the educator headings 1:1).
    expect(tokens!.surfaceColorPrimary, 'text-primary inside the island is the light indigo').toBe('hsl(235 60% 52%)');
    expect(tokens!.surfaceColorMutedForeground, 'text-muted-foreground inside the island is the AA light slate').toBe('hsl(215 19% 35%)');
    expect(tokens!.surfaceColorForeground, 'text-foreground inside the island is the light ink').toBe('hsl(220 25% 15%)');
    expect(tokens!.surfaceColorBackground, 'bg-background inside the island is the warm ivory').toBe('hsl(45 30% 97%)');
    // The island's tokens are WCAG AA on the dashboard's own white and tinted slate surfaces (the light
    // `--primary` is about 7:1 on white; the dark theme's violet would fall below 4.5:1 on a slate chip).
    expect(contrastOfHslTokenOnHex(tokens!.surfacePrimary, '#ffffff')).toBeGreaterThanOrEqual(7);
    expect(contrastOfHslTokenOnHex(tokens!.surfacePrimary, '#f1f5f9')).toBeGreaterThanOrEqual(4.5);
    expect(contrastOfHslTokenOnHex(tokens!.surfaceMutedForeground, '#f1f5f9')).toBeGreaterThanOrEqual(4.5);
    expect(contrastOfHslTokenOnHex(tokens!.surfaceForeground, '#f8fafc')).toBeGreaterThanOrEqual(4.5);
    await expectNoContentClippedHorizontally(page, '[data-testid="guardian-dashboard-surface"]', 'Guardian Dashboard overview in dark theme');
    await expectNoSeriousAxeViolations(page, 'Guardian Dashboard overview while the app is dark');

    // ---- `dark:` utilities inside the island must not apply: light ink stays exactly the light ink -----------
    await page.getByRole('tab', { name: 'Pack Studio' }).click();
    await expect(page.getByTestId('educator-pack-studio')).toBeVisible();
    await expect(html).toHaveClass(/\bdark\b/);
    // `text-amber-800 dark:text-amber-200`: a leaked dark variant would paint near-white amber on white here.
    await expectTextColorMatchesUtility(page.getByTestId('studio-privacy'), 'text-amber-800', 'the privacy reminder keeps its light amber ink');
    // `text-slate-600 dark:text-foreground/80`: slate ink, not the dark theme's foreground.
    await expectTextColorMatchesUtility(page.locator('[data-testid="studio-signoff"] p').first(), 'text-slate-600', 'the sign-off explainer keeps its slate ink');
    // R10: token utilities inside the island resolve against the LIGHT tokens. The "Pack Studio" heading
    // (`text-foreground`) and the first item's stem used to inherit the root's dark foreground: near-white on
    // the light panel, 1:1, invisible — and axe filed it as "incomplete", which a violations-only gate ignores.
    const studio = page.getByTestId('educator-pack-studio');
    await expect(studio.getByRole('heading', { level: 2 })).toHaveText('Pack Studio');
    await expectTextColorToBeHslToken(studio.getByRole('heading', { level: 2 }), '220 25% 15%', 'the Pack Studio heading is the light ink, not the dark theme\'s near-white');
    await expectTextColorToBeHslToken(page.locator('[data-testid="studio-items"] > li p.text-foreground').first(), '220 25% 15%', 'the first item stem is the light ink');
    await expectTouchTargetsAtLeast44(page, '[data-testid^="studio-source-"], [data-testid^="studio-starter-"]');
    await expectNoContentClippedHorizontally(page, '[data-testid="guardian-dashboard-surface"]', 'Pack Studio while the app is dark');
    await expectNoSeriousAxeViolations(page, 'Pack Studio while the app is dark: dark utilities stay out of the light island');

    // ---- The Class Heatmap is an island tab too: same proof, same whole-panel scan --------------------------
    await page.getByRole('tab', { name: 'Class Heatmap' }).click();
    const heatmap = page.getByTestId('classroom-summary');
    await expect(heatmap).toBeVisible();
    await expect(html).toHaveClass(/\bdark\b/);
    await expectTextColorToBeHslToken(heatmap.getByRole('heading', { level: 2 }), '220 25% 15%', 'the Class Heatmap heading is the light ink');
    await expectTouchTargetsAtLeast44(page, '[data-testid="classroom-summary"] button');
    await expectNoContentClippedHorizontally(page, '[data-testid="guardian-dashboard-surface"]', 'Class Heatmap while the app is dark');
    await expectNoSeriousAxeViolations(page, 'Class Heatmap while the app is dark: the empty, locked export on the light island');

    // ---- The portalled Educator Sign-Off Queue follows the dark theme: it must be AA on its own dark surfaces ----
    // (It is rendered at <body> level, outside the island, so both its tokens and its `dark:` utilities apply.)
    await page.getByRole('tab', { name: 'Pack Studio' }).click();
    await expect(page.getByTestId('open-signoff-queue')).toBeEnabled();
    await page.getByTestId('open-signoff-queue').click();
    const darkQueue = page.getByTestId('signoff-modal');
    await expect(darkQueue).toBeVisible();
    await expect(darkQueue).toHaveAccessibleName('Educator Sign-Off Queue');
    await expect(page.getByTestId('signoff-approve-item')).toBeEnabled();
    await expectNoContentClippedHorizontally(page, '[data-testid="signoff-modal"]', 'Educator Sign-Off Queue while the app is dark');
    await expectNoSeriousAxeViolations(page, 'Educator Sign-Off Queue while the app is dark, through its whole scroll region');
    await page.getByTestId('signoff-close').click();
    await expect(page.getByTestId('signoff-backdrop')).toHaveCount(0);

    expect(battleAiRequests).toEqual([]);
    expect(aiRequests).toEqual([]);
});

// ---------------------------------------------------------------------------
// Flow 5
// ---------------------------------------------------------------------------

test('Flow 5 · Longitudinal 4-Week Digest and the printable Family Learning Note: an honest rising trend from synthetic evidence across two weeks, hidden shares for empty weeks, and a paper with no name field and an explicit disclaimer', async ({ page }) => {
    test.setTimeout(120_000);
    const aiRequests = await coldStartMobile(page);

    // ---- Synthetic evidence in weeks 1 and 4 of the rolling window, and one due review card ------------------
    await seedStore(page, 'learningEvents', trajectorySeedEvents(Date.now()));
    await seedStore(page, 'fsrsCards', [syntheticDueCard(Date.now())]);
    await openGuardianDashboard(page);
    const digest = page.getByTestId('longitudinal-digest');
    await expect(digest).toBeVisible();
    await expect(digest).toHaveAttribute('data-trend', 'rising');
    await expect(page.getByTestId('longitudinal-empty')).toHaveCount(0);
    const trend = page.getByTestId('longitudinal-trend');
    await expect(trend).toHaveText('Independence Rising');
    await expect(page.getByTestId('longitudinal-trend-detail')).toContainText('More answers were given without clues or tools than at the start of the window');
    await expect(digest).toContainText('Counts only, from this device');

    // The semantic 4-week table: every week is a row, shares are honest, and the empty weeks hide theirs.
    const scrollRegion = page.getByTestId('longitudinal-table-scroll');
    await expect(scrollRegion).toHaveRole('region', { name: 'Four-week rhythm table (scrolls)' });
    await expect(scrollRegion).toHaveAttribute('tabindex', '0');
    const table = page.getByTestId('longitudinal-table');
    await expect(table.getByRole('columnheader')).toHaveText(['Week', 'Attempts', 'Independent share', '24h echo', '7d echo', 'Repairs']);
    for (const week of [1, 2, 3, 4]) await expect(page.getByTestId(`longitudinal-week-${week}`)).toHaveCount(1);
    // Week 1 · attempts 4, share 25%, no echoes, no repairs. Week 4 · attempts 5, share 80%, a 24h echo 1/1, one repair.
    // The empty weeks print their zeros and an explicit em dash (with a screen-reader explanation), never a percentage.
    await expect(page.getByTestId('longitudinal-week-1').locator('td')).toHaveText(['4', '25%', '0/0', '0/0', '0']);
    await expect(page.getByTestId('longitudinal-week-4').locator('td')).toHaveText(['5', '80%', '1/1', '0/0', '1']);
    for (const emptyWeek of [2, 3]) {
        await expect(page.getByTestId(`longitudinal-week-${emptyWeek}`).locator('td')).toHaveText(['0', /^—\s*hidden \(fewer than 3 attempts\)$/, '0/0', '0/0', '0']);
    }
    await expect(page.getByTestId('longitudinal-week-1')).toContainText('oldest');
    await expect(page.getByTestId('longitudinal-week-4')).toContainText('most recent');
    await expect(page.getByTestId('longitudinal-share-1')).toHaveAttribute('data-hidden', 'false');
    await expect(page.getByTestId('longitudinal-share-1')).toHaveText('25%');
    await expect(page.getByTestId('longitudinal-share-4')).toHaveAttribute('data-hidden', 'false');
    await expect(page.getByTestId('longitudinal-share-4')).toHaveText('80%');
    for (const emptyWeek of [2, 3]) {
        await expect(page.getByTestId(`longitudinal-share-${emptyWeek}`)).toHaveAttribute('data-hidden', 'true');
        await expect(page.getByTestId(`longitudinal-share-${emptyWeek}`)).toContainText('hidden (fewer than 3 attempts)');
        await expect(page.getByTestId(`longitudinal-share-${emptyWeek}`)).not.toContainText('%');
    }
    // The one Clock-Thief slip is in the Gremlin Timeline; nothing here is a score or a judgement.
    const gremlinChip = page.getByTestId('gremlin-chip-clock-thief');
    await expect(gremlinChip).toBeVisible();
    await expect(gremlinChip).toHaveAttribute('data-status', 'quieting');
    await expect(gremlinChip).toContainText('Clock-Thief Gremlin');
    await expect(gremlinChip).toContainText('1 → 0 slips');
    await expect(page.getByTestId('longitudinal-evidence-note')).toContainText('supporting evidence, not a final judgement');
    const noteButton = page.getByTestId('open-family-learning-note');
    await expect(noteButton).toBeEnabled();
    await expect(noteButton).toContainText('Preview & Print Family Learning Note');
    await expectTouchTargetsAtLeast44(page, '[data-testid="open-family-learning-note"]');
    await expectNoContentClippedHorizontally(page, '[data-testid="guardian-dashboard-surface"]', 'Guardian Dashboard with the 4-week digest');
    await expectNoSeriousAxeViolations(page, 'Guardian Dashboard overview with the 4-Week Learning Rhythm');

    // ---- The guardian recommendations: every button is named by the word it shows (WCAG 2.5.3) ------------------
    // R10: the "Protect Due Memory" row showed "Launch" but was labelled "Start Protect Due Memory", so the
    // visible word was missing from its accessible name (serious axe `label-content-name-mismatch`). The unit
    // test caught it; with a due card seeded this is the real-browser proof, under the same full-page scan above.
    await expect(page.getByRole('button', { name: 'Launch · Protect Due Memory' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start · Focus on Repeated Cause' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Done · Protect Due Memory' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Skip · Protect Due Memory' })).toBeVisible();
    await expect(page.getByRole('button', { name: /^(Start|Launch) · / })).toHaveCount(2);
    await expect(page.getByRole('button', { name: /^Done · / })).toHaveCount(3);
    await expect(page.getByRole('button', { name: /^Skip · / })).toHaveCount(3);
    for (const labelled of await page.locator('[data-testid="guardian-dashboard-surface"] button[aria-label]').all()) {
        // What is left of `aria-label` in the dashboard names icon-only or number-only controls; it must
        // still contain the visible text, if any.
        const visible = ((await labelled.textContent()) ?? '').trim().toLowerCase();
        const name = ((await labelled.getAttribute('aria-label')) ?? '').toLowerCase();
        if (visible) expect(name, `"${visible}" is hidden behind aria-label "${name}"`).toContain(visible);
    }

    // ---- The printable Family Learning Note: no name field, an explicit disclaimer, anonymous seat only -----
    await noteButton.click();
    const note = page.getByTestId('family-note-modal');
    await expect(note).toBeVisible();
    await expect(note).toHaveRole('dialog');
    await expect(note).toHaveAccessibleName('Family Learning Note');
    await expect(page.getByTestId('family-note-close')).toBeFocused();
    const paper = page.getByTestId('family-learning-note-paper');
    await expect(paper).toBeVisible();
    await expect(paper).toHaveAttribute('data-language', 'en');
    await expect(page.getByTestId('family-note-title')).toHaveText('Family Learning Note');
    await expect(page.getByTestId('family-note-meta')).toContainText('Seat: Default Desk');
    await expect(page.getByTestId('family-note-meta')).toContainText('Last 4 weeks ·');
    await expect(page.getByTestId('family-note-trend').locator('[data-trend]')).toHaveAttribute('data-trend', 'rising');
    await expect(page.getByTestId('family-note-trend')).toContainText('Independence Rising');
    for (const week of [1, 2, 3, 4]) await expect(page.getByTestId(`family-note-week-${week}`)).toHaveCount(1);
    await expect(page.getByTestId('family-note-week-1')).toContainText('25%');
    await expect(page.getByTestId('family-note-week-2')).toContainText('—');
    await expect(page.getByTestId('family-note-week-4')).toContainText('80%');
    await expect(page.getByTestId('family-note-retention')).toContainText('24-hour echo');
    await expect(page.getByTestId('family-note-retention')).toContainText('1/1');
    await expect(page.getByTestId('family-note-gremlin-clock-thief')).toBeVisible();
    await expect(page.getByTestId('family-note-gremlin-clock-thief')).toHaveAttribute('data-status', 'quieting');
    // The honest disclaimer, in a bordered box, and the two explicit lists of what the note is and is not.
    const disclaimer = page.getByTestId('family-note-disclaimer');
    await expect(disclaimer).toBeVisible();
    await expect(disclaimer).toHaveText('Support summary from local practice on this device — not a test score or formal assessment.');
    await expect(paper).toContainText('Never includes');
    await expect(paper).toContainText('Any learner’s name, photo, or contact details');
    await expect(paper).toContainText('Question text, answers, or study material');
    await expect(paper).toContainText('Letter marks, rankings, or ability labels');
    await expect(page.getByTestId('family-note-footer')).toHaveText('Generated on this device from local practice records. Nothing was uploaded.');
    // Zero student-name fields: the note has no form control and no label at all, and nothing editable.
    await expect(note.locator('input, textarea, select, [contenteditable="true"]')).toHaveCount(0);
    await expect(note.locator('label')).toHaveCount(0);
    // The preview is a labelled, focusable scroll region, so a keyboard user can read the whole sheet.
    const noteScroll = page.getByTestId('family-note-scroll-region');
    await expect(noteScroll).toHaveRole('region', { name: 'Family Learning Note preview (scrolls)' });
    await expect(noteScroll).toHaveAttribute('tabindex', '0');
    await expect(page.getByTestId('family-note-privacy')).toContainText('week-level counts only');
    await expectTouchTargetsAtLeast44(page, '[data-testid="family-note-close"], [data-testid="family-note-print"], [data-testid="family-note-close-footer"]');
    await expectNoContentClippedHorizontally(page, '[data-testid="family-note-modal"]', 'Family Learning Note preview');
    await expectNoSeriousAxeViolations(page, 'Family Learning Note preview');

    // ---- Print: the print view carries the paper and the disclaimer, and never the dialog chrome ----------
    const popupPromise = page.waitForEvent('popup');
    await page.getByTestId('family-note-print').click();
    const popup = await popupPromise;
    try {
        await popup.locator('[data-testid="family-learning-note-paper"]').waitFor();
        expect(await popup.title()).toMatch(/^Word Quest Family Learning Note · Default Desk · 4 weeks to \d{4}-\d{2}-\d{2}$/);
        const printedText = await popup.locator('body').innerText();
        expect(printedText).toContain('Family Learning Note');
        expect(printedText).toContain('Support summary from local practice on this device — not a test score or formal assessment.');
        expect(printedText).toContain('Never includes');
        expect(printedText).toContain('25%');
        expect(printedText).toContain('80%');
        // Everything marked export-private (the controls and their privacy note) is stripped from the printout.
        expect(printedText).not.toContain('Print 1-Page Note');
        expect(printedText).not.toContain('The controls on this screen are never printed');
        await expect(popup.locator('[data-export-private]')).toHaveCount(0);
        await expect(popup.locator('input, textarea, button')).toHaveCount(0);
    } finally {
        await popup.close();
    }
    await expect(note).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('family-note-backdrop')).toHaveCount(0);
    await expect(noteButton).toBeFocused();

    expect(aiRequests).toEqual([]);
});
