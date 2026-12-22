import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from 'playwright/test';

/**
 * Pedagogy & Joy V2 — browser spec (P01–P18).
 *
 * Five real-browser flows lock in the waves against the production build, on a phone,
 * with NO API key and zero provider traffic:
 *
 *   Flow 1 · M2 Strategy Pouch honesty + the independent-strategy win + the zero-error
 *            Silver Seal (P01 fairness, P05/P06 tools, P02 irregular-verb guard).
 *   Flow 2 · Diagnostic distractor coaching + immediate repair + the Twin Verification
 *            Check + the Restored Storybook Chapter on the Mission Report (P03, P04,
 *            P07, P08), played on the built-in Golden Storybook Pack.
 *   Flow 3 · Mechanic-as-scaffold ladder (P10): trap tiles in Sentence Builder and the
 *            L0 free-typing Spot & Fix, at 375px in light AND dark theme.
 *   Flow 4 · Storybook Shelf (P11): Chapters 2 and 3 launch from the home desk (also in Kid
 *            Focus Mode) with zero AI, and the Pack Studio chapter pills export any chapter,
 *            at 375px in light AND dark theme.
 *   Flow 5 · Pilot kit (P12, P13, P16): the Pack Studio live item editor blocks a stem that
 *            prints its answer, saves a bilingual coaching edit with an `educator-approved`
 *            status, exports it, and prints a worksheet whose Answer Key is off until asked for;
 *            then a session on a device with NO speech engine shows the Listen-First transcript
 *            by itself and still records `independent` / `hintUsed: false`; and a later session
 *            with the Strategy Pouch shut turns an earlier Time Lens clue into the Strategy
 *            Independence line of Adult Three Questions Q2.
 *
 * Evidence honesty is the spine of every flow: an answer given after opening a tool or a
 * hint (including "Show choices" from free typing) is persisted as `hintUsed` + `supported`,
 * and only an answer given with the pouch shut and the hint closed on an unscaffolded item is
 * ever `independent`.
 */

const AI_HOST_REGEX = /openrouter\.ai|api\.deepseek\.com|api\.openai\.com|anthropic\.com|generativelanguage\.googleapis|googleapis\.com\/.*\ai\b/i;

/** The subset of the Dexie `learningEvents` row this spec asserts on. */
interface AnswerEventRow {
    eventType?: string;
    result?: string;
    evidenceStrength?: string;
    hintUsed?: boolean;
    strategyUsed?: string | null;
    assessmentRole?: string;
    supportLevel?: number;
    learningObjectiveId?: string;
    itemFamilyId?: string;
}

// ---------------------------------------------------------------------------
// Flow 1 pack
// ---------------------------------------------------------------------------

/**
 * A four-item synthetic pack, one item per content family, all on `past_tense_basic`, so
 * the session order is exactly the authored order:
 *
 *   Q1 `past-visited-fix`  regular -ed           (solo)              -> independent
 *   Q2 `past-played-fix`   regular -ed           (solo)              -> independent
 *   Q3 `past-went-fix`     irregular go -> went  (Time Lens + Trap)  -> supported
 *   Q4 `past-saw-fix`      irregular see -> saw  (solo)              -> supported
 *
 * Q1 and Q2 are two DISTINCT items of one objective answered with the pouch shut, which is
 * exactly the P01 Silver rule. Q3 proves a tool is a guided clue. Q4 pins how P06 feeds the
 * adaptive scaffold: because the Q3 tool counted as `hintUsed`, the scaffold's
 * `hint-dependence` step raises the NEXT item of the same objective to support level 2 (its
 * time clue is shown), so Q4 is honestly `supported` even though the learner opened nothing.
 *
 * Every stem withholds its answer, every hint avoids it, and the pack validates cleanly.
 */
const STRATEGY_PACK_JSON = JSON.stringify({
    format: 'word-quest-unit-pack',
    version: 1,
    packId: 'p9-strategy-pouch-pack',
    title: 'The Clock Tower Repair',
    description: 'Synthetic pack for the Pedagogy V2 Strategy Pouch browser flow.',
    gradeBand: 'upper-primary',
    reviewerStatus: 'system-reviewed',
    createdAt: '2026-12-08T00:00:00.000Z',
    items: [
        {
            id: 'past-visited-fix',
            type: 'grammar',
            question: 'Yesterday, Mia ___ (visit) the clockwork library. Choose the correct past-tense verb.',
            options: ['visited', 'visits', 'visit', 'visiting'],
            correctIndex: 0,
            correctAnswer: 'visited',
            explanation: 'Yesterday signals the past, so the verb needs its -ed back.',
            hint: 'Find the past-time word first.',
            skillTag: 'past_tense:regular_ed',
            difficulty: 'medium',
            questionMode: 'typing',
            learningObjectiveId: 'past_tense_basic',
            assessmentRole: 'practice',
            sourceContextSpan: 'Yesterday, Mia visited the clockwork library.',
            itemFamilyId: 'family_past_regular_visited',
            contextId: 'p9_visited_context_1',
            equivalenceGroup: 'equiv_past_regular_ed',
            gremlinId: 'clock-thief',
            interactionPayload: {
                kind: 'spot-fix',
                tokens: ['Yesterday', 'Mia', 'visit', 'the', 'clockwork', 'library', '.'],
                bugIndex: 2,
                correctFix: 'visited',
                fixOptions: ['visited', 'visits', 'visit', 'visiting'],
                clueIndex: 0,
                gremlinId: 'clock-thief'
            }
        },
        {
            id: 'past-played-fix',
            type: 'grammar',
            question: 'Last Sunday, Leo ___ (play) chess with Ava. Choose the correct past-tense verb.',
            options: ['played', 'play', 'plays', 'playing'],
            correctIndex: 0,
            correctAnswer: 'played',
            explanation: 'Last Sunday signals the past, so played is the past form of play.',
            hint: 'Find the past-time word first.',
            skillTag: 'past_tense:regular_played',
            difficulty: 'medium',
            questionMode: 'typing',
            learningObjectiveId: 'past_tense_basic',
            assessmentRole: 'practice',
            sourceContextSpan: 'Last Sunday, Leo played chess with Ava.',
            itemFamilyId: 'family_past_regular_played',
            contextId: 'p9_played_context_1',
            equivalenceGroup: 'equiv_past_regular_played_ed',
            gremlinId: 'clock-thief',
            interactionPayload: {
                kind: 'spot-fix',
                tokens: ['Last', 'Sunday', 'Leo', 'play', 'chess', 'with', 'Ava', '.'],
                bugIndex: 3,
                correctFix: 'played',
                fixOptions: ['played', 'play', 'plays', 'playing'],
                clueIndex: 1,
                gremlinId: 'clock-thief'
            }
        },
        {
            id: 'past-went-fix',
            type: 'grammar',
            // P02 anti-overgeneralization guard: `goed` is offered as the bug AND as a fix option.
            question: 'Yesterday, Mia ___ (go) up the clock tower stairs. Choose the correct past-tense verb.',
            options: ['went', 'go', 'goes', 'goed'],
            correctIndex: 0,
            correctAnswer: 'went',
            explanation: 'Yesterday signals the past. Go is a shape-shifting irregular verb, so its past form is went, never goed.',
            hint: 'Find the past-time word first. This verb does not take -ed.',
            skillTag: 'past_tense:irregular_went',
            difficulty: 'medium',
            questionMode: 'typing',
            learningObjectiveId: 'past_tense_basic',
            assessmentRole: 'practice',
            sourceContextSpan: 'Yesterday, Mia went up the clock tower stairs.',
            itemFamilyId: 'family_past_irregular_went',
            contextId: 'p9_went_context_1',
            equivalenceGroup: 'equiv_past_irregular_go_went',
            gremlinId: 'clock-thief',
            interactionPayload: {
                kind: 'spot-fix',
                tokens: ['Yesterday', 'Mia', 'goed', 'up', 'the', 'clock', 'tower', 'stairs', '.'],
                bugIndex: 2,
                correctFix: 'went',
                fixOptions: ['went', 'goed', 'go', 'goes'],
                clueIndex: 0,
                gremlinId: 'clock-thief'
            },
            // Authored on the trap options only (never the answer). The `goed` tip names the answer in
            // its LAST sentence, so the pouch must redact that sentence before an answer exists; the
            // repair drawer would show the tip in full after a miss.
            distractorFeedback: {
                goed: {
                    causeTag: 'distractor_trap',
                    tip: 'Goed looks logical — you used the -ed rule! But go is a shape-shifter and never takes -ed. Its past form is a whole new word. Whisper it: go, went.',
                    tipZh: 'goed 看起来很合理——你用上了 -ed 规则！但 go 是会变形的动词，从不加 -ed。它的过去式是一个全新的词。轻声读一读：go, went。'
                },
                go: {
                    causeTag: 'tense_confusion',
                    tip: 'Go is the base form. Yesterday is a past-time clue, so the verb must change — and go changes shape instead of adding -ed.',
                    tipZh: 'go 是动词原形。Yesterday 是过去时间线索，动词必须变化——go 是变形，而不是加 -ed。'
                }
            }
        },
        {
            id: 'past-saw-fix',
            type: 'grammar',
            question: 'Last night, Leo ___ (see) a glowing owl near the shelves. Choose the correct past-tense verb.',
            options: ['saw', 'see', 'sees', 'seed'],
            correctIndex: 0,
            correctAnswer: 'saw',
            explanation: 'Last night signals the past. See is a shape-shifting irregular verb, so its past form is saw, never seed.',
            hint: 'Find the past-time word first. This verb does not take -ed.',
            skillTag: 'past_tense:irregular_saw',
            difficulty: 'medium',
            questionMode: 'typing',
            learningObjectiveId: 'past_tense_basic',
            assessmentRole: 'practice',
            sourceContextSpan: 'Last night, Leo saw a glowing owl near the shelves.',
            itemFamilyId: 'family_past_irregular_saw',
            contextId: 'p9_saw_context_1',
            equivalenceGroup: 'equiv_past_irregular_see_saw',
            gremlinId: 'clock-thief',
            interactionPayload: {
                kind: 'spot-fix',
                tokens: ['Last', 'night', 'Leo', 'seed', 'a', 'glowing', 'owl', 'near', 'the', 'shelves', '.'],
                bugIndex: 3,
                correctFix: 'saw',
                fixOptions: ['saw', 'seed', 'see', 'sees'],
                clueIndex: 1,
                gremlinId: 'clock-thief'
            }
        }
    ]
});

// ---------------------------------------------------------------------------
// Flow 3 pack (P10)
// ---------------------------------------------------------------------------

/**
 * A three-item synthetic pack for the mechanic-as-scaffold ladder. Session order is the
 * authored order (one item per family; the scarcest mechanic is drawn first):
 *
 *   Q1 `l1-prep-at-traps`  sentence-build, level 1, traps `in` / `on`   -> independent
 *   Q2 `l0-went-typed`     spot-fix, level 0, typed from memory          -> independent
 *   Q3 `l0-saw-revealed`   spot-fix, level 0, "Show choices" first      -> supported (hintUsed)
 *
 * Q1 sits on `preposition_place_time` so the hint-dependence step Q3 triggers on
 * `past_tense_basic` can never raise Q1 to level 2 (where the traps would be hidden).
 */
const LADDER_PACK_JSON = JSON.stringify({
    format: 'word-quest-unit-pack',
    version: 1,
    packId: 'p10-mechanic-ladder-pack',
    title: 'The Clockwork Ladder',
    description: 'Synthetic pack for the Pedagogy V2 mechanic-as-scaffold ladder browser flow.',
    gradeBand: 'upper-primary',
    reviewerStatus: 'system-reviewed',
    createdAt: '2026-12-08T00:00:00.000Z',
    items: [
        {
            id: 'l1-prep-at-traps',
            type: 'grammar',
            question: 'Choose the sentence that is built correctly. Think about clock times.',
            options: ['The library opens at nine o’clock.', 'The library opens in nine o’clock.', 'At nine o’clock the library opens.', 'The library opens on nine o’clock.'],
            correctIndex: 0,
            correctAnswer: 'The library opens at nine o’clock.',
            explanation: 'Use at before a clock time such as nine o’clock.',
            hint: 'Think about clock times.',
            skillTag: 'preposition_time:at',
            difficulty: 'medium',
            questionMode: 'typing',
            learningObjectiveId: 'preposition_place_time',
            assessmentRole: 'practice',
            supportLevel: 1,
            sourceContextSpan: 'The library opens at nine o’clock.',
            itemFamilyId: 'family_preposition_clock_at',
            contextId: 'p10_prep_at_context_1',
            equivalenceGroup: 'equiv_at_clock_time',
            gremlinId: 'signpost',
            interactionPayload: {
                kind: 'sentence-build',
                tiles: ['nine', 'opens', 'The', 'at', 'library', 'o’clock', '.'],
                correctOrder: ['The', 'library', 'opens', 'at', 'nine', 'o’clock', '.'],
                distractorTiles: ['in', 'on']
            }
        },
        {
            id: 'l0-went-typed',
            type: 'grammar',
            question: 'Yesterday, Mia ___ (go) up the clock tower stairs. Choose the correct past-tense verb.',
            options: ['went', 'go', 'goes', 'goed'],
            correctIndex: 0,
            correctAnswer: 'went',
            explanation: 'Yesterday signals the past. Go is a shape-shifting irregular verb, so its past form is went, never goed.',
            hint: 'Find the past-time word first. This verb does not take -ed.',
            skillTag: 'past_tense:irregular_went',
            difficulty: 'medium',
            questionMode: 'typing',
            learningObjectiveId: 'past_tense_basic',
            assessmentRole: 'practice',
            supportLevel: 0,
            sourceContextSpan: 'Yesterday, Mia went up the clock tower stairs.',
            itemFamilyId: 'family_past_irregular_went',
            contextId: 'p10_went_context_1',
            equivalenceGroup: 'equiv_past_irregular_go_went',
            gremlinId: 'clock-thief',
            interactionPayload: {
                kind: 'spot-fix',
                tokens: ['Yesterday', 'Mia', 'goed', 'up', 'the', 'clock', 'tower', 'stairs', '.'],
                bugIndex: 2,
                correctFix: 'went',
                fixOptions: ['went', 'goed', 'go', 'goes'],
                clueIndex: 0,
                gremlinId: 'clock-thief',
                allowFreeInput: true
            }
        },
        {
            id: 'l0-saw-revealed',
            type: 'grammar',
            question: 'Last night, Leo ___ (see) a glowing owl near the shelves. Choose the correct past-tense verb.',
            options: ['saw', 'see', 'sees', 'seed'],
            correctIndex: 0,
            correctAnswer: 'saw',
            explanation: 'Last night signals the past. See is a shape-shifting irregular verb, so its past form is saw, never seed.',
            hint: 'Find the past-time word first. This verb does not take -ed.',
            skillTag: 'past_tense:irregular_saw',
            difficulty: 'medium',
            questionMode: 'typing',
            learningObjectiveId: 'past_tense_basic',
            assessmentRole: 'practice',
            supportLevel: 0,
            sourceContextSpan: 'Last night, Leo saw a glowing owl near the shelves.',
            itemFamilyId: 'family_past_irregular_saw',
            contextId: 'p10_saw_context_1',
            equivalenceGroup: 'equiv_past_irregular_see_saw',
            gremlinId: 'clock-thief',
            interactionPayload: {
                kind: 'spot-fix',
                tokens: ['Last', 'night', 'Leo', 'seed', 'a', 'glowing', 'owl', 'near', 'the', 'shelves', '.'],
                bugIndex: 3,
                correctFix: 'saw',
                fixOptions: ['saw', 'seed', 'see', 'sees'],
                clueIndex: 1,
                gremlinId: 'clock-thief',
                allowFreeInput: true
            }
        }
    ]
});

// ---------------------------------------------------------------------------
// Flow 5 pack (P12 / P13 / P16)
// ---------------------------------------------------------------------------

/**
 * A three-item synthetic pack for the pilot-kit flow: one item per content family and per objective
 * (so the adaptive scaffold can never mix them), in the authored order, which is the served order:
 *
 *   Q1 `pilot-polished-listen`  Listen First, vocabulary in context   -> independent, `hintUsed: false`
 *   Q2 `pilot-went-strategy`    Spot & Fix, irregular past + Time Lens -> supported (`strategyUsed: 'time-lens'`)
 *   Q3 `pilot-owl-detail`       Evidence Highlight, reading for detail -> independent
 *
 * The page is loaded with NO speech engine at all (`speechSynthesis` is removed before any app code
 * runs), so Q1 is answered on a tablet that cannot play audio: its transcript must appear by itself
 * and must never be counted as a clue (P16). Q2 opens the Time Lens, which is honest `supported`
 * evidence. Because a tool truly raises the next item of its objective in the SAME session to support
 * level 2, the independence half of P12 is checked in a LATER session below, on the Golden Pack, with
 * the pouch shut.
 */
const PILOT_PACK_JSON = JSON.stringify({
    format: 'word-quest-unit-pack',
    version: 1,
    packId: 'p18-pilot-kit-pack',
    title: 'The Lantern Keeper’s Pilot',
    description: 'Synthetic pack for the Pedagogy V2 pilot-kit browser flow.',
    gradeBand: 'upper-primary',
    reviewerStatus: 'system-reviewed',
    createdAt: '2026-12-09T00:00:00.000Z',
    items: [
        {
            id: 'pilot-polished-listen',
            type: 'vocab',
            question: 'Read: "Mia polished the brass key until it shone." What does polished mean here?',
            options: ['rubbed until clean', 'painted red', 'broke into pieces', 'hid under a desk'],
            correctIndex: 0,
            correctAnswer: 'rubbed until clean',
            explanation: 'Something shone after polishing, so polished means rubbed until clean.',
            hint: 'What do you do to make something shine?',
            skillTag: 'vocab_context:polished',
            difficulty: 'medium',
            questionMode: 'choice',
            learningObjectiveId: 'vocab_context_meaning',
            assessmentRole: 'practice',
            sourceContextSpan: 'Mia polished the brass key until it shone.',
            itemFamilyId: 'family_vocab_polished_context',
            contextId: 'pilot_vocab_polished_context_1',
            equivalenceGroup: 'equiv_polished_shine',
            gremlinId: 'word-swap',
            interactionPayload: {
                kind: 'listen-first',
                spokenText: 'Mia polished the brass key until it shone.',
                transcriptHint: 'Mia polished the brass key until it shone. Here polished means ___.',
                hideTextByDefault: true
            }
        },
        {
            id: 'pilot-went-strategy',
            type: 'grammar',
            // P02 anti-overgeneralization guard: `goed` is offered as the bug AND as a fix option.
            question: 'Yesterday, Mia ___ (go) up the clock tower stairs. Choose the correct past-tense verb.',
            options: ['went', 'go', 'goes', 'goed'],
            correctIndex: 0,
            correctAnswer: 'went',
            explanation: 'Yesterday signals the past. Go is a shape-shifting irregular verb, so its past form is went, never goed.',
            hint: 'Find the past-time word first. This verb does not take -ed.',
            skillTag: 'past_tense:irregular_went',
            difficulty: 'medium',
            questionMode: 'typing',
            learningObjectiveId: 'past_tense_basic',
            assessmentRole: 'practice',
            sourceContextSpan: 'Yesterday, Mia went up the clock tower stairs.',
            itemFamilyId: 'family_past_irregular_went',
            contextId: 'pilot_went_context_1',
            equivalenceGroup: 'equiv_past_irregular_go_went',
            gremlinId: 'clock-thief',
            interactionPayload: {
                kind: 'spot-fix',
                tokens: ['Yesterday', 'Mia', 'goed', 'up', 'the', 'clock', 'tower', 'stairs', '.'],
                bugIndex: 2,
                correctFix: 'went',
                fixOptions: ['went', 'goed', 'go', 'goes'],
                clueIndex: 0,
                gremlinId: 'clock-thief'
            },
            distractorFeedback: {
                goed: {
                    causeTag: 'distractor_trap',
                    tip: 'Goed looks logical — you used the -ed rule! But go is a shape-shifter and never takes -ed. Its past form is a whole new word.',
                    tipZh: 'goed 看起来很合理——你用上了 -ed 规则！但 go 是会变形的动词，从不加 -ed。它的过去式是一个全新的词。'
                },
                go: {
                    causeTag: 'tense_confusion',
                    tip: 'Go is the base form. Yesterday is a past-time clue, so the verb must change — and go changes shape instead of adding -ed.',
                    tipZh: 'go 是动词原形。Yesterday 是过去时间线索，动词必须变化——go 是变形，而不是加 -ed。'
                },
                goes: {
                    causeTag: 'tense_confusion',
                    tip: 'Goes is the present habit form for one person (Mia goes every day). Yesterday points to a finished trip, so goes cannot fit.',
                    tipZh: 'goes 是第三人称单数的现在习惯形式（Mia goes every day）。Yesterday 指向已经结束的出行，所以 goes 不合适。'
                }
            }
        },
        {
            id: 'pilot-owl-detail',
            type: 'reading',
            question: 'Read: "The clockwork owl perched on a brass branch. Its eyes were two small gears. At noon it hooted three times." Where did the clockwork owl perch?',
            options: ['on a brass branch', 'on a bookshelf', 'by a window', 'under a ladder'],
            correctIndex: 0,
            correctAnswer: 'on a brass branch',
            explanation: 'The first sentence directly states the owl perched on a brass branch.',
            hint: 'Find the sentence that tells where the owl sat.',
            skillTag: 'reading_detail:location',
            difficulty: 'medium',
            questionMode: 'choice',
            learningObjectiveId: 'reading_detail',
            assessmentRole: 'practice',
            sourceContextSpan: 'The clockwork owl perched on a brass branch.',
            itemFamilyId: 'family_reading_explicit_location',
            contextId: 'pilot_detail_owl_context_1',
            equivalenceGroup: 'equiv_find_stated_place',
            gremlinId: 'fog-clue',
            interactionPayload: {
                kind: 'evidence-highlight',
                passageSegments: ['The clockwork owl perched on a brass branch.', 'Its eyes were two small gears.', 'At noon it hooted three times.'],
                evidenceIndices: [0],
                scaffoldCandidateIndices: [0, 2]
            }
        }
    ]
});

// ---------------------------------------------------------------------------
// Harness helpers (same conventions as edtech-joy-studio.spec.ts)
// ---------------------------------------------------------------------------

async function coldStartMobile(page: Page, options: { width?: number; theme?: 'light' | 'dark' } = {}) {
    const { width = 390, theme = 'light' } = options;
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.addInitScript((themeName) => {
        localStorage.setItem('word-quest-settings', JSON.stringify({
            state: {
                apiKey: '',
                apiProvider: 'deepseek',
                model: 'deepseek-v4-flash',
                language: 'en',
                theme: themeName,
                soundEnabled: false,
                ttsEnabled: false
            },
            version: 1
        }));
    }, theme);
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
    await page.waitForTimeout(1200);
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

/**
 * Answer events in the order they were recorded. `learningEvents` is keyed by an
 * auto-incrementing id, so `getAll()` already yields insertion order.
 */
async function readAnswerEvents(page: Page): Promise<AnswerEventRow[]> {
    const rows = await page.evaluate(async () => {
        const db = await new Promise<IDBDatabase>((resolve, reject) => {
            const request = indexedDB.open('WordQuestDB');
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        const all = await new Promise<Array<Record<string, unknown>>>((resolve, reject) => {
            const request = db.transaction('learningEvents', 'readonly').objectStore('learningEvents').getAll();
            request.onsuccess = () => resolve(request.result as Array<Record<string, unknown>>);
            request.onerror = () => reject(request.error);
        });
        db.close();
        return all;
    });
    return rows.filter((row) => row.eventType === 'answer').map((row) => row as unknown as AnswerEventRow);
}

async function waitForAnswerEventCount(page: Page, minimum: number) {
    await expect.poll(async () => (await readAnswerEvents(page)).length, { timeout: 10_000 }).toBeGreaterThanOrEqual(minimum);
}

/** True when an element's visible text prints `answer` as a whole word. */
async function elementLeaksAnswer(locator: ReturnType<Page['locator']>, answer: string): Promise<boolean> {
    const text = (await locator.innerText()) ?? '';
    return new RegExp(`(^|[^A-Za-z])${answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z])`, 'i').test(text);
}

/** The zero-penalty Storybook Pack HUD (P08), with none of the legacy RPG chrome. */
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

const continueButton = (page: Page) => page.getByRole('button', { name: 'Next Level' });
const correctDrawer = (page: Page) => page.getByRole('status').filter({ hasText: /Correct answer/i });
const praise = (page: Page) => page.getByTestId('independent-strategy-praise');

/** The feedback drawer's green state, Lumi's line, then Continue. */
async function expectCorrectDrawerThenContinue(page: Page) {
    await expect(correctDrawer(page)).toBeVisible();
    await expect(correctDrawer(page)).toContainText('Correct answer');
    await expect(page.getByTestId('companion-line')).toContainText('Lumi');
    await expect(page.getByTestId('feedback-continue-caption')).toHaveText('Continue');
    await expect(continueButton(page)).toBeInViewport();
    expect((await continueButton(page).boundingBox())?.height || 0).toBeGreaterThanOrEqual(48);
    await continueButton(page).click();
}

/**
 * Answers a Spot & Fix item: tap the buggy token (this opens the fix options), then pick the
 * fix by its own text so nothing depends on an option's position.
 */
async function answerSpotFix(page: Page, bugTokenIndex: number, fix: string) {
    await expect(page.getByTestId('spot-fix')).toBeVisible();
    await expectTouchTargetsAtLeast44(page, '[data-testid^="spot-token-"]');
    await page.getByTestId(`spot-token-${bugTokenIndex}`).click();
    await expect(page.getByTestId('spot-fix-options')).toBeVisible();
    await expectTouchTargetsAtLeast44(page, '[data-testid^="spot-option-"]');
    await page.getByTestId(`spot-option-${fix}`).click();
}

// ---------------------------------------------------------------------------
// Flow 1
// ---------------------------------------------------------------------------

test('Flow 1 · Strategy Pouch honesty, the independent-strategy win, and a zero-error Silver Seal', async ({ page }) => {
    test.setTimeout(120_000);
    const aiRequests = await coldStartMobile(page);
    await expectNoSeriousAxeViolations(page, 'home screen');

    await page.getByRole('button', { name: 'Import Unit Pack (.wqpack.json)' }).waitFor();
    await page.getByTestId('pack-file-input').setInputFiles({
        name: 'strategy.wqpack.json',
        mimeType: 'application/json',
        buffer: Buffer.from(STRATEGY_PACK_JSON)
    });

    // A pack session restores a storybook: one calm HUD, no Shop / HP / score chrome.
    await expect(page.getByTestId('spot-fix')).toBeVisible();
    await expectStorybookPackHud(page, 'The Clock Tower Repair');
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 1 / 4');
    await expect(page.locator('[data-testid^="spot-clue-"]')).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'battle screen with the Strategy Pouch (Q1)');

    const pouch = page.getByTestId('strategy-pouch');
    const timeLens = page.getByTestId('strategy-btn-time-lens');
    const eliminateTrap = page.getByTestId('strategy-btn-eliminate-trap');

    // ---- Q1 · `visited`: the pouch is on the table (calmly collapsed), and the learner leaves it shut ---
    await expect(pouch).toBeVisible();
    await expect(pouch).toHaveAttribute('data-strategy-count', '3');
    await expect(page.getByTestId('strategy-pouch-toggle')).toHaveAttribute('aria-expanded', 'false');
    await expectTouchTargetsAtLeast44(page, '[data-testid="strategy-pouch"] button');
    await expect(page.getByTestId('strategy-pouch-note')).toContainText('counts as a guided clue');
    await answerSpotFix(page, 2, 'visited');
    await expect(praise(page)).toBeVisible();
    await expect(praise(page)).toContainText('Solo strategy win! You solved this without opening the Strategy Pouch.');
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'feedback drawer with the independent-strategy praise');
    await expectCorrectDrawerThenContinue(page);

    // ---- Q2 · `played`: a SECOND distinct item of the same objective, solved the same way ------
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 2 / 4');
    await expect(page.getByTestId('battle-question-stem')).toContainText('Last Sunday, Leo');
    await answerSpotFix(page, 3, 'played');
    await expect(praise(page)).toBeVisible();
    await expectCorrectDrawerThenContinue(page);

    // ---- Q3 · `went` (irregular): open the pouch, use two tools, then answer correctly --------
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 3 / 4');
    await expect(page.getByTestId('battle-question-stem')).toContainText('Yesterday, Mia');
    await expect(pouch).toBeVisible();
    // Tool state was reset for the new item: collapsed, nothing pressed, no result, no crossed-out option.
    await expect(page.getByTestId('strategy-pouch-toggle')).toHaveAttribute('aria-expanded', 'false');
    await page.getByTestId('strategy-pouch-toggle').click();
    await expectTouchTargetsAtLeast44(page, '[data-testid="strategy-pouch"] button');
    await expect(timeLens).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('strategy-result')).toHaveCount(0);

    // Time Lens: the time clue is shown; the answer never is.
    await timeLens.click();
    const result = page.getByTestId('strategy-result');
    await expect(result).toBeVisible();
    await expect(result).toHaveAttribute('data-strategy-id', 'time-lens');
    await expect(page.getByTestId('strategy-clue')).toHaveText(['Yesterday']);
    await expect(timeLens).toHaveAttribute('aria-pressed', 'true');
    expect(await elementLeaksAnswer(pouch, 'went')).toBe(false);

    // Eliminate One Trap: exactly ONE wrong option is crossed out, with leak-free coaching.
    await eliminateTrap.click();
    await expect(result).toHaveAttribute('data-strategy-id', 'eliminate-trap');
    await expect(page.getByTestId('strategy-eliminated-option')).toHaveText('goed');
    await expect(page.getByTestId('strategy-message')).toContainText('Why it cannot fit');
    await expect(page.getByTestId('strategy-message')).toContainText('Goed looks logical');
    // The authored tip names the answer in its last sentence ("Whisper it: go, went."), so only the
    // answer-free sentences are reused before an answer exists.
    await expect(page.getByTestId('strategy-message')).not.toContainText('Whisper it');
    await expect(page.getByTestId('strategy-habit')).toContainText('Paper-test habit');
    await expect(eliminateTrap).toHaveAttribute('aria-pressed', 'true');
    expect(await elementLeaksAnswer(pouch, 'went')).toBe(false);
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'Strategy Pouch with Time Lens and one crossed-out trap');

    // The buggy token in the sentence is still the trap: the pouch never edits the story.
    await expect(page.getByTestId('spot-token-2')).toHaveText('goed');
    // Spot & Fix is two-step: tapping the buggy token opens the fix options, where the crossed-out
    // trap is struck through, disabled, and labelled in words (never colour alone).
    await expectTouchTargetsAtLeast44(page, '[data-testid^="spot-token-"]');
    await page.getByTestId('spot-token-2').click();
    await expect(page.getByTestId('spot-fix-options')).toBeVisible();
    await expectTouchTargetsAtLeast44(page, '[data-testid^="spot-option-"]');
    const eliminated = page.getByTestId('spot-option-goed');
    await expect(eliminated).toHaveAttribute('data-eliminated', 'true');
    await expect(eliminated).toBeDisabled();
    await expect(eliminated.locator('span').first()).toHaveClass(/line-through/);
    await expect(eliminated).toContainText('Eliminated');
    // The tool only ever names one trap: the other wrong option stays selectable, and so does the answer.
    await expect(page.locator('[data-testid^="spot-option-"][data-eliminated="true"]')).toHaveCount(1);
    await expect(page.getByTestId('spot-option-go')).toBeEnabled();
    await expect(page.getByTestId('spot-option-goes')).toBeEnabled();
    await expect(page.getByTestId('spot-option-went')).toBeEnabled();

    // A crossed-out option cannot be submitted: the round stays on its fix step and no drawer opens.
    await eliminated.click({ force: true });
    await page.waitForTimeout(300);
    await expect(page.getByTestId('spot-fix-options')).toBeVisible();
    await expect(correctDrawer(page)).toHaveCount(0);

    await page.getByTestId('spot-option-went').click();
    // The drawer is up (so a praise badge would be too): using a tool is honest, so Lumi says nothing
    // about a "solo" win, and the pouch has stepped back for the feedback.
    await expect(correctDrawer(page)).toBeVisible();
    await expect(praise(page)).toHaveCount(0);
    await expect(pouch).toHaveCount(0);
    await expectCorrectDrawerThenContinue(page);

    // ---- Q4 · `saw` (irregular): the scaffold honestly steps in after the tool -----------------
    // P06 -> adaptive scaffold: the Q3 tool was a guided clue, so `hint-dependence` raised this
    // next item of the same objective to support level 2. Its time clue is now shown, so the
    // learner who opens nothing still earns `supported`, never `independent`.
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 4 / 4');
    await expect(page.getByTestId('battle-question-stem')).toContainText('Last night, Leo');
    await expect(page.getByTestId('spot-clue-1')).toBeVisible();
    await expect(page.getByTestId('spot-clue-1')).toContainText('Clue');
    // Pouch state was reset again: collapsed by default on the fresh item.
    await expect(page.getByTestId('strategy-pouch-toggle')).toHaveAttribute('aria-expanded', 'false');
    await answerSpotFix(page, 3, 'saw');
    await expectCorrectDrawerThenContinue(page);

    // ---- Persisted evidence: per-item honesty, in the exact order of the session ----------------
    await waitForAnswerEventCount(page, 4);
    const answers = await readAnswerEvents(page);
    expect(answers).toHaveLength(4);
    expect(answers.every((row) => row.result === 'correct' && row.learningObjectiveId === 'past_tense_basic')).toBe(true);
    expect(answers.map((row) => row.itemFamilyId)).toEqual([
        'family_past_regular_visited',
        'family_past_regular_played',
        'family_past_irregular_went',
        'family_past_irregular_saw'
    ]);
    expect(answers.map((row) => row.evidenceStrength)).toEqual(['independent', 'independent', 'supported', 'supported']);
    expect(answers.map((row) => row.hintUsed)).toEqual([false, false, true, false]);
    // The tool answer carries the FIRST tool opened, and is never independent.
    expect(answers[2]).toMatchObject({ strategyUsed: 'time-lens', hintUsed: true, evidenceStrength: 'supported' });
    expect(answers[2].evidenceStrength).not.toBe('independent');
    // The scaffolded answer opened nothing: supported purely by its raised support level.
    expect(answers[3]).toMatchObject({ hintUsed: false, evidenceStrength: 'supported', supportLevel: 2 });
    expect(answers[3].strategyUsed ?? null).toBeNull();
    // Zero mistakes in this session: the seal below can only come from breadth, never from repair.
    expect(answers.some((row) => row.result === 'wrong')).toBe(false);
    expect(answers.some((row) => row.assessmentRole === 'immediate-repair')).toBe(false);
    expect(JSON.stringify(answers)).not.toMatch(/apiKey|openrouter|sk-/i);

    await expect(page.getByRole('heading', { name: /MISSION/ })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'mission report after the Strategy Pouch session');

    // ---- Story Codex: two DISTINCT independent items earn Silver with zero errors (P01 fairness).
    // The two supported answers (one tool, one scaffold) never counted toward it.
    await page.goto('/demo');
    await page.getByRole('button', { name: 'Open Story Codex' }).click();
    await expect(page.getByRole('dialog', { name: 'Story Codex' })).toBeVisible();
    await expect(page.getByTestId('codex-seal-past_tense_basic')).toHaveAttribute('data-tier', 'silver');
    // Three untouched objectives stay locked: seals are never handed out for showing up.
    await expect(page.getByTestId('codex-seal-present_simple')).toHaveAttribute('data-tier', 'locked');
    await expect(page.getByTestId('codex-seal-reading_inference')).toHaveAttribute('data-tier', 'locked');
    await expect(page.getByTestId('codex-pages')).toContainText('4 pages restored');
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'story codex with the Silver seal');

    expect(aiRequests).toEqual([]);
});

// ---------------------------------------------------------------------------
// Flow 2 · Golden Storybook Pack walk helpers
// ---------------------------------------------------------------------------

/** The fix for each buggy token the Golden Pack's Spot & Fix sentences show (the token IS the wrong word). */
const GOLDEN_SPOT_FIX_BY_BUG_TOKEN: Record<string, string> = {
    visit: 'visited',
    play: 'played',
    goed: 'went',
    seed: 'saw'
};

/** Every practice item of the Golden Storybook Pack (and the `visited` twin), keyed by a stem fragment. */
const GOLDEN_ANSWER_BY_STEM: Record<string, string> = {
    'Mia ___ (visit) the clockwork library': 'visited',
    'preposition for a month such as June': 'in',
    'polished the brass key until it shone': 'rubbed until clean',
    'Leo ___ (play) chess with Ava': 'played',
    'Who does She refer to': 'Mia',
    'Mia ___ (go) up the clock tower stairs': 'went',
    'Where did the clockwork owl perch': 'on a brass branch',
    'Leo ___ (see) a glowing owl': 'saw',
    'Ava ___ (visit) the map room': 'visited',
    'Start with the time phrase': 'Every morning Mia walks to the library.',
    'Think about clock times': 'The library opens at nine o’clock.'
};

async function goldenAnswerForCurrentItem(page: Page): Promise<string> {
    const stem = (await page.getByTestId('battle-question-stem').textContent()) ?? '';
    const key = Object.keys(GOLDEN_ANSWER_BY_STEM).find((fragment) => stem.includes(fragment));
    expect(key, `no Golden answer mapped for stem: ${stem}`).toBeTruthy();
    return GOLDEN_ANSWER_BY_STEM[key!];
}

/** The words of a target sentence as the Sentence Builder's tiles name them (a final full stop is its own tile). */
function sentenceTiles(sentence: string): string[] {
    return sentence.split(' ').flatMap((word) => (word.endsWith('.') ? [word.slice(0, -1), '.'] : [word]));
}

type Mechanic = 'spot-fix' | 'evidence-highlight' | 'sentence-build' | 'listen-first';

async function visibleMechanic(page: Page): Promise<Mechanic | null> {
    for (const mechanic of ['spot-fix', 'evidence-highlight', 'sentence-build', 'listen-first'] as const) {
        if (await page.getByTestId(mechanic).isVisible().catch(() => false)) return mechanic;
    }
    return null;
}

/** Answers the item on screen correctly, with no tool and no hint. */
async function answerCurrentItemCorrectly(page: Page, mechanic: Mechanic): Promise<void> {
    const answer = await goldenAnswerForCurrentItem(page);
    switch (mechanic) {
        case 'spot-fix': {
            // The buggy token is the wrong word itself, so the token and the stem must agree on the fix.
            const tokens = page.locator('[data-testid^="spot-token-"]');
            const count = await tokens.count();
            for (let index = 0; index < count; index += 1) {
                const text = ((await tokens.nth(index).textContent()) ?? '').trim();
                const fix = GOLDEN_SPOT_FIX_BY_BUG_TOKEN[text];
                if (!fix) continue;
                expect(fix, 'the buggy token and the stem must agree on the fix').toBe(answer);
                await answerSpotFix(page, index, fix);
                return;
            }
            throw new Error(`no buggy token found among ${count} Spot & Fix tokens`);
        }
        case 'evidence-highlight': {
            // Finding a proof sentence unlocks the choices; the first passage sentence is always evidence.
            await expectTouchTargetsAtLeast44(page, '[data-testid^="evidence-segment-"]');
            await page.getByTestId('evidence-segment-0').click();
            await expect(page.getByTestId('evidence-choices')).toBeVisible();
            await page.getByTestId('evidence-choices').getByRole('button', { name: answer, exact: true }).click();
            return;
        }
        case 'listen-first': {
            // The choices sit underneath the player, so the item is answered with the text still hidden:
            // no text clue is requested, and nothing marks the attempt as guided.
            await expect(page.getByTestId('listen-show-text')).toBeVisible();
            await page.getByTestId('listen-answer-input').getByRole('button', { name: answer, exact: true }).click();
            return;
        }
        case 'sentence-build': {
            // Pack items are support level 1, so no tile is pre-placed: tap the whole sentence in order.
            for (const word of sentenceTiles(answer)) {
                await page.getByTestId('sentence-pool').getByRole('button', { name: word, exact: true }).click();
            }
            await page.getByTestId('sentence-submit').click();
            return;
        }
    }
}

// ---------------------------------------------------------------------------
// Flow 2
// ---------------------------------------------------------------------------

test('Flow 2 · distractor coaching, immediate repair, the Twin Verification Check, and the Restored Storybook Chapter', async ({ page }) => {
    test.setTimeout(180_000);
    const aiRequests = await coldStartMobile(page);

    // The built-in Golden Storybook Pack (P02): irregular verbs, authored coaching, siblings to twin.
    await page.getByTestId('play-golden-pack').click();
    await expect(page.getByTestId('spot-fix')).toBeVisible();
    await expectStorybookPackHud(page, 'Lost Clockwork Library: Past Tense & Story Clues');
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 1 / 10');
    await expect(page.getByTestId('story-progress-bar')).toHaveAttribute('aria-valuenow', '0');
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'Golden Storybook Pack on its first page');

    // ---- Deliberate overgeneralization: `visits`, the Clock-Thief's trap beside "Yesterday" -----
    await expect(page.getByTestId('battle-question-stem')).toContainText('Yesterday, Mia');
    await answerSpotFix(page, 2, 'visits');

    // The warm amber repair drawer names the learner's answer and coaches THAT trap (P03).
    const drawer = correctDrawer(page);
    await expect(drawer).toBeVisible();
    await expect(drawer).toContainText("Let's repair this page");
    await expect(page.getByTestId('companion-line')).toContainText('Clock-Thief');
    await expect(page.getByTestId('learner-wrong-answer')).toBeVisible();
    await expect(page.getByTestId('learner-wrong-answer')).toContainText('visits');
    const coaching = page.getByTestId('distractor-coaching');
    await expect(coaching).toBeVisible();
    await expect(coaching).toHaveAttribute('data-cause-tag', 'tense_confusion');
    await expect(coaching).toContainText('Visits is the present habit form');
    // Both the learner's answer and the coaching live INSIDE the amber drawer.
    await expect(drawer.getByTestId('distractor-coaching')).toBeVisible();
    await expect(drawer.getByTestId('learner-wrong-answer')).toBeVisible();
    await expect(drawer).toHaveClass(/border-amber-500/);

    // Zero penalty: the HUD only grew by the repair page, and the reassurance still stands.
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 1 / 11');
    await expect(page.getByTestId('storybook-pack-reassurance')).toHaveText('A miss opens a repair round — no health or gold lost.');
    await expect(page.getByTestId('feedback-continue-caption')).toHaveText("Got it, let's fix the next one");
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'amber repair drawer with distractor coaching');
    await continueButton(page).click();

    // ---- Immediate repair: same sentence, the clue scaffold lit, answered correctly -----------
    await expect(page.getByTestId('spot-fix')).toBeVisible();
    await expect(page.getByTestId('spot-clue-0')).toBeVisible();
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 2 / 11');
    await answerSpotFix(page, 2, 'visited');
    // The drawer printed this answer a moment ago, so whatever the learner opens, it is no solo win.
    // (Wait for the drawer first: a badge that is absent has to be absent from a rendered drawer.)
    await expect(correctDrawer(page)).toBeVisible();
    await expect(praise(page)).toHaveCount(0);
    await expectCorrectDrawerThenContinue(page);
    // The repaired page lights an amber repair spark on the story-page progress bar.
    await expect(page.getByTestId('story-page-1')).toHaveAttribute('data-state', 'repair');
    await expect(page.getByTestId('story-progress-repair')).toContainText('1 Repair spark');

    await waitForAnswerEventCount(page, 2);
    const opening = await readAnswerEvents(page);
    expect(opening.map((row) => row.result)).toEqual(['wrong', 'correct']);
    // A repair is `supported` by its ROLE, not by a hint: the learner opened nothing on this round.
    expect(opening[0]).toMatchObject({ result: 'wrong', hintUsed: false });
    expect(opening[1]).toMatchObject({ assessmentRole: 'immediate-repair', evidenceStrength: 'supported', hintUsed: false });

    // ---- Walk the rest of the session: every page correct, watching for the Twin Check -------
    // The Twin Verification Check (P04) is an unused sibling of the repaired construct in a
    // strictly different sentence, scheduled two steps after the repair. The queue tail is
    // re-prioritised after every answer, so the twin is found by its badge rather than by a slot.
    // `visited` models every page of the session in order, so its indices are the HUD's pages.
    let twinStem = '';
    let twinMechanic: Mechanic | null = null;
    let twinPageCounter = '';
    const visited: Array<{ mechanic: Mechanic | null; twin: boolean }> = [
        { mechanic: 'spot-fix', twin: false }, // page 1 · the deliberate miss
        { mechanic: 'spot-fix', twin: false }  // page 2 · the immediate repair
    ];
    for (let step = 0; step < 16; step += 1) {
        if (await page.getByRole('heading', { name: /MISSION/ }).isVisible().catch(() => false)) break;

        const mechanic = await visibleMechanic(page);
        const isTwin = await page.getByTestId('twin-repair-badge').isVisible().catch(() => false);
        visited.push({ mechanic, twin: isTwin });
        if (isTwin) {
            twinStem = (await page.getByTestId('battle-question-stem').textContent()) ?? '';
            twinMechanic = mechanic;
            twinPageCounter = (await page.getByTestId('storybook-pack-counter').textContent()) ?? '';
            await expect(page.getByTestId('twin-repair-badge')).toContainText('Rule Check');
            // A quiet, encouraging marker: it is ordinary practice, never a probe label.
            await expect(page.getByText('Transfer Check')).toHaveCount(0);
            await expectNoHorizontalOverflow(page);
            await expectNoSeriousAxeViolations(page, 'Twin Verification Check page');
        }
        if (!mechanic) throw new Error(`Unrecognised mechanic at step ${step}; visited so far: ${JSON.stringify(visited)}`);

        await answerCurrentItemCorrectly(page, mechanic);
        if (isTwin) {
            // A twin is a genuinely new sentence answered with the pouch shut: that IS a solo win, and
            // Lumi says so. (The immediate repair above, whose answer the drawer had just printed, did not.)
            await expect(praise(page)).toBeVisible();
        }
        await expectCorrectDrawerThenContinue(page);
    }

    // Exactly one twin, in a strictly different sentence than the repaired one, same construct.
    expect(visited.filter((entry) => entry.twin)).toHaveLength(1);
    expect(twinMechanic).toBe('listen-first');
    expect(twinStem).toContain('Yesterday, Ava');
    expect(twinStem).not.toContain('Yesterday, Mia');
    expect(twinStem).toContain('(visit)');
    // "Two steps later": the twin sits exactly three pages after the repair page (page 2), so two
    // other pages are answered in between. Priority sorting never moves it.
    const repairIndex = 1;
    const twinIndex = visited.findIndex((entry) => entry.twin);
    expect(twinIndex - repairIndex).toBe(3);
    expect(visited.slice(repairIndex + 1, twinIndex).map((entry) => entry.twin)).toEqual([false, false]);
    // The same fact as the learner sees it: page 5 of 12, three pages after the repair on page 2.
    expect(twinPageCounter).toBe('Page 5 / 12');
    // The session reached its full, honest length: 10 pack pages + repair + twin.
    expect(visited).toHaveLength(12);
    await expect(page.getByRole('heading', { name: /MISSION/ })).toBeVisible();

    // ---- Persisted evidence across the whole session ----------------------------------------
    // 10 pack pages + the immediate repair + the twin = 12 answers, of which 11 are correct.
    await waitForAnswerEventCount(page, 12);
    const answers = await readAnswerEvents(page);
    expect(answers).toHaveLength(12);
    expect(answers.filter((row) => row.result === 'wrong')).toHaveLength(1);
    const repairs = answers.filter((row) => row.assessmentRole === 'immediate-repair');
    expect(repairs).toHaveLength(1);
    expect(repairs[0]).toMatchObject({ result: 'correct', evidenceStrength: 'supported', hintUsed: false });
    // The twin is an ordinary first-exposure practice retrieval. It is honest on both counts: no tool
    // or hint was used (`hintUsed: false`), and because it re-exposes the `visited` target the learner
    // already met this session, P04's same-target policy keeps it at `supported` rather than inflating
    // it into a fresh independent claim. It never claims delayed or transfer evidence either.
    const twins = answers.filter((row) => row.itemFamilyId === 'family_past_regular_visited');
    expect(twins).toHaveLength(3);
    expect(twins.map((row) => row.result)).toEqual(['wrong', 'correct', 'correct']);
    expect(twins.map((row) => row.assessmentRole)).toEqual(['practice', 'immediate-repair', 'practice']);
    expect(twins[2]).toMatchObject({ evidenceStrength: 'supported', hintUsed: false, learningObjectiveId: 'past_tense_basic' });
    expect(answers.every((row) => row.evidenceStrength !== 'delayed-independent' && row.evidenceStrength !== 'transfer-independent')).toBe(true);
    // A miss never becomes an "independent item": its row carries no hint, and every seal and evidence
    // counter in the app filters on `result === 'correct'` before reading a strength.
    expect(opening[0].result).toBe('wrong');
    // Every untouched page outside the repaired family was answered with nothing open.
    const solo = answers.filter((row) => row.itemFamilyId !== 'family_past_regular_visited');
    expect(solo).toHaveLength(9);
    expect(solo.every((row) => row.result === 'correct' && row.hintUsed === false)).toBe(true);
    // Eight were real solo wins at support level 1. The ninth (`played`) is honestly `supported`: the
    // successful repair triggered the same adaptive step a tool does (`repair-confirmation`), raising the
    // next past-tense item to support level 2 with its time clue showing. Nothing was inflated.
    const scaffolded = solo.filter((row) => row.evidenceStrength === 'supported');
    expect(scaffolded).toHaveLength(1);
    expect(scaffolded[0]).toMatchObject({ itemFamilyId: 'family_past_regular_played', supportLevel: 2, hintUsed: false });
    expect(solo.filter((row) => row.evidenceStrength === 'independent')).toHaveLength(8);
    expect(solo.filter((row) => row.evidenceStrength === 'independent').every((row) => row.supportLevel === 1)).toBe(true);
    expect(JSON.stringify(answers)).not.toMatch(/apiKey|openrouter|sk-/i);

    // ---- Restored Storybook Chapter on the Mission Report (P07) -----------------------------
    const chapterCard = page.getByTestId('story-chapter-card');
    await expect(chapterCard).toBeVisible();
    await expect(chapterCard).toHaveAttribute('data-export-private', 'true');
    await expect(chapterCard).toContainText('Lost Clockwork Library');
    // Eleven correct answers restore every page (a miss never removes one).
    await expect(chapterCard).toHaveAttribute('data-restored-pages', '5');
    await expect(page.getByTestId('story-chapter-progress')).toContainText('5');
    const pageTabs = page.locator('[data-testid^="story-page-tab-"]');
    await expect(pageTabs).toHaveCount(5);
    await expect(page.locator('[data-testid^="story-page-tab-"][data-restored="true"]')).toHaveCount(5);
    await expectTouchTargetsAtLeast44(page, '[data-testid^="story-page-tab-"]');

    // Interactive page tabs: roving tabindex, click, arrow keys, Home / End.
    const tabs = page.getByRole('tab');
    await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
    await expect(tabs.nth(2)).toHaveAttribute('tabindex', '-1');
    await page.getByTestId('story-page-tab-3').click();
    await expect(page.getByTestId('story-page-tab-3')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('story-page-title')).toContainText('The Glowing Owl');
    await expect(page.getByTestId('story-paragraph-en')).toContainText('Last night Leo saw a glowing owl');
    // The page uses the pack's irregular past forms and underlines them gently.
    await expect(page.getByTestId('story-paragraph-en').locator('mark')).toContainText(['Last night', 'saw', 'played']);
    await page.getByTestId('story-page-tab-3').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('story-page-tab-4')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('story-page-title')).toContainText('The Silver Gear');
    await page.keyboard.press('End');
    await expect(page.getByTestId('story-page-tab-5')).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('story-page-title')).toContainText('The Lantern Hall');

    // Every page shows its own inline SVG vignette, restored (no fog). Narration is off in Settings,
    // so no Listen button is offered.
    const scenes: string[] = [];
    for (const pageNumber of [1, 2, 3, 4, 5]) {
        await page.getByTestId(`story-page-tab-${pageNumber}`).click();
        await expect(page.getByTestId('story-scene')).toHaveAttribute('data-restored', 'true');
        await expect(page.getByTestId('story-scene-fog')).toHaveCount(0);
        scenes.push((await page.getByTestId('story-scene').getAttribute('data-scene')) ?? '');
    }
    expect(scenes).toEqual(['clock-gate', 'brass-shelves', 'glowing-owl', 'silver-gear', 'lantern-hall']);
    await expect(page.getByTestId('story-chapter-listen')).toHaveCount(0);

    // Optional Chinese peek: off by default, one tap to show, one tap to hide.
    const zhToggle = page.getByTestId('story-chapter-toggle-zh');
    await expectTouchTargetsAtLeast44(page, '[data-testid="story-chapter-toggle-zh"]');
    await expect(zhToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId('story-paragraph-zh')).toHaveCount(0);
    await zhToggle.click();
    await expect(zhToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByTestId('story-paragraph-zh')).toBeVisible();
    await expect(page.getByTestId('story-paragraph-zh')).toHaveAttribute('lang', 'zh-CN');
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'storybook chapter with the Chinese peek open');
    await zhToggle.click();
    await expect(page.getByTestId('story-paragraph-zh')).toHaveCount(0);
    // Changing page re-hides the peek: every page invites an English-first read.
    await zhToggle.click();
    await page.getByTestId('story-page-tab-1').click();
    await expect(page.getByTestId('story-paragraph-zh')).toHaveCount(0);
    await expect(zhToggle).toHaveAttribute('aria-expanded', 'false');

    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'mission report with the fully restored storybook chapter');

    expect(aiRequests).toEqual([]);
});

// ---------------------------------------------------------------------------
// Flow 3
// ---------------------------------------------------------------------------

test('Flow 3 · Mechanic-as-scaffold ladder: trap tiles in Sentence Builder and L0 free typing in Spot & Fix at 375px, light and dark (P10)', async ({ page, browser }) => {
    test.setTimeout(180_000);
    const aiRequests = await coldStartMobile(page, { width: 375 });
    await page.getByRole('button', { name: 'Import Unit Pack (.wqpack.json)' }).waitFor();
    await page.getByTestId('pack-file-input').setInputFiles({
        name: 'ladder.wqpack.json',
        mimeType: 'application/json',
        buffer: Buffer.from(LADDER_PACK_JSON)
    });

    // ---- Q1 · Sentence Builder at support level 1: the Signpost's two traps sit in the pool --------
    await expect(page.getByTestId('sentence-build')).toBeVisible();
    await expectStorybookPackHud(page, 'The Clockwork Ladder');
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 1 / 3');
    await expect(page.getByTestId('sentence-distractor-notice')).toHaveText('Watch out: 2 extra trap words do not belong.');
    await expect(page.getByTestId('sentence-placed-counter')).toHaveText('0 / 7 words placed');
    // Nine tiles for a seven-word sentence, and nothing in the DOM marks which two are the traps.
    const tiles = page.locator('[data-testid^="sentence-tile-"]');
    await expect(tiles).toHaveCount(9);
    await expect(page.locator('[data-distractor], [data-trap]')).toHaveCount(0);
    await expectTouchTargetsAtLeast44(page, '[data-testid^="sentence-tile-"]');
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'Sentence Builder with two trap tiles (light, 375px)');

    const pool = page.getByTestId('sentence-pool');
    const tap = (word: string) => pool.getByRole('button', { name: word, exact: true }).click();
    // Fall for the trap on purpose: the tray fills at seven words, the real full stop is locked out,
    // and the hint says the sentence is full without ever saying which word is the trap.
    for (const word of ['in', 'The', 'library', 'opens', 'at', 'nine', 'o’clock']) await tap(word);
    await expect(page.getByTestId('sentence-placed-counter')).toHaveText('7 / 7 words placed');
    await expect(page.getByTestId('sentence-progress-hint')).toContainText('Sentence full');
    await expect(pool.getByRole('button', { name: '.', exact: true })).toBeDisabled();
    await expect(pool.getByRole('button', { name: 'on', exact: true })).toBeDisabled();
    await expect(page.getByTestId('sentence-submit')).toBeEnabled();
    await expectNoHorizontalOverflow(page);
    // Take the trap back out: the pool re-opens and the real word goes in.
    await page.getByRole('button', { name: 'Remove in' }).click();
    await expect(page.getByTestId('sentence-placed-counter')).toHaveText('6 / 7 words placed');
    await expect(pool.getByRole('button', { name: 'in', exact: true })).toBeEnabled();
    await tap('.');
    await expect(page.getByTestId('sentence-submit')).toBeEnabled();
    await expectTouchTargetsAtLeast44(page, '[data-testid="sentence-submit"], [data-testid="sentence-undo"]');
    await page.getByTestId('sentence-submit').click();
    await expectCorrectDrawerThenContinue(page);

    // ---- Q2 · Spot & Fix at support level 0: type the fix from memory, Enter submits -----------------
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 2 / 3');
    await expect(page.getByTestId('battle-question-stem')).toContainText('Yesterday, Mia');
    await expect(page.getByTestId('spot-fix')).toBeVisible();
    await expect(page.getByTestId('spot-free-input')).toHaveCount(0);
    await expectTouchTargetsAtLeast44(page, '[data-testid^="spot-token-"]');
    await page.getByTestId('spot-token-2').click();
    const freeInput = page.getByTestId('spot-free-input');
    await expect(freeInput).toBeVisible();
    await expect(freeInput).toBeFocused();
    await expect(page.getByTestId('spot-fix-options')).toHaveCount(0);
    await expect(page.getByTestId('spot-free-submit')).toBeDisabled();
    await expect(page.getByTestId('spot-reveal-options')).toHaveText('Show choices (counts as a clue)');
    await expectTouchTargetsAtLeast44(page, '[data-testid="spot-free-input"], [data-testid="spot-free-submit"], [data-testid="spot-reveal-options"]');
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'L0 free-typing Spot & Fix (light, 375px)');
    // Nothing opened, nothing revealed: honest independent evidence at support level 0.
    await freeInput.fill('went');
    await freeInput.press('Enter');
    await expect(correctDrawer(page)).toBeVisible();
    await expect(praise(page)).toBeVisible();
    await expectCorrectDrawerThenContinue(page);

    // ---- Q3 · the same rung, but the learner asks for the choices: an honest clue -------------------
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 3 / 3');
    await expect(page.getByTestId('battle-question-stem')).toContainText('Last night, Leo');
    await page.getByTestId('spot-token-3').click();
    await expect(page.getByTestId('spot-free-input')).toBeVisible();
    await page.getByTestId('spot-reveal-options').click();
    // The choices are ordinary fix options now, the typing box and the reveal button are gone (so the
    // clue can only ever count once), and the standard hint banner is the system's own record of it.
    await expect(page.getByTestId('spot-fix-options')).toBeVisible();
    await expect(page.getByTestId('spot-free-input')).toHaveCount(0);
    await expect(page.getByTestId('spot-reveal-options')).toHaveCount(0);
    await expect(page.getByText('This verb does not take -ed.')).toBeVisible();
    await expect(page.getByTestId('spot-options-revealed-note')).toContainText('counts as a guided clue');
    await expectTouchTargetsAtLeast44(page, '[data-testid^="spot-option-"]');
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'L0 Spot & Fix after revealing the choices (light, 375px)');
    await page.getByTestId('spot-option-saw').click();
    await expect(correctDrawer(page)).toBeVisible();
    await expect(praise(page)).toHaveCount(0);
    await expectCorrectDrawerThenContinue(page);

    // ---- Persisted evidence: honest at every rung of the ladder --------------------------------------
    await waitForAnswerEventCount(page, 3);
    const answers = await readAnswerEvents(page);
    expect(answers).toHaveLength(3);
    expect(answers.map((row) => row.itemFamilyId)).toEqual([
        'family_preposition_clock_at',
        'family_past_irregular_went',
        'family_past_irregular_saw'
    ]);
    expect(answers.every((row) => row.result === 'correct')).toBe(true);
    // Leaving both traps out of a level-1 sentence is an independent win.
    expect(answers[0]).toMatchObject({ evidenceStrength: 'independent', hintUsed: false, supportLevel: 1 });
    // Producing the fix from memory at level 0 is independent evidence too.
    expect(answers[1]).toMatchObject({ evidenceStrength: 'independent', hintUsed: false, supportLevel: 0 });
    // Revealing the choices from free typing is a clue: supported, hintUsed, and no strategy involved.
    expect(answers[2]).toMatchObject({ evidenceStrength: 'supported', hintUsed: true, supportLevel: 0 });
    expect(answers[2].strategyUsed ?? null).toBeNull();
    expect(JSON.stringify(answers)).not.toMatch(/apiKey|openrouter|sk-/i);
    expect(aiRequests).toEqual([]);

    // ---- Dark theme: both new surfaces pass the same WCAG AA gate --------------------------------------
    // (axe only analyses pages that belong to an explicit browser context.)
    const darkContext = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const dark = await darkContext.newPage();
    const darkAiRequests = await coldStartMobile(dark, { width: 375, theme: 'dark' });
    await expect(dark.locator('html')).toHaveClass(/dark/);
    await dark.getByRole('button', { name: 'Import Unit Pack (.wqpack.json)' }).waitFor();
    await dark.getByTestId('pack-file-input').setInputFiles({
        name: 'ladder.wqpack.json',
        mimeType: 'application/json',
        buffer: Buffer.from(LADDER_PACK_JSON)
    });
    await expect(dark.getByTestId('sentence-distractor-notice')).toBeVisible();
    await expectNoSeriousAxeViolations(dark, 'Sentence Builder with two trap tiles (dark, 375px)');

    const darkPool = dark.getByTestId('sentence-pool');
    for (const word of ['The', 'library', 'opens', 'at', 'nine', 'o’clock', '.']) {
        await darkPool.getByRole('button', { name: word, exact: true }).click();
    }
    await dark.getByTestId('sentence-submit').click();
    await expectCorrectDrawerThenContinue(dark);
    await dark.getByTestId('spot-token-2').click();
    await expect(dark.getByTestId('spot-free-input')).toBeVisible();
    await expectNoSeriousAxeViolations(dark, 'L0 free-typing Spot & Fix (dark, 375px)');
    await dark.getByTestId('spot-reveal-options').click();
    await expect(dark.getByTestId('spot-fix-options')).toBeVisible();
    await expectNoSeriousAxeViolations(dark, 'L0 Spot & Fix after revealing the choices (dark, 375px)');
    expect(darkAiRequests).toEqual([]);
    await darkContext.close();
});

// ---------------------------------------------------------------------------
// Flow 4
// ---------------------------------------------------------------------------

/** The later built-in chapters exactly as the shelf names them (P11; Chapter 4 from V3 / Q02; Chapters 5–6 from V4 / R05). */
const SHELF_CHAPTERS = [
    { packId: 'starter-moonlit-observatory', badge: 'Chapter 2', title: 'Moonlit Botanical Observatory', titleZh: '月光植物天文台', focus: 'Routines, prepositions & reading clues', items: 18, track: 'Foundations', slug: 'moonlit-botanical-observatory-routines-prepositions-clues' },
    { packId: 'starter-whispering-harbor', badge: 'Chapter 3', title: 'Harbor of Whispering Maps', titleZh: '低语海港地图集', focus: 'Pronouns, inference & irregular past', items: 18, track: 'Foundations', slug: 'harbor-of-whispering-maps-pronouns-inference-irregular-past' },
    { packId: 'starter-lantern-market', badge: 'Chapter 4', title: 'Lantern Market of Irregular Verbs', titleZh: '不规则动词灯笼集市', focus: 'Irregular past, routines & reading clues', items: 25, track: 'Foundations', slug: 'lantern-market-of-irregular-verbs-shape-shifters-routines-clues' },
    { packId: 'starter-cloudbridge-weather', badge: 'Chapter 5', title: 'Cloudbridge Weather Station', titleZh: '云桥气象站', focus: 'Irregular past, routines & storm clues', items: 20, track: 'Bridge', slug: 'cloudbridge-weather-station-shape-shifters-logbooks-storm-clues' },
    { packId: 'starter-forgotten-letters', badge: 'Chapter 6', title: 'Archive of Forgotten Letters', titleZh: '遗忘信件档案馆', focus: 'Irregular past, pronoun reference & postmark clues', items: 20, track: 'Bridge', slug: 'archive-of-forgotten-letters-shape-shifters-pronouns-postmark-cl' }
] as const;

/** The shelf opens on `All`, so every later chapter card is on the desk and carries its track pill (V4 / R05). */
async function expectShelfCards(page: Page, label: string) {
    const shelf = page.getByTestId('storybook-shelf');
    await expect(shelf).toBeVisible();
    await expect(shelf.getByRole('heading', { level: 3, name: 'Storybook Shelf' })).toBeVisible();
    await expect(shelf).toContainText('Six built-in story chapters');
    await expect(shelf).toContainText('no AI key');
    for (const chapter of SHELF_CHAPTERS) {
        const card = page.getByTestId(`play-starter-pack-${chapter.packId}`);
        await expect(card).toBeVisible();
        await expect(card).toHaveAttribute('type', 'button');
        await expect(card).toContainText(chapter.badge);
        await expect(card).toContainText(chapter.title);
        await expect(card).toContainText(chapter.titleZh);
        await expect(card).toContainText(chapter.focus);
        await expect(card).toContainText(`${chapter.items} items`);
        await expect(card).toContainText('Play this chapter');
        await expect(page.getByTestId(`shelf-track-${chapter.packId}`)).toHaveText(chapter.track);
        // WCAG 2.5.3 Label in Name: the visible card text *is* the accessible name, with no aria-label to drift from it.
        await expect(card).not.toHaveAttribute('aria-label', /./);
    }
    // The track filter is a labelled group of three 44px aria-pressed toggles, `All` pressed by default (V4 / R05).
    const filter = shelf.getByRole('group', { name: 'Filter chapters by track' });
    await expect(filter).toBeVisible();
    await expect(filter.getByRole('button')).toHaveCount(3);
    await expect(page.getByTestId('shelf-filter-all')).toHaveText('All (5)');
    await expect(page.getByTestId('shelf-filter-all')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('shelf-filter-foundations')).toHaveText('Foundations (Ch 2–4)');
    await expect(page.getByTestId('shelf-filter-foundations')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('shelf-filter-bridge')).toHaveText('Bridge (Ch 5–6)');
    await expect(page.getByTestId('shelf-filter-bridge')).toHaveAttribute('aria-pressed', 'false');
    await expectTouchTargetsAtLeast44(page, '[data-testid^="shelf-filter-"]');
    // Chapter 1 is not repeated on the shelf: it keeps its own button right above it.
    await expect(page.locator('[data-testid="play-starter-pack-golden-lost-clockwork-library"]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Play the Golden Storybook Pack' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Open Story Codex' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Import Unit Pack (.wqpack.json)' })).toBeVisible();
    await expectTouchTargetsAtLeast44(page, '[data-testid^="play-starter-pack-"]');
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, label);
}

/** The track filter narrows the shelf to one track and `All` brings every chapter back, in both themes (V4 / R05). */
async function expectShelfTrackFilter(page: Page, label: string) {
    await page.getByTestId('shelf-filter-foundations').click();
    await expect(page.getByTestId('shelf-filter-foundations')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('shelf-filter-all')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('[data-testid^="play-starter-pack-"]')).toHaveCount(3);
    await expect(page.getByTestId('play-starter-pack-starter-cloudbridge-weather')).toHaveCount(0);
    await expect(page.getByTestId('play-starter-pack-starter-forgotten-letters')).toHaveCount(0);

    await page.getByTestId('shelf-filter-bridge').click();
    await expect(page.getByTestId('shelf-filter-bridge')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-testid^="play-starter-pack-"]')).toHaveCount(2);
    await expect(page.getByTestId('play-starter-pack-starter-moonlit-observatory')).toHaveCount(0);
    await expect(page.getByTestId('play-starter-pack-starter-cloudbridge-weather')).toBeVisible();
    await expect(page.getByTestId('play-starter-pack-starter-forgotten-letters')).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, label);

    await page.getByTestId('shelf-filter-all').click();
    await expect(page.getByTestId('shelf-filter-all')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-testid^="play-starter-pack-"]')).toHaveCount(5);
}

test('Flow 4 · Storybook Shelf: Chapters 2 and 3 launch from the home desk with zero AI (also in Kid Focus Mode), the Pack Studio exports any chapter, at 375px in light and dark (P11)', async ({ page, browser }) => {
    test.setTimeout(180_000);
    const aiRequests = await coldStartMobile(page, { width: 375 });
    await page.getByRole('button', { name: 'Import Unit Pack (.wqpack.json)' }).waitFor();

    // ---- The shelf on the home desk: calm, 44px, bilingual, AA, no overflow ----------------------
    await expectShelfCards(page, 'home screen with the Storybook Shelf (light, 375px)');
    await expectShelfTrackFilter(page, 'home screen with the Storybook Shelf track filter (light, 375px)');

    // ---- Kid Focus Mode keeps the shelf on the calm desk ------------------------------------------
    await page.getByTestId('learner-focus-toggle').click();
    await expect(page.getByTestId('learner-focus-desk')).toBeVisible();
    await expect(page.getByTestId('studio-tools')).toHaveCount(0);
    await expectShelfCards(page, 'home screen in Kid Focus Mode with the Storybook Shelf (light, 375px)');
    await page.getByTestId('learner-focus-toggle').click();
    await expect(page.getByTestId('studio-tools')).toBeVisible();

    // ---- Launch Chapter 2 from the shelf: a real ten-page session of that pack, zero AI -----------
    await page.getByTestId('play-starter-pack-starter-moonlit-observatory').click();
    await expectStorybookPackHud(page, 'Moonlit Botanical Observatory: Routines, Prepositions & Clues');
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 1 / 10');
    // First served item is the pack's own first Spot & Fix (Nora waters the moon-blooms).
    await expect(page.getByTestId('spot-fix')).toBeVisible();
    await answerSpotFix(page, 3, 'waters');
    await expectCorrectDrawerThenContinue(page);
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 2 / 10');
    // Second served item: the Fog-Clue inference passage, exactly the pinned session order.
    await expect(page.getByTestId('evidence-highlight')).toBeVisible();
    await expect(page.getByTestId('evidence-segment-0')).toContainText('The path to the glasshouse turns dark at five.');
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'Chapter 2 session from the Storybook Shelf (light, 375px)');
    await waitForAnswerEventCount(page, 1);
    const observatoryAnswers = await readAnswerEvents(page);
    expect(observatoryAnswers).toHaveLength(1);
    expect(observatoryAnswers[0]).toMatchObject({ result: 'correct', evidenceStrength: 'independent', itemFamilyId: 'family_present_routine_waters', supportLevel: 1 });

    // ---- Back to the desk, then Chapter 3 ------------------------------------------------------------
    await page.goto('/demo');
    await expectShelfCards(page, 'home screen after returning from Chapter 2 (light, 375px)');
    await page.getByTestId('play-starter-pack-starter-whispering-harbor').click();
    await expectStorybookPackHud(page, 'Harbor of Whispering Maps: Pronouns, Inference & Irregular Past');
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 1 / 10');
    // First served item: the Clock-Thief's `finded` disguise, the pack's own first Spot & Fix.
    await expect(page.getByTestId('spot-fix')).toBeVisible();
    await expect(page.getByTestId('spot-token-2')).toHaveText('finded');
    await answerSpotFix(page, 2, 'found');
    await expectCorrectDrawerThenContinue(page);
    await expect(page.getByTestId('evidence-highlight')).toBeVisible();
    await expect(page.getByTestId('evidence-segment-0')).toContainText('Kai spread the harbor map on the table.');
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'Chapter 3 session from the Storybook Shelf (light, 375px)');
    await waitForAnswerEventCount(page, 2);
    const answers = await readAnswerEvents(page);
    expect(answers).toHaveLength(2);
    expect(answers[1]).toMatchObject({ result: 'correct', evidenceStrength: 'independent', itemFamilyId: 'family_past_irregular_found', supportLevel: 1 });
    expect(JSON.stringify(answers)).not.toMatch(/apiKey|openrouter|sk-/i);

    // ---- Pack Studio: the chapter pills switch the whole studio to another chapter -----------------
    await page.goto('/demo');
    await page.getByRole('button', { name: 'Open Guardian Dashboard' }).click();
    await page.getByRole('tab', { name: 'Pack Studio' }).click();
    await expect(page.getByTestId('educator-pack-studio')).toBeVisible();
    const pills = page.getByRole('group', { name: 'Built-in storybook chapters' });
    await expect(pills).toBeVisible();
    // Six built-in chapters: four Foundations (Pedagogy V3 / Q02) and two Bridge (Classroom Ecosystem V4 / R05).
    await expect(pills.getByRole('button')).toHaveCount(6);
    await expect(pills.getByTestId('studio-starter-starter-cloudbridge-weather')).toContainText('Chapter 5');
    await expect(pills.getByTestId('studio-starter-starter-forgotten-letters')).toContainText('Chapter 6');
    await expect(pills.getByTestId('studio-starter-starter-lantern-market')).toContainText('Chapter 4');
    await expect(pills.getByTestId('studio-starter-starter-lantern-market')).toHaveAttribute('aria-pressed', 'false');
    await expect(pills.getByTestId('studio-starter-golden-lost-clockwork-library')).toHaveAttribute('aria-pressed', 'true');
    await expect(pills.getByTestId('studio-starter-golden-lost-clockwork-library')).toContainText('Chapter 1');
    await expectTouchTargetsAtLeast44(page, '[data-testid^="studio-starter-"]');
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'pack studio with the chapter pills (Chapter 1 selected)');

    await page.getByTestId('studio-starter-starter-moonlit-observatory').click();
    await expect(page.getByTestId('studio-starter-starter-moonlit-observatory')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('studio-starter-golden-lost-clockwork-library')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('studio-title')).toHaveValue('Moonlit Botanical Observatory: Routines, Prepositions & Clues');
    await expect(page.getByTestId('studio-title-zh')).toHaveValue('月光植物天文台：日常习惯、介词与细节线索');
    await expect(page.getByTestId('studio-grade-band')).toHaveValue('upper-primary');
    await expect(page.locator('[data-testid^="studio-item-"]')).toHaveCount(18);
    await expect(page.getByTestId('studio-item-observatory-waters-spot-fix')).toBeVisible();
    await expect(page.getByTestId('studio-item-past-visited-spot-fix')).toHaveCount(0);
    await expectNoSeriousAxeViolations(page, 'pack studio with the chapter pills (Chapter 2 selected)');

    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('studio-download').click();
    const download = await downloadPromise;
    const downloadPath = await download.path();
    if (!downloadPath) throw new Error('Expected a downloaded .wqpack.json file.');
    const chapterJson = await readFile(downloadPath, 'utf-8');
    expect(download.suggestedFilename()).toBe(`${SHELF_CHAPTERS[0].slug}.wqpack.json`);
    const chapterPack = JSON.parse(chapterJson) as { format: string; packId: string; title: string; titleZh?: string; gradeBand?: string; reviewerStatus: string; items: unknown[] };
    expect(chapterPack.format).toBe('word-quest-unit-pack');
    expect(chapterPack.packId).toBe(SHELF_CHAPTERS[0].slug);
    expect(chapterPack.title).toBe('Moonlit Botanical Observatory: Routines, Prepositions & Clues');
    expect(chapterPack.titleZh).toBe('月光植物天文台：日常习惯、介词与细节线索');
    expect(chapterPack.gradeBand).toBe('upper-primary');
    expect(chapterPack.reviewerStatus).toBe('educator-edited');
    expect(chapterPack.items).toHaveLength(18);
    expect(chapterJson).not.toMatch(/studentName|schoolId|apiKey|SENTINEL/);

    await page.getByTestId('studio-starter-starter-whispering-harbor').click();
    await expect(page.getByTestId('studio-title')).toHaveValue('Harbor of Whispering Maps: Pronouns, Inference & Irregular Past');
    await expect(page.locator('[data-testid^="studio-item-"]')).toHaveCount(18);
    await expect(page.getByTestId('studio-item-harbor-past-found-spot-fix')).toBeVisible();
    await expectNoSeriousAxeViolations(page, 'pack studio with the chapter pills (Chapter 3 selected)');
    expect(aiRequests).toEqual([]);

    // ---- Dark theme: the shelf (home + Focus Mode) and the studio pills pass the same WCAG AA gate -----
    // (axe only analyses pages that belong to an explicit browser context.)
    const darkContext = await browser.newContext({ viewport: { width: 375, height: 812 } });
    const dark = await darkContext.newPage();
    const darkAiRequests = await coldStartMobile(dark, { width: 375, theme: 'dark' });
    await expect(dark.locator('html')).toHaveClass(/dark/);
    await dark.getByRole('button', { name: 'Import Unit Pack (.wqpack.json)' }).waitFor();
    await expectShelfCards(dark, 'home screen with the Storybook Shelf (dark, 375px)');
    await expectShelfTrackFilter(dark, 'home screen with the Storybook Shelf track filter (dark, 375px)');
    await dark.getByTestId('learner-focus-toggle').click();
    await expect(dark.getByTestId('learner-focus-desk')).toBeVisible();
    await expectShelfCards(dark, 'home screen in Kid Focus Mode with the Storybook Shelf (dark, 375px)');
    await dark.getByTestId('play-starter-pack-starter-whispering-harbor').click();
    await expectStorybookPackHud(dark, 'Harbor of Whispering Maps: Pronouns, Inference & Irregular Past');
    await expect(dark.getByTestId('spot-fix')).toBeVisible();
    await expectNoHorizontalOverflow(dark);
    await expectNoSeriousAxeViolations(dark, 'Chapter 3 session launched from the Storybook Shelf in Kid Focus Mode (dark, 375px)');
    expect(darkAiRequests).toEqual([]);
    await darkContext.close();
});

// ---------------------------------------------------------------------------
// Flow 5
// ---------------------------------------------------------------------------

test('Flow 5 · Pilot kit: the Pack Studio live editor and printable worksheet, a zero-penalty audio fallback, and Strategy Independence on Adult Three Questions Q2 (P12, P13, P16)', async ({ page }) => {
    test.setTimeout(180_000);
    const aiRequests = await coldStartMobile(page);

    // ---- Before the pilot: the educator reviews Chapter 1 in the Pack Studio (P13) --------------------
    const ITEM_ID = 'past-visited-spot-fix';
    const AUTHORED_STEM = 'Yesterday, Mia ___ (visit) the clockwork library. Choose the correct past-tense verb.';
    const EDITED_STEM = 'Yesterday, Mia ___ (visit) the old library. Choose the correct past-tense verb.';
    const EDITED_TIP = 'Visits is the present habit form. Yesterday points to the past.';
    await page.getByRole('button', { name: 'Open Guardian Dashboard' }).click();
    await page.getByRole('tab', { name: 'Pack Studio' }).click();
    await expect(page.getByTestId('educator-pack-studio')).toBeVisible();
    await expect(page.locator('[data-testid^="studio-item-"]')).toHaveCount(23);

    const row = page.getByTestId(`studio-item-${ITEM_ID}`);
    const editButton = page.getByTestId(`studio-edit-${ITEM_ID}`);
    const stemField = page.getByTestId(`studio-edit-stem-${ITEM_ID}`);
    const statusField = page.getByTestId(`studio-edit-status-${ITEM_ID}`);
    const validation = page.getByTestId(`studio-edit-validation-${ITEM_ID}`);
    const saveButton = page.getByTestId(`studio-edit-save-${ITEM_ID}`);
    await expect(row).toContainText('practice · system-reviewed');
    await expect(editButton).toHaveAttribute('aria-expanded', 'false');
    await editButton.click();
    await expect(editButton).toHaveAttribute('aria-expanded', 'true');
    await expect(editButton).toHaveAttribute('aria-controls', `studio-editor-${ITEM_ID}`);
    // Opening the editor never toggles the item: its checkbox stays ticked.
    await expect(row).toHaveAttribute('data-enabled', 'true');
    await expect(row.getByRole('checkbox')).toBeChecked();
    await expect(stemField).toHaveValue(AUTHORED_STEM);
    await expect(statusField).toHaveValue('system-reviewed');
    // One bilingual coaching pair per WRONG option, and none for the answer.
    for (const optionIndex of [1, 2, 3]) {
        await expect(page.getByTestId(`studio-edit-tip-${ITEM_ID}-${optionIndex}`)).toBeVisible();
        await expect(page.getByTestId(`studio-edit-tip-zh-${ITEM_ID}-${optionIndex}`)).toBeVisible();
    }
    await expect(page.getByTestId(`studio-edit-tip-${ITEM_ID}-0`)).toHaveCount(0);
    await expectTouchTargetsAtLeast44(page, [
        `[data-testid="studio-editor-${ITEM_ID}"] input`,
        `[data-testid="studio-editor-${ITEM_ID}"] textarea`,
        `[data-testid="studio-editor-${ITEM_ID}"] select`,
        `[data-testid="studio-editor-${ITEM_ID}"] button`
    ].join(', '));
    await expect(validation).toHaveAttribute('role', 'status');
    await expect(validation).toHaveAttribute('data-state', 'valid');
    await expect(saveButton).toBeEnabled();

    // A grammar-form stem that prints its own answer is caught while the teacher types, and Save is
    // withheld: the pack validator would quarantine that item silently on export.
    await stemField.fill('Yesterday, Mia visited (visit) the clockwork library. Choose the correct past-tense verb.');
    await expect(validation).toHaveAttribute('role', 'alert');
    await expect(validation).toHaveAttribute('data-state', 'error');
    await expect(validation).toContainText('prints the answer ("visited")');
    await expect(saveButton).toBeDisabled();
    // Nothing was saved: the row still shows the authored stem and no Edited badge.
    await expect(row).toContainText(AUTHORED_STEM);
    await expect(page.getByTestId(`studio-edited-${ITEM_ID}`)).toHaveCount(0);

    // Fix the stem, reword the bilingual coaching for `visits`, promote the status, and save.
    await stemField.fill(EDITED_STEM);
    await expect(validation).toHaveAttribute('role', 'status');
    await expect(validation).toHaveAttribute('data-state', 'valid');
    await expect(saveButton).toBeEnabled();
    await page.getByTestId(`studio-edit-tip-${ITEM_ID}-1`).fill(EDITED_TIP);
    await page.getByTestId(`studio-edit-tip-zh-${ITEM_ID}-1`).fill('visits 是习惯现在时。Yesterday 指向过去。');
    await statusField.selectOption('educator-approved');
    await expect(statusField).toHaveValue('educator-approved');
    await saveButton.click();
    // The editor closes, focus returns to the Edit button, and exactly one row carries the edit.
    await expect(page.getByTestId(`studio-editor-${ITEM_ID}`)).toHaveCount(0);
    await expect(editButton).toBeFocused();
    await expect(editButton).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByTestId(`studio-edited-${ITEM_ID}`)).toHaveText('Edited');
    await expect(page.locator('[data-testid^="studio-edited-"]')).toHaveCount(1);
    await expect(row).toHaveAttribute('data-edited', 'true');
    await expect(row).toContainText('practice · educator-approved');
    await expect(row).toContainText(EDITED_STEM);
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'pack studio after an educator edit was saved');

    // Export: the promoted status and the edited coaching ride along, the authored cause tag survives,
    // and every other item is still `system-reviewed`.
    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('studio-download').click();
    const download = await downloadPromise;
    const downloadPath = await download.path();
    if (!downloadPath) throw new Error('Expected a downloaded .wqpack.json file.');
    expect(download.suggestedFilename()).toBe('lost-clockwork-library-past-tense-story-clues.wqpack.json');
    const exported = JSON.parse(await readFile(downloadPath, 'utf-8')) as {
        format: string;
        items: Array<{ id: string; reviewerStatus?: string; question: string; distractorFeedback?: Record<string, { causeTag?: string; tip: string; tipZh?: string }> }>;
    };
    expect(exported.format).toBe('word-quest-unit-pack');
    expect(exported.items).toHaveLength(23);
    expect(exported.items.find((item) => item.id === ITEM_ID)).toMatchObject({
        reviewerStatus: 'educator-approved',
        question: EDITED_STEM,
        distractorFeedback: {
            visits: { causeTag: 'tense_confusion', tip: EDITED_TIP, tipZh: 'visits 是习惯现在时。Yesterday 指向过去。' }
        }
    });
    expect(exported.items.every((item) => item.id === ITEM_ID || item.reviewerStatus === 'system-reviewed')).toBe(true);
    await expect(page.getByTestId('studio-build-ready')).toContainText('Pack ready: 23 items');

    // ---- The paper worksheet: the Teacher Answer Key stays off until the teacher asks for it ------------
    await page.getByTestId('studio-print-worksheet').click();
    const modal = page.getByTestId('worksheet-modal');
    await expect(modal).toBeVisible();
    await expect(modal).toHaveAttribute('role', 'dialog');
    await expect(modal).toHaveAttribute('aria-modal', 'true');
    await expect(modal).toHaveAttribute('data-export-private', 'true');
    await expect(page.getByRole('dialog', { name: 'Printable Classroom Worksheet' })).toBeVisible();
    await expect(page.getByTestId('worksheet-close')).toBeFocused();
    await expect(page.getByTestId('worksheet-toggle-key')).not.toBeChecked();
    await expect(page.getByTestId('worksheet-answer-key')).toHaveCount(0);
    await expect(page.getByTestId('worksheet-story-pages')).toHaveCount(0);
    // The student sheet prints the edited stem and blank Name / Date lines, and no answer-key content.
    const sheet = page.getByTestId('worksheet-sheet');
    await expect(page.getByTestId(`worksheet-item-${ITEM_ID}`)).toContainText(EDITED_STEM);
    await expect(page.locator('[data-testid^="worksheet-item-"][data-kind]')).toHaveCount(23);
    await expect(page.getByTestId('worksheet-name-date')).toContainText(/Name: _{8,}/);
    await expect(page.getByTestId('worksheet-name-date')).toContainText(/Date: _{8,}/);
    await expect(sheet).not.toContainText(EDITED_TIP);
    await expect(sheet).not.toContainText('Yesterday signals the past, so the verb needs its -ed back.');
    await expectTouchTargetsAtLeast44(page, '[data-testid="worksheet-close"], [data-testid="worksheet-print-btn"], [data-testid="worksheet-toggle-key"]');
    // On a phone the sheet is taller than the dialog and holds no control of its own, so the preview is a
    // labelled scroll region that Tab reaches from the Print button and the keyboard can move; one more Tab
    // wraps back to Close (P18 full-page axe gate: `scrollable-region-focusable`).
    const preview = page.getByTestId('worksheet-scroll-region');
    await expect(preview).toHaveRole('region', { name: 'Worksheet preview (scrolls): Lost Clockwork Library: Past Tense & Story Clues' });
    await expect(preview).toHaveAttribute('tabindex', '0');
    await page.getByTestId('worksheet-print-btn').focus();
    await page.keyboard.press('Tab');
    await expect(preview).toBeFocused();
    await page.keyboard.press('End');
    await expect.poll(() => preview.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    await page.keyboard.press('Tab');
    await expect(page.getByTestId('worksheet-close')).toBeFocused();
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'printable worksheet with the Teacher Answer Key off');

    // The key is one explicit tap away, and then starts on its own printed page.
    await page.getByTestId('worksheet-toggle-key').click();
    await expect(page.getByTestId('worksheet-toggle-key')).toBeChecked();
    const key = page.getByTestId('worksheet-answer-key');
    await expect(key).toBeVisible();
    await expect(key).toHaveClass(/print:break-before-page/);
    await expect(key).toContainText('Teacher Answer Key');
    await expect(key.locator('li[data-testid^="worksheet-answer-"]')).toHaveCount(23);
    await expect(page.getByTestId(`worksheet-answer-${ITEM_ID}`)).toContainText('Answer: visited');
    await expect(page.getByTestId(`worksheet-answer-${ITEM_ID}`)).toContainText('Yesterday signals the past, so the verb needs its -ed back.');
    await expect(page.getByTestId(`worksheet-answer-${ITEM_ID}`)).toContainText(EDITED_TIP);
    await expectNoSeriousAxeViolations(page, 'printable worksheet with the Teacher Answer Key revealed');

    // Escape closes the dialog cleanly, focus returns to the Print button, and the body class is gone.
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('worksheet-modal')).toHaveCount(0);
    await expect(page.locator('body')).not.toHaveClass(/worksheet-print-open/);
    await expect(page.getByTestId('studio-print-worksheet')).toBeFocused();
    // Re-opening starts safe again: the key is off even though it was shown a moment ago.
    await page.getByTestId('studio-print-worksheet').click();
    await expect(page.getByTestId('worksheet-toggle-key')).not.toBeChecked();
    await expect(page.getByTestId('worksheet-answer-key')).toHaveCount(0);
    await page.getByTestId('worksheet-close').click();
    await expect(page.getByTestId('worksheet-modal')).toHaveCount(0);

    // ---- A classroom tablet with no speech engine: zero-penalty Listen-First fallback (P16) -------------
    // The Web Speech API is removed before any app code runs, which is what a locked-down or older
    // tablet looks like to the page. Nothing else about this browser changes.
    await page.addInitScript(() => {
        Object.defineProperty(window, 'speechSynthesis', { configurable: true, enumerable: true, get: () => undefined });
        Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, enumerable: true, get: () => undefined });
    });
    await page.goto('/demo');
    await page.getByRole('button', { name: 'Import Unit Pack (.wqpack.json)' }).waitFor();
    await page.getByTestId('pack-file-input').setInputFiles({
        name: 'pilot.wqpack.json',
        mimeType: 'application/json',
        buffer: Buffer.from(PILOT_PACK_JSON)
    });

    // ---- Q1 · the device cannot read the sentence aloud, so the text appears by itself -----------------
    await expect(page.getByTestId('listen-first')).toBeVisible();
    await expectStorybookPackHud(page, 'The Lantern Keeper’s Pilot');
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 1 / 3');
    const listenFirst = page.getByTestId('listen-first');
    await expect(listenFirst).toHaveAttribute('data-audio-available', 'false');
    // Pressing Listen is harmless: the engine is missing, so the page says so in words.
    await page.getByTestId('listen-play').click();
    await expect(listenFirst).toHaveAttribute('data-playback-status', 'unsupported');
    const unavailable = page.getByTestId('listen-audio-unavailable');
    await expect(unavailable).toBeVisible();
    await expect(unavailable).toHaveAttribute('data-fallback-reason', 'unsupported');
    await expect(unavailable).toContainText('Audio is not available on this device');
    await expect(unavailable).toContainText('This does not count as a clue');
    await expect(page.getByTestId('listen-transcript')).toBeVisible();
    await expect(page.getByTestId('listen-transcript')).toContainText('Mia polished the brass key until it shone. Here polished means ___.');
    // No "Show Text Clue" button is left to press, so nothing on this page can record a hint.
    await expect(page.getByTestId('listen-show-text')).toHaveCount(0);
    await expectTouchTargetsAtLeast44(page, '[data-testid="listen-play"], [data-testid="listen-play-slower"], [data-testid="listen-answer-input"] button');
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'Listen-First on a device with no speech engine (zero-penalty fallback)');
    await page.getByTestId('listen-answer-input').getByRole('button', { name: 'rubbed until clean', exact: true }).click();
    await expectCorrectDrawerThenContinue(page);

    // ---- Q2 · the Time Lens is a guided clue: honest `supported` evidence, never a solo win ------------
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 2 / 3');
    await expect(page.getByTestId('battle-question-stem')).toContainText('Yesterday, Mia');
    await expect(page.getByTestId('strategy-pouch')).toBeVisible();
    await page.getByTestId('strategy-pouch-toggle').click();
    await page.getByTestId('strategy-btn-time-lens').click();
    await expect(page.getByTestId('strategy-result')).toHaveAttribute('data-strategy-id', 'time-lens');
    await expect(page.getByTestId('strategy-clue')).toHaveText(['Yesterday']);
    await answerSpotFix(page, 2, 'went');
    await expect(correctDrawer(page)).toBeVisible();
    await expect(praise(page)).toHaveCount(0);
    await expectCorrectDrawerThenContinue(page);

    // ---- Q3 · a reading item answered with nothing open: independent -------------------------------------
    await expect(page.getByTestId('storybook-pack-counter')).toHaveText('Page 3 / 3');
    await expect(page.getByTestId('evidence-highlight')).toBeVisible();
    // Finding the proof sentence unlocks the choices; the first sentence is the evidence.
    await page.getByTestId('evidence-segment-0').click();
    await expect(page.getByTestId('evidence-choices')).toBeVisible();
    await page.getByTestId('evidence-choices').getByRole('button', { name: 'on a brass branch', exact: true }).click();
    await expectCorrectDrawerThenContinue(page);
    await expect(page.getByRole('heading', { name: /MISSION/ })).toBeVisible();

    await waitForAnswerEventCount(page, 3);
    const firstSession = await readAnswerEvents(page);
    expect(firstSession).toHaveLength(3);
    // P16 zero-penalty fallback: the device showed the text, the learner requested nothing, so the
    // hardware failure did not downgrade the evidence to `supported`.
    expect(firstSession[0]).toMatchObject({ result: 'correct', evidenceStrength: 'independent', hintUsed: false, itemFamilyId: 'family_vocab_polished_context' });
    expect(firstSession[0].strategyUsed ?? null).toBeNull();
    // P06: a tool is a clue: supported, hinted, and tagged with the tool that was opened.
    expect(firstSession[1]).toMatchObject({ result: 'correct', evidenceStrength: 'supported', hintUsed: true, strategyUsed: 'time-lens', itemFamilyId: 'family_past_irregular_went' });
    expect(firstSession[2]).toMatchObject({ result: 'correct', evidenceStrength: 'independent', hintUsed: false, itemFamilyId: 'family_reading_explicit_location' });

    // ---- A later session, pouch shut: the same objective solved without the tool (P12) --------------------
    // A tool honestly raises the NEXT item of its objective in the same session to support level 2, so
    // independence can only be shown later. The Golden Pack's first page is another `past_tense_basic`
    // item; it is answered here with every tool left alone.
    await page.goto('/demo');
    await page.getByTestId('play-golden-pack').click();
    await expect(page.getByTestId('spot-fix')).toBeVisible();
    await expectStorybookPackHud(page, 'Lost Clockwork Library: Past Tense & Story Clues');
    await expect(page.getByTestId('strategy-pouch')).toBeVisible();
    await expect(page.getByTestId('strategy-pouch-toggle')).toHaveAttribute('aria-expanded', 'false');
    await answerSpotFix(page, 2, 'visited');
    await expect(correctDrawer(page)).toBeVisible();
    await waitForAnswerEventCount(page, 4);
    const answers = await readAnswerEvents(page);
    expect(answers).toHaveLength(4);
    expect(answers[3]).toMatchObject({
        result: 'correct',
        evidenceStrength: 'independent',
        hintUsed: false,
        learningObjectiveId: 'past_tense_basic',
        itemFamilyId: 'family_past_regular_visited'
    });
    expect(answers[3].strategyUsed ?? null).toBeNull();
    expect(JSON.stringify(answers)).not.toMatch(/apiKey|openrouter|sk-/i);

    // ---- Reading the evidence honestly: Adult Three Questions, Q2 (P12) ----------------------------------
    await page.goto('/demo');
    await page.getByRole('button', { name: 'Open Guardian Dashboard' }).click();
    await expect(page.getByRole('tab', { name: 'Overview' })).toHaveAttribute('aria-selected', 'true');
    const q2 = page.getByTestId('adult-q2');
    // Four answers, one of them a tool-assisted `supported` attempt: counts only, and the hint rate is
    // shown because the window has reached three attempts.
    await expect(q2).toContainText('1 supported attempts, 0 repair(s) completed, hint use 25%');
    await expect(page.getByTestId('adult-q2-strategies')).toContainText('Strategy Pouch tools were opened on 1 answer(s); most-used tool: Time Lens.');
    await expect(page.getByTestId('adult-q2-independence')).toContainText('After practising with a strategy tool, 1 item(s) were later solved without it, across 1 objective(s): Basic Past Tense.');
    // The tool answer itself was `supported`, so it is the LATER solo answer that counts as progression.
    await expect(page.getByTestId('adult-q1')).toContainText('3 independent correct answers across 3 objective(s)');
    // Nothing was repaired, so no Twin Verification Check ran and that line stays off.
    await expect(page.getByTestId('adult-q2-twin-checks')).toHaveCount(0);
    await expectNoHorizontalOverflow(page);
    await expectNoSeriousAxeViolations(page, 'Adult Three Questions with the Strategy Independence line');

    expect(aiRequests).toEqual([]);
});
