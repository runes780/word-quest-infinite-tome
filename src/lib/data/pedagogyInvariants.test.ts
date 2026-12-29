import type { LearningEvent, MistakeRecord, ObjectiveMasteryRecord } from '@/db/db';
import type { Monster } from '@/store/gameStore';
import { buildAnswerLearningEvidence, effectiveHintUsed } from '@/store/modules/answerLearningEvidence';
import { buildImmediateRepairQuestion } from '@/store/modules/questionFlow';
import { deriveAdultThreeQuestions } from '@/components/educator/AdultThreeQuestionsCard';
import { detectSpeechLocale } from '@/lib/tts';
import {
    CLOUDBRIDGE_WEATHER_PACK,
    CLOUDBRIDGE_WEATHER_PACK_ID,
    CLOUDBRIDGE_WEATHER_PACK_JSON,
    FORGOTTEN_LETTERS_PACK,
    FORGOTTEN_LETTERS_PACK_JSON,
    LANTERN_MARKET_PACK,
    LANTERN_MARKET_PACK_ID,
    LANTERN_MARKET_PACK_JSON,
    MOONLIT_OBSERVATORY_PACK,
    MOONLIT_OBSERVATORY_PACK_JSON,
    STARTER_UNIT_PACKS,
    STARTER_UNIT_PACK_ITEM_COUNT,
    WHISPERING_HARBOR_PACK,
    WHISPERING_HARBOR_PACK_JSON,
    cloudbridgeWeatherMonsters,
    forgottenLettersMonsters,
    lanternMarketMonsters,
    moonlitObservatoryMonsters,
    whisperingHarborMonsters,
    type StarterPackMeta
} from './starterUnitPacks';
import { GOLDEN_UNIT_PACK, GOLDEN_UNIT_PACK_JSON, goldenUnitPackMonsters } from './goldenUnitPack';
import {
    FORBIDDEN_PACK_KEYS,
    parseUnitPackJson,
    serializeUnitPack,
    type ReviewedUnitPack,
    type UnitPackMonster
} from './unitPack';
import {
    DISTRACTOR_TILE_MAX,
    DISTRACTOR_TILE_MIN,
    normalizeForTileMatch,
    type EvidenceHighlightPayload,
    type ListenFirstPayload,
    type SentenceBuildPayload,
    type SpotFixPayload
} from './questionInteractions';
import { GRAMMAR_FORM_OBJECTIVE_IDS, questionStemLeaksAnswer } from './controlledContentPack';
import { lookupDistractorFeedback, type DistractorFeedbackEntry, type DistractorFeedbackMap } from './distractorFeedback';
import {
    LINGUISTIC_STRATEGIES,
    LINGUISTIC_STRATEGY_IDS,
    MAX_STRATEGIES_PER_QUESTION,
    MIN_ECHO_READ_CANDIDATES,
    applyLinguisticStrategy,
    availableStrategiesForQuestion,
    strategyHabit,
    strategyOptionPool,
    textLeaksAnswer,
    type LinguisticStrategyId,
    type LinguisticStrategyResult,
    type EchoReadCandidate,
    type StrategyLanguage
} from './linguisticStrategies';
import { distinctIndependentItemCount, sealTierForObjective } from './storyCodex';
import {
    MAX_SESSION_LENGTH_FOR_TWIN,
    MAX_TWIN_REPAIRS_PER_SESSION,
    buildTwinRepairQuestion,
    countTwinRepairChecks,
    insertTwinRepairIntoQueue,
    isTwinRepairSchedulingAllowed,
    nextTwinRepairIdSeed,
    selectTwinRepairCandidate
} from './twinRepair';
import { STORY_CHAPTERS, deriveStoryChapterProgress, getStoryChapterForPack } from './storyChapter';
import { STORY_READ_SPEEDS, buildHighlightPattern, splitStorySentences } from './storyReadAlong';
import { getActiveUnitPack } from './learningRunAdapter';
import { buildDueRetentionProbes, type DueRetentionProbe } from './retentionProbes';
import {
    MEASUREMENT_SLOTS,
    buildMemoryEchoLaunch,
    measurementSlotForItem,
    resolveRetentionProbeItem,
    summarizeOfflineMeasurementCoverage
} from './retentionProbeResolver';
import { MEASUREMENT_SLOT_TOTAL, countFilledSlots } from './studioCoverage';
import {
    DAILY_WARMUP_MAX_PROBES,
    DAILY_WARMUP_QUESTION_COUNT,
    buildDailyWarmupAnswerEvent,
    buildDailyWarmupMasteryUpdate,
    buildDailyWarmupQueue,
    dailyWarmupDateKey,
    summarizeDailyWarmupAnswers,
    type DailyWarmupAnswerParams
} from './dailyWarmup';
import { GREMLINS } from './gremlins';
import { GREMLIN_PRACTICE_ITEM_LIMIT } from './gremlinPractice';
import { buildGremlinCounterAttackLaunch, buildSafeReviewMonsterFromMistake, findReviewedStarterItems, isPlaceholderOption } from './gremlinCasebook';
import { buildPrintableWorksheet, type PrintableStudentItem } from './printableWorksheet';
import {
    buildClassroomReceipt,
    parseClassroomReceiptJson,
    serializeClassroomReceipt,
    validateClassroomReceipt
} from './classroomReceipt';
import { STRATEGY_PRIVACY_FLOOR, deriveStrategyIndependence } from './strategyAnalytics';
import { LEARNING_OBJECTIVES, type LearningObjectiveId } from './learningObjectives';

/**
 * Pedagogy & Safety Constitution · Pedagogy V2 / P17.
 *
 * One exhaustive, cross-pack matrix over everything Wave 1–3, V3, and V4 / R05 built: the six starter
 * curriculum packs (124 items: four Foundations chapters plus the two Bridge chapters), the thirty illustrated story pages,
 * all four linguistic strategy tools, the twin-repair scheduler, Silver seal fairness, the printable worksheet,
 * and the classroom receipt. Every block below is a constitution clause from
 * `docs/PEDAGOGY_JOY_V2/BLUEPRINT.md`, checked against every item rather than a sample:
 *
 *   A. Curriculum & Anti-Leakage      — validator round trip, global ids, leak-free stems,
 *                                       hints, coaching keys, trap tiles, English audio, and the
 *                                       validator's own guards (leaky stem, bogus coaching, broken
 *                                       key, colliding trap) exercised on every item.
 *   B. M2 Linguistic Strategy         — 124 items × 4 strategies × 2 languages (992 cells):
 *                                       hint-honest, leak-free, never eliminates the answer.
 *   C. Evidence Honesty & Anti-Farming— a strategy always caps evidence at `supported`, on
 *                                       practice, probe, transfer, and twin items alike; seals
 *                                       cannot be farmed by repetition.
 *   D. Twin-Repair Sovereignty        — twins are practice-only, never measurement, never the
 *                                       repaired context, bounded to 2 per session and 12 items;
 *                                       poisoned pools and a 100-session stress loop per pack (600).
 *   E. Storybook & Worksheet Privacy  — chapters resolve and restore monotonically; student
 *                                       sheets never carry answer-key data.
 *   F. Receipt & Telemetry Sentinel   — sentinel strings, tool ids, and twin flags never reach
 *                                       a receipt; low-sample twin rates stay hidden.
 *
 * The V3 clauses (Pedagogy V3 / Q11) continue the same style over the surfaces Wave 1–3 added:
 *
 *   G. V3 Offline Gold-Seal Earnability— the 28 / 28 matrix (7 objectives × practice / 24-hour /
 *                                       7-day / transfer) is complete with no pack and no key;
 *                                       every practice item walks practice → echo → echo → Gold;
 *                                       mutated chapters never promote a practice or unreviewed item.
 *   H. V3 Daily Warm-Up Honesty        — 365 calendar days of calm six-item queues: reviewed,
 *                                       distinct, leak-free; evidence is role-derived, never
 *                                       inflated, and never fed by the clock.
 *   I. V3 Gremlin Casebook Integrity   — six zero-AI Counter-Attack sessions of reviewed practice
 *                                       items; corrupted records never surface a placeholder option.
 *   J. V3 Read-Along Integrity         — all 30 pages split word for word, every highlight intact.
 *   K. V3 Receipt Allowlist            — rich V3 events still yield exactly eight anonymous keys.
 *
 * Each block collects every violation before asserting, so one run shows the whole picture.
 *
 * Clean content alone cannot prove a guard exists: the real packs never trip most of them. So every
 * block also probes the *engine* behind the content with tampered packs, poisoned pools, and synthetic
 * questions that do trip the guard, and asserts the defect is refused.
 *
 * Everything here is synthetic, original, and public-safe.
 */

// --- Fixtures -------------------------------------------------------------------

const LANGUAGES: readonly StrategyLanguage[] = ['en', 'zh'];
const SENTINEL_CHILD_NAME = 'SENTINEL_CHILD_NAME';
const SENTINEL_API_KEY = 'SENTINEL_API_KEY';
/** The exact top-level key set of a receipt object; nothing else may ever appear. */
const RECEIPT_ALLOWLIST = ['causeTagCounts', 'dateBucket', 'format', 'hintUsedCount', 'objectives', 'packId', 'totalAttempts', 'version'] as const;
/** The only keys inside one objective's receipt counts. */
const RECEIPT_COUNT_KEYS = ['correct', 'delayed', 'independent', 'supported', 'total', 'transfer'] as const;
/** Cause tags the coaching contract recognises; anything else is free text and must not travel. */
const CANONICAL_CAUSE_TAGS: ReadonlySet<string> = new Set([
    'tense_confusion', 'vocab_meaning', 'distractor_trap', 'pronoun_reference', 'inference_gap',
    'spelling_or_form', 'collocation_mixup', 'preposition', 'preposition_place_time', 'reading_detail', 'detail'
]);

interface PackFixture {
    meta: StarterPackMeta;
    pack: ReviewedUnitPack;
    /** The JSON string the module exports for import / export. */
    json: string;
    monsters: UnitPackMonster[];
}

const FIXTURES: readonly PackFixture[] = [
    { meta: STARTER_UNIT_PACKS[0], pack: GOLDEN_UNIT_PACK, json: GOLDEN_UNIT_PACK_JSON, monsters: goldenUnitPackMonsters() },
    { meta: STARTER_UNIT_PACKS[1], pack: MOONLIT_OBSERVATORY_PACK, json: MOONLIT_OBSERVATORY_PACK_JSON, monsters: moonlitObservatoryMonsters() },
    { meta: STARTER_UNIT_PACKS[2], pack: WHISPERING_HARBOR_PACK, json: WHISPERING_HARBOR_PACK_JSON, monsters: whisperingHarborMonsters() },
    { meta: STARTER_UNIT_PACKS[3], pack: LANTERN_MARKET_PACK, json: LANTERN_MARKET_PACK_JSON, monsters: lanternMarketMonsters() },
    // Bridge Track (Classroom Ecosystem V4 / R05)
    { meta: STARTER_UNIT_PACKS[4], pack: CLOUDBRIDGE_WEATHER_PACK, json: CLOUDBRIDGE_WEATHER_PACK_JSON, monsters: cloudbridgeWeatherMonsters() },
    { meta: STARTER_UNIT_PACKS[5], pack: FORGOTTEN_LETTERS_PACK, json: FORGOTTEN_LETTERS_PACK_JSON, monsters: forgottenLettersMonsters() }
];
const PACKS: readonly ReviewedUnitPack[] = FIXTURES.map((fixture) => fixture.pack);
/** The Foundations Track (Chapters 1–4) on its own, which already completes the offline matrix. */
const FOUNDATIONS_PACKS: readonly ReviewedUnitPack[] = PACKS.filter((pack) => pack.gradeBand !== 'bridge');
/** The Bridge Track (Chapters 5–6), which deepens it. */
const BRIDGE_PACKS: readonly ReviewedUnitPack[] = PACKS.filter((pack) => pack.gradeBand === 'bridge');
/** All 124 items as battle-ready monsters, which every runtime API below takes. */
const ALL_MONSTERS: readonly UnitPackMonster[] = FIXTURES.flatMap((fixture) => fixture.monsters);
const PRACTICE_MONSTERS: readonly UnitPackMonster[] = ALL_MONSTERS.filter((monster) => monster.assessmentRole === 'practice');
const PROBE_MONSTERS: readonly UnitPackMonster[] = ALL_MONSTERS.filter((monster) => monster.assessmentRole === 'delayed-probe');
const TRANSFER_MONSTERS: readonly UnitPackMonster[] = ALL_MONSTERS.filter((monster) => monster.assessmentRole === 'transfer');
/** Every measurement item in the library: a twin may never be one of these, from any pack. */
const MEASUREMENT_ITEM_IDS: ReadonlySet<string> = new Set(
    ALL_MONSTERS.filter((monster) => monster.assessmentRole !== 'practice').map((monster) => monster.packItemId)
);

const normalizeOption = (option: string): string => option.trim().toLowerCase().replace(/\s+/g, ' ');
const leaksHint = (hint: string, answer: string): boolean =>
    answer.trim().length >= 4 && hint.toLowerCase().includes(answer.trim().toLowerCase());
const payloadOf = <T extends { kind: string }>(monster: Monster): T => monster.interactionPayload as T;
const monstersOf = (pack: ReviewedUnitPack): readonly UnitPackMonster[] =>
    FIXTURES.find((fixture) => fixture.pack === pack)?.monsters ?? [];
const practiceOf = (monsters: readonly Monster[]): Monster[] => monsters.filter((monster) => monster.assessmentRole === 'practice');

/** Reports every violation at once, so a red run shows the whole picture instead of the first line. */
function expectNoViolations(violations: readonly string[]): void {
    expect(violations).toEqual([]);
}

/** Applies a strategy, asserts that it ran, and narrows the union to that strategy's result type. */
function runStrategy<K extends LinguisticStrategyId>(id: K, question: Monster, language: StrategyLanguage): Extract<LinguisticStrategyResult, { strategyId: K }> {
    const result = applyLinguisticStrategy(id, question, language);
    if (!result || result.strategyId !== id) throw new Error(`Expected strategy ${id} to run`);
    return result as Extract<LinguisticStrategyResult, { strategyId: K }>;
}

/** Same arithmetic as the learning-run engine's PRNG, so the stress loop is reproducible. */
function seededRandom(seed: number): () => number {
    let value = seed >>> 0;
    return () => {
        value += 0x6D2B79F5;
        let next = value;
        next = Math.imul(next ^ (next >>> 15), next | 1);
        next ^= next + Math.imul(next ^ (next >>> 7), next | 61);
        return ((next ^ (next >>> 14)) >>> 0) / 4294967296;
    };
}

function seededShuffle<T>(items: readonly T[], random: () => number): T[] {
    const shuffled = [...items];
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
        const target = Math.floor(random() * (index + 1));
        [shuffled[index], shuffled[target]] = [shuffled[target], shuffled[index]];
    }
    return shuffled;
}

// --- A. Curriculum & Anti-Leakage Constitution ----------------------------------

describe('Pedagogy & Safety Constitution · A. Curriculum & Anti-Leakage', () => {
    test('the library is exactly six reviewed chapters holding 124 synthetic items: four upper-primary Foundations chapters and two lower-secondary Bridge chapters', () => {
        expect(STARTER_UNIT_PACKS.map((meta) => meta.chapterNumber)).toEqual([1, 2, 3, 4, 5, 6]);
        expect(PACKS.map((pack) => pack.items.length)).toEqual([23, 18, 18, 25, 20, 20]);
        expect(STARTER_UNIT_PACK_ITEM_COUNT).toBe(124);
        expect(ALL_MONSTERS).toHaveLength(124);
        expect(FIXTURES.map((fixture) => fixture.pack.packId)).toEqual([
            ...FOUNDATIONS_PACKS.map((pack) => pack.packId),
            CLOUDBRIDGE_WEATHER_PACK_ID,
            FORGOTTEN_LETTERS_PACK.packId
        ]);
        // The V3 / Q02 pin still holds: Chapter 4 is the library's fourth chapter.
        expect(FIXTURES.map((fixture) => fixture.pack.packId)).toContain(LANTERN_MARKET_PACK_ID);
        expect(FOUNDATIONS_PACKS.map((pack) => pack.gradeBand)).toEqual(['upper-primary', 'upper-primary', 'upper-primary', 'upper-primary']);
        expect(BRIDGE_PACKS.map((pack) => pack.gradeBand)).toEqual(['bridge', 'bridge']);
        expect(STARTER_UNIT_PACKS.map((meta) => meta.track)).toEqual(['foundations', 'foundations', 'foundations', 'foundations', 'bridge', 'bridge']);
        PACKS.forEach((pack) => {
            expect(pack.reviewerStatus).toBe('system-reviewed');
            expect(pack.gradeBand).toBe(STARTER_UNIT_PACKS.find((meta) => meta.pack === pack)?.track === 'bridge' ? 'bridge' : 'upper-primary');
            expect(pack.format).toBe('word-quest-unit-pack');
            expect(pack.version).toBe(1);
        });
    });

    test('every pack round-trips through the validator with zero errors, zero warnings, and zero quarantines (catalog object and exported JSON)', () => {
        FIXTURES.forEach(({ pack, json }) => {
            expect(json.length).toBeGreaterThan(0);
            for (const source of [serializeUnitPack(pack), json]) {
                expect(parseUnitPackJson(source)).toEqual({ valid: true, errors: [], warnings: [], quarantined: [], pack });
            }
        });
    });

    test('no pack carries a forbidden key, a credential, or PII-shaped content anywhere in its JSON', () => {
        const forbidden = new Set(FORBIDDEN_PACK_KEYS.map((key) => key.toLowerCase().replace(/[^a-z0-9]/g, '')));
        // Same semantics as the validator: a forbidden *key* (normalised) anywhere in the tree ...
        const forbiddenKeys: string[] = [];
        const walk = (value: unknown, path = '$'): void => {
            if (!value || typeof value !== 'object') return;
            Object.entries(value as Record<string, unknown>).forEach(([key, nested]) => {
                if (forbidden.has(key.toLowerCase().replace(/[^a-z0-9]/g, ''))) forbiddenKeys.push(`${path}.${key}`);
                walk(nested, `${path}.${key}`);
            });
        };
        FIXTURES.forEach(({ pack, json }) => {
            for (const source of [serializeUnitPack(pack), json]) {
                walk(JSON.parse(source));
                // ... while string *values* must not look like a credential, an address, or a phone number.
                expect(source).not.toMatch(/SENTINEL|sk-[A-Za-z0-9]|@[A-Za-z0-9.-]+\.[a-z]{2,}|\b\d{9,}\b/);
            }
        });
        expectNoViolations(forbiddenKeys);
    });

    test('item ids and context ids are globally unique across all 124 items, and every monster remembers its pack', () => {
        expect(new Set(ALL_MONSTERS.map((monster) => monster.packItemId)).size).toBe(124);
        expect(new Set(ALL_MONSTERS.map((monster) => monster.contextId)).size).toBe(124);
        expect(new Set(PACKS.flatMap((pack) => pack.items.map((item) => item.id))).size).toBe(124);
        expect(new Set(PACKS.flatMap((pack) => pack.items.map((item) => item.contextId))).size).toBe(124);
        FIXTURES.forEach(({ pack, monsters }) => {
            expect(monsters.map((monster) => monster.packItemId)).toEqual(pack.items.map((item) => item.id));
            monsters.forEach((monster) => {
                expect(monster.contentPackId).toBe(pack.packId);
                expect(monster.options[monster.correct_index]).toBe(monster.correctAnswer);
            });
        });
    });

    test('every grammar-form stem withholds its answer', () => {
        const grammarForm = ALL_MONSTERS.filter((monster) => GRAMMAR_FORM_OBJECTIVE_IDS.includes(monster.learningObjectiveId));
        expect(grammarForm.length).toBeGreaterThan(0);
        // Sanity: the detector does fire for every one of these answers as soon as the stem prints it.
        grammarForm.forEach((monster) => {
            expect(questionStemLeaksAnswer(`Yesterday, Mia ${monster.correctAnswer} the clockwork library.`, monster.correctAnswer)).toBe(true);
        });
        expectNoViolations(
            grammarForm
                .filter((monster) => questionStemLeaksAnswer(monster.question, monster.correctAnswer))
                .map((monster) => `${monster.packItemId}: stem prints "${monster.correctAnswer}"`)
        );
    });

    test('every item has a hint, and no hint prints its answer (substring from 4 chars; whole word from 2 chars)', () => {
        expectNoViolations(ALL_MONSTERS.filter((monster) => !monster.hint?.trim()).map((monster) => `${monster.packItemId}: missing hint`));
        expectNoViolations(
            ALL_MONSTERS
                .filter((monster) => monster.hint && leaksHint(monster.hint, monster.correctAnswer))
                .map((monster) => `${monster.packItemId}: hint prints "${monster.correctAnswer}"`)
        );
        expectNoViolations(
            ALL_MONSTERS
                .filter((monster) => monster.hint && textLeaksAnswer(monster.hint, monster.correctAnswer))
                .map((monster) => `${monster.packItemId}: hint prints the word "${monster.correctAnswer}"`)
        );
    });

    test('every distractorFeedback key is a real wrong option with an English and a Chinese tip, never the answer', () => {
        const violations: string[] = [];
        let coachedItems = 0;
        let entries = 0;
        ALL_MONSTERS.forEach((monster) => {
            if (!monster.distractorFeedback) return;
            coachedItems += 1;
            const map = monster.distractorFeedback as DistractorFeedbackMap;
            Object.entries(map).forEach(([option, entry]: [string, DistractorFeedbackEntry]) => {
                entries += 1;
                if (!monster.options.includes(option)) violations.push(`${monster.packItemId}: key "${option}" is not an option`);
                if (normalizeOption(option) === normalizeOption(monster.correctAnswer)) violations.push(`${monster.packItemId}: key "${option}" is the correct answer`);
                if (!entry.tip?.trim()) violations.push(`${monster.packItemId}: "${option}" has no English tip`);
                if (!entry.tipZh?.trim() || !/[\u3400-\u9FFF]/.test(entry.tipZh)) violations.push(`${monster.packItemId}: "${option}" has no Chinese tip`);
                if (!entry.causeTag || !CANONICAL_CAUSE_TAGS.has(entry.causeTag)) violations.push(`${monster.packItemId}: "${option}" has a non-canonical cause tag`);
                if (lookupDistractorFeedback(map, option, 'en')?.tip !== entry.tip) violations.push(`${monster.packItemId}: "${option}" English tip does not resolve`);
                if (lookupDistractorFeedback(map, option, 'zh')?.tip !== entry.tipZh) violations.push(`${monster.packItemId}: "${option}" Chinese tip does not resolve`);
            });
            if (lookupDistractorFeedback(map, monster.correctAnswer, 'en') !== null) violations.push(`${monster.packItemId}: coaching resolves for the correct answer`);
            if (lookupDistractorFeedback(map, monster.correctAnswer, 'zh') !== null) violations.push(`${monster.packItemId}: Chinese coaching resolves for the correct answer`);
        });
        expect(coachedItems).toBeGreaterThan(0);
        expect(entries).toBeGreaterThan(0);
        expectNoViolations(violations);
    });

    test('every Sentence Builder is an exact permutation of its target, and its 1–2 trap tiles never collide with the words the sentence needs', () => {
        const violations: string[] = [];
        const builders = ALL_MONSTERS.filter((monster) => monster.interactionPayload?.kind === 'sentence-build');
        let withTraps = 0;
        builders.forEach((monster) => {
            const payload = payloadOf<SentenceBuildPayload>(monster);
            if ([...payload.tiles].sort().join('|') !== [...payload.correctOrder].sort().join('|')) {
                violations.push(`${monster.packItemId}: tiles are not a permutation of correctOrder`);
            }
            if (payload.distractorTiles === undefined) return;
            withTraps += 1;
            const traps = payload.distractorTiles;
            if (traps.length < DISTRACTOR_TILE_MIN || traps.length > DISTRACTOR_TILE_MAX) violations.push(`${monster.packItemId}: ${traps.length} trap tiles`);
            const needed = new Set(payload.correctOrder.map((word) => normalizeForTileMatch(word)));
            const seen = new Set<string>();
            traps.forEach((trap) => {
                const key = normalizeForTileMatch(trap);
                if (needed.has(key)) violations.push(`${monster.packItemId}: trap "${trap}" is a word the sentence needs`);
                if (seen.has(key)) violations.push(`${monster.packItemId}: trap "${trap}" is duplicated`);
                seen.add(key);
            });
        });
        expect(builders.length).toBe(17);
        expect(withTraps).toBe(16);
        expectNoViolations(violations);
    });

    test('the validator quarantines a leaky grammar stem on every grammar-form item and rejects an unreviewed measurement item on every probe and transfer item', () => {
        let stems = 0;
        let measurement = 0;
        PACKS.forEach((pack) => pack.items.forEach((item, index) => {
            const raw = JSON.parse(serializeUnitPack(pack)) as { items: Array<Record<string, unknown>> };
            if (GRAMMAR_FORM_OBJECTIVE_IDS.includes(item.learningObjectiveId)) {
                stems += 1;
                raw.items[index].question = `Complete the sentence with the word: ${item.correctAnswer}`;
                const parsed = parseUnitPackJson(JSON.stringify(raw));
                expect(parsed.valid).toBe(true);
                expect(parsed.quarantined).toEqual([{ index, itemId: item.id, reason: 'answer-leaking-stem' }]);
            }
            if (item.assessmentRole !== 'practice') {
                measurement += 1;
                raw.items[index].reviewerStatus = 'unreviewed';
                const parsed = parseUnitPackJson(JSON.stringify(raw));
                expect(parsed.valid).toBe(false);
                expect(parsed.errors).toEqual([`unreviewed-measurement-item:${index}:${item.id}`]);
            }
        }));
        expect(stems).toBe(76);
        expect(measurement).toBe(39);
    });

    test('the validator drops coaching aimed at the correct answer or at a non-option on every coached item, and says so', () => {
        const violations: string[] = [];
        let tampered = 0;
        PACKS.forEach((pack) => pack.items.forEach((item, index) => {
            if (!item.distractorFeedback) return;
            tampered += 1;
            const raw = JSON.parse(serializeUnitPack(pack)) as { items: Array<Record<string, unknown>> };
            raw.items[index].distractorFeedback = {
                ...item.distractorFeedback,
                [item.correctAnswer]: { tip: 'This is the right answer.', tipZh: '这是正确答案。' },
                'Not an option at all': { tip: 'Coaching for an option nobody can pick.', tipZh: '没有人能选到的选项的辅导。' }
            };
            const parsed = parseUnitPackJson(JSON.stringify(raw));
            if (!parsed.valid || parsed.quarantined.length > 0) { violations.push(`${item.id}: a coaching slip invalidated the pack`); return; }
            const repaired = parsed.pack?.items.find((entry) => entry.id === item.id)?.distractorFeedback;
            if (!repaired || Object.keys(repaired).length !== Object.keys(item.distractorFeedback).length) violations.push(`${item.id}: the two bogus entries were not both dropped`);
            if (repaired && lookupDistractorFeedback(repaired, item.correctAnswer, 'en') !== null) violations.push(`${item.id}: coaching keyed by the answer survived`);
            if (!parsed.warnings.some((warning) => warning.includes(item.id))) violations.push(`${item.id}: the drop was not reported as a warning`);
        }));
        expect(tampered).toBe(124);
        expectNoViolations(violations);
    });

    test('a broken answer key is quarantined on every item, a disagreeing correctIndex just as strictly, and a colliding trap tile drops only the mechanic payload', () => {
        const violations: string[] = [];
        let broken = 0;
        let shifted = 0;
        let collided = 0;
        PACKS.forEach((pack) => pack.items.forEach((item, index) => {
            const rawPack = () => JSON.parse(serializeUnitPack(pack)) as { items: Array<Record<string, unknown>> };

            // An answer that is not one of the options can never reach a learner.
            broken += 1;
            const brokenKey = rawPack();
            brokenKey.items[index].correctAnswer = 'definitely-not-an-option';
            const brokenParsed = parseUnitPackJson(JSON.stringify(brokenKey));
            expect(brokenParsed.quarantined).toEqual([{ index, itemId: item.id, reason: 'answer-key-mismatch' }]);
            if (brokenParsed.pack?.items.some((entry) => entry.id === item.id)) violations.push(`${item.id}: a broken answer key was served`);

            // A hand-edited index that disagrees with the answer text is rejected as strictly as a wrong answer ...
            shifted += 1;
            const shiftedIndex = rawPack();
            shiftedIndex.items[index].correctIndex = (item.correctIndex + 1) % item.options.length;
            expect(parseUnitPackJson(JSON.stringify(shiftedIndex)).quarantined).toEqual([{ index, itemId: item.id, reason: 'answer-key-mismatch' }]);

            // ... while a missing or malformed index is derived from the answer text, so the key still lands on the answer.
            const malformedIndex = rawPack();
            malformedIndex.items[index].correctIndex = 'B';
            const derived = parseUnitPackJson(JSON.stringify(malformedIndex));
            expect(derived.quarantined).toEqual([]);
            const repaired = derived.pack?.items.find((entry) => entry.id === item.id);
            if (repaired?.correctIndex !== item.correctIndex || repaired.correctAnswer !== item.correctAnswer) violations.push(`${item.id}: a malformed correctIndex was not derived from the answer`);

            // A trap tile that is a word the sentence needs is a mechanic defect, not a pack defect:
            // the payload is dropped with a warning and the item stays as a standard question.
            const payload = item.interactionPayload;
            if (payload?.kind !== 'sentence-build' || !payload.distractorTiles) return;
            collided += 1;
            const colliding = rawPack();
            colliding.items[index].interactionPayload.distractorTiles = [payload.correctOrder[0].toLowerCase()];
            const collidingParsed = parseUnitPackJson(JSON.stringify(colliding));
            const degraded = collidingParsed.pack?.items.find((entry) => entry.id === item.id);
            if (collidingParsed.quarantined.length > 0) violations.push(`${item.id}: a colliding trap quarantined the item instead of degrading it`);
            if (!degraded || degraded.interactionPayload !== undefined) violations.push(`${item.id}: a colliding trap tile survived validation`);
            if (!collidingParsed.warnings.some((warning) => warning.includes(item.id) && warning.includes('interactionPayload'))) violations.push(`${item.id}: the dropped payload was not reported`);
        }));
        expect(broken).toBe(124);
        expect(shifted).toBe(124);
        expect(collided).toBe(16);
        expectNoViolations(violations);
    });

    test('every Listen-First target and transcript is English text, so it resolves to the en-US voice', () => {
        const listeners = ALL_MONSTERS.filter((monster) => monster.interactionPayload?.kind === 'listen-first');
        expect(listeners.length).toBe(18);
        const violations: string[] = [];
        listeners.forEach((monster) => {
            const payload = payloadOf<ListenFirstPayload>(monster);
            if (detectSpeechLocale(payload.spokenText, 'zh-CN') !== 'en-US') violations.push(`${monster.packItemId}: spokenText is not English`);
            if (detectSpeechLocale(payload.transcriptHint, 'zh-CN') !== 'en-US') violations.push(`${monster.packItemId}: transcriptHint is not English`);
            if (/[\u3400-\u9FFF]/.test(payload.spokenText)) violations.push(`${monster.packItemId}: spokenText contains Chinese`);
        });
        expectNoViolations(violations);
    });
});

// --- B. M2 Linguistic Strategy Constitution -------------------------------------

describe('Pedagogy & Safety Constitution · B. M2 linguistic strategy tools (124 items × 4 strategies × 2 languages)', () => {
    const PRIORITY_ORDER: readonly LinguisticStrategyId[] = ['time-lens', 'subject-link', 'eliminate-trap', 'echo-read'];

    /** True when `b` is `a`'s sentence with `b`'s option in the very slot `a`'s option occupies. */
    const sameSlot = (a: EchoReadCandidate, b: EchoReadCandidate): boolean => {
        let from = 0;
        for (let at = a.spokenSentence.indexOf(a.option, from); at >= 0; at = a.spokenSentence.indexOf(a.option, from)) {
            const template = `${a.spokenSentence.slice(0, at)}\u25AF${a.spokenSentence.slice(at + a.option.length)}`;
            if (template.replace('\u25AF', b.option) === b.spokenSentence) return true;
            from = at + 1;
        }
        return false;
    };

    /**
     * Item-derived text of one result. It must never print the answer as a whole word, from two
     * characters up (`in`, `on`, `at` are real answers in these packs). Echo-read is the one
     * deliberate exception: it reads every option, the right one included, with no flag at all.
     */
    const itemDerivedFields = (result: LinguisticStrategyResult): Array<[string, string]> => {
        switch (result.strategyId) {
            case 'time-lens':
            case 'subject-link':
                return [...result.clues.map((clue): [string, string] => ['clue', clue]), ['message', result.message]];
            case 'eliminate-trap':
                return [['eliminatedOption', result.eliminatedOption], ['reason', result.reason]];
            default:
                return [];
        }
    };

    /**
     * Static registry copy, identical for every item: ordinary two-letter words in it ("On a paper
     * test", "read them in your head") cannot be forbidden, but from three characters it must still
     * never print the answer (the rule the registry test pins).
     */
    const staticCopy = (result: LinguisticStrategyResult): string[] => {
        switch (result.strategyId) {
            case 'time-lens':
            case 'subject-link':
            case 'eliminate-trap':
                return [result.habit];
            case 'echo-read':
                return [result.habit, result.message];
            default:
                return [];
        }
    };

    test('no item is ever offered more than MAX_STRATEGIES_PER_QUESTION tools, always in priority order, deterministically', () => {
        const violations: string[] = [];
        ALL_MONSTERS.forEach((monster) => {
            const ids = availableStrategiesForQuestion(monster).map((definition) => definition.id);
            if (ids.length > MAX_STRATEGIES_PER_QUESTION) violations.push(`${monster.packItemId}: ${ids.length} strategies offered`);
            if (new Set(ids).size !== ids.length) violations.push(`${monster.packItemId}: duplicate strategy`);
            if (ids.join(',') !== PRIORITY_ORDER.filter((id) => ids.includes(id)).join(',')) violations.push(`${monster.packItemId}: not in priority order`);
            if (ids.join(',') !== availableStrategiesForQuestion(monster).map((definition) => definition.id).join(',')) violations.push(`${monster.packItemId}: not deterministic`);
        });
        expectNoViolations(violations);
    });

    test('every strategy definition is evidence-honest: a hint, capped at supported, with no damage or XP boost', () => {
        expect(LINGUISTIC_STRATEGIES.map((definition) => definition.id)).toEqual([...LINGUISTIC_STRATEGY_IDS]);
        LINGUISTIC_STRATEGIES.forEach((definition) => {
            expect(definition).toEqual(expect.objectContaining({
                countsAsHint: true,
                maxEvidenceStrength: 'supported',
                damageMultiplier: 1,
                xpMultiplier: 1
            }));
        });
    });

    test('all 992 cells (124 items × 4 strategies × 2 languages): an offered tool always runs, and every result is a leak-free hint', () => {
        const violations: string[] = [];
        let cells = 0;
        let executed = 0;
        const coverage: Record<string, number> = {};
        ALL_MONSTERS.forEach((monster) => {
            const offered = availableStrategiesForQuestion(monster);
            const offeredIds = offered.map((definition) => definition.id);
            for (const language of LANGUAGES) {
                for (const definition of LINGUISTIC_STRATEGIES) {
                    const id = definition.id;
                    cells += 1;
                    const result = applyLinguisticStrategy(id, monster, language);
                    if (offeredIds.includes(id) && !result) violations.push(`${monster.packItemId}:${id}:${language}: offered but did not run`);
                    if (!result) continue;
                    executed += 1;
                    if (offeredIds.includes(id)) coverage[`${monster.contentPackId}:${id}:${language}`] = (coverage[`${monster.contentPackId}:${id}:${language}`] ?? 0) + 1;
                    if (result.strategyId !== id) violations.push(`${monster.packItemId}:${id}:${language}: wrong result type`);
                    if (result.countsAsHint !== true) violations.push(`${monster.packItemId}:${id}:${language}: does not count as a hint`);
                    expect(result.habit).toBe(strategyHabit(definition, language));
                    itemDerivedFields(result).forEach(([field, text]) => {
                        if (!text.trim()) violations.push(`${monster.packItemId}:${id}:${language}: empty ${field}`);
                        if (textLeaksAnswer(text, monster.correctAnswer)) violations.push(`${monster.packItemId}:${id}:${language}: ${field} prints "${monster.correctAnswer}"`);
                    });
                    staticCopy(result).forEach((text) => {
                        if (monster.correctAnswer.trim().length >= 3 && textLeaksAnswer(text, monster.correctAnswer)) {
                            violations.push(`${monster.packItemId}:${id}:${language}: static copy prints "${monster.correctAnswer}"`);
                        }
                    });
                    const serialized = JSON.stringify(result);
                    if (/correctAnswer|correct_index|correctFix|correctOrder|evidenceIndices|spokenText|transcriptHint|explanation|distractorFeedback/.test(serialized)) {
                        violations.push(`${monster.packItemId}:${id}:${language}: result carries answer-key data`);
                    }
                }
            }
        });
        expect(cells).toBe(124 * 4 * 2);
        expect(executed).toBeGreaterThan(0);
        // Every tool ran on every pack, in both languages, so the matrix is not vacuous.
        FIXTURES.forEach(({ pack }) => LINGUISTIC_STRATEGY_IDS.forEach((id) => LANGUAGES.forEach((language) => {
            expect(coverage[`${pack.packId}:${id}:${language}`] ?? 0).toBeGreaterThan(0);
        })));
        expectNoViolations(violations);
    });

    test('time-lens and subject-link return at least one clue and a bilingual message, and never name the answer', () => {
        const violations: string[] = [];
        const runs: Record<string, number> = { 'time-lens': 0, 'subject-link': 0 };
        ALL_MONSTERS.forEach((monster) => {
            for (const language of LANGUAGES) {
                for (const id of ['time-lens', 'subject-link'] as const) {
                    const result = applyLinguisticStrategy(id, monster, language);
                    if (!result || result.strategyId === 'eliminate-trap' || result.strategyId === 'echo-read') continue;
                    runs[id] += 1;
                    if (result.clues.length === 0) violations.push(`${monster.packItemId}:${id}:${language}: no clues`);
                    if (language === 'zh' && !/[\u3400-\u9FFF]/.test(result.message)) violations.push(`${monster.packItemId}:${id}:zh: message is not Chinese`);
                    if (language === 'en' && /[\u3400-\u9FFF]/.test(result.message)) violations.push(`${monster.packItemId}:${id}:en: message is not English`);
                    if (!result.clues.every((clue) => result.message.includes(clue))) violations.push(`${monster.packItemId}:${id}:${language}: message does not name its clues`);
                }
            }
        });
        expect(runs['time-lens']).toBeGreaterThan(0);
        expect(runs['subject-link']).toBeGreaterThan(0);
        expectNoViolations(violations);
    });

    test('eliminate-trap never eliminates the answer, never leaves fewer than two options, and its reason never leaks the answer', () => {
        const violations: string[] = [];
        let runs = 0;
        ALL_MONSTERS.forEach((monster) => {
            const pool = strategyOptionPool(monster);
            for (const language of LANGUAGES) {
                const result = applyLinguisticStrategy('eliminate-trap', monster, language);
                if (!result || result.strategyId !== 'eliminate-trap') continue;
                runs += 1;
                if (!pool) { violations.push(`${monster.packItemId}:${language}: ran without an option pool`); continue; }
                if (normalizeOption(result.eliminatedOption) === normalizeOption(monster.correctAnswer)) violations.push(`${monster.packItemId}:${language}: eliminated the answer`);
                if (pool.options[result.eliminatedIndex] !== result.eliminatedOption) violations.push(`${monster.packItemId}:${language}: index does not point at the option`);
                if (pool.source === 'fixOptions') {
                    if (normalizeOption(result.eliminatedOption) === normalizeOption(payloadOf<SpotFixPayload>(monster).correctFix)) violations.push(`${monster.packItemId}:${language}: eliminated the fix`);
                } else if (result.eliminatedIndex === monster.correct_index) {
                    violations.push(`${monster.packItemId}:${language}: eliminated by index`);
                }
                const remaining = pool.options.filter((option) => normalizeOption(option) !== normalizeOption(result.eliminatedOption));
                if (remaining.length < 2) violations.push(`${monster.packItemId}:${language}: left ${remaining.length} options`);
                if (!remaining.some((option) => normalizeOption(option) === normalizeOption(monster.correctAnswer))) violations.push(`${monster.packItemId}:${language}: answer no longer among the remaining options`);
                if (textLeaksAnswer(result.reason, monster.correctAnswer)) violations.push(`${monster.packItemId}:${language}: reason prints "${monster.correctAnswer}"`);
                if (result.reason.trim().length < 10) violations.push(`${monster.packItemId}:${language}: reason is too short to explain anything`);
            }
        });
        expect(runs).toBeGreaterThan(0);
        expectNoViolations(violations);
    });

    test('eliminate-trap keeps crossing out wrong options until two remain, then stops, in both languages', () => {
        const violations: string[] = [];
        ALL_MONSTERS.forEach((monster) => {
            const pool = strategyOptionPool(monster);
            if (!pool) return;
            for (const language of LANGUAGES) {
                const crossed: string[] = [];
                for (let pass = 0; pass < pool.options.length; pass += 1) {
                    const result = applyLinguisticStrategy('eliminate-trap', monster, language, { alreadyEliminated: crossed });
                    if (!result || result.strategyId !== 'eliminate-trap') break;
                    if (normalizeOption(result.eliminatedOption) === normalizeOption(monster.correctAnswer)) violations.push(`${monster.packItemId}:${language}: pass ${pass} eliminated the answer`);
                    if (crossed.map(normalizeOption).includes(normalizeOption(result.eliminatedOption))) violations.push(`${monster.packItemId}:${language}: pass ${pass} repeated an elimination`);
                    crossed.push(result.eliminatedOption);
                    const remaining = pool.options.filter((option) => !crossed.map(normalizeOption).includes(normalizeOption(option)));
                    if (remaining.length < 2) violations.push(`${monster.packItemId}:${language}: pass ${pass} left ${remaining.length} options`);
                    if (!remaining.some((option) => normalizeOption(option) === normalizeOption(monster.correctAnswer))) violations.push(`${monster.packItemId}:${language}: pass ${pass} removed the answer`);
                }
                if (crossed.length !== pool.options.length - 2) violations.push(`${monster.packItemId}:${language}: crossed out ${crossed.length}, expected ${pool.options.length - 2}`);
            }
        });
        expectNoViolations(violations);
    });

    test('echo-read reads every option neutrally in display order: one template, no flag, no leftover blank or (base) cue', () => {
        const violations: string[] = [];
        let runs = 0;
        ALL_MONSTERS.forEach((monster) => {
            for (const language of LANGUAGES) {
                const result = applyLinguisticStrategy('echo-read', monster, language);
                if (!result || result.strategyId !== 'echo-read') continue;
                runs += 1;
                const pool = strategyOptionPool(monster);
                if (!pool) { violations.push(`${monster.packItemId}:${language}: ran without an option pool`); continue; }
                if (result.candidates.length < MIN_ECHO_READ_CANDIDATES) violations.push(`${monster.packItemId}:${language}: fewer than two candidates`);
                if (result.candidates.length !== pool.options.length) violations.push(`${monster.packItemId}:${language}: not every option is read`);
                if (result.candidates.map((candidate) => candidate.option).join('\u0000') !== pool.options.join('\u0000')) violations.push(`${monster.packItemId}:${language}: not in display order`);
                result.candidates.forEach((candidate) => {
                    const sentence = candidate.spokenSentence;
                    if (Object.keys(candidate).sort().join(',') !== 'option,spokenSentence') violations.push(`${monster.packItemId}:${language}: candidate carries extra keys`);
                    if (!sentence.includes(candidate.option)) violations.push(`${monster.packItemId}:${language}: sentence does not contain its option`);
                    if (sentence.includes('___') || /\([^)]*\)/.test(sentence)) violations.push(`${monster.packItemId}:${language}: leftover blank or cue in "${sentence}"`);
                    if (/\s{2,}|\s+[.,;:!?]/.test(sentence)) violations.push(`${monster.packItemId}:${language}: stray spacing in "${sentence}"`);
                    // The answer is audible only inside the candidate for the answer itself, never in a distractor's sentence.
                    if (normalizeOption(candidate.option) !== normalizeOption(monster.correctAnswer) && textLeaksAnswer(sentence, monster.correctAnswer)) {
                        violations.push(`${monster.packItemId}:${language}: a distractor sentence prints "${monster.correctAnswer}"`);
                    }
                });
                // Neutrality: every candidate is the first candidate's sentence with its own option in the slot.
                // The slot is matched at every occurrence, so a short option that also occurs inside another
                // word (`in` inside "begins") is compared where it was slotted in, not where it first appears.
                const [first] = result.candidates;
                result.candidates.slice(1).forEach((candidate) => {
                    if (!sameSlot(first, candidate)) violations.push(`${monster.packItemId}:${language}: "${candidate.option}" is not read in the same sentence frame as "${first.option}"`);
                });
                if (/correct|right answer|正确/i.test(result.message)) violations.push(`${monster.packItemId}:${language}: message flags correctness`);
            }
        });
        expect(runs).toBeGreaterThan(0);
        expectNoViolations(violations);
    });

    test('the engine itself refuses to leak, even for content the packs never author: a clue, a subject, or a coaching tip that is the answer is dropped', () => {
        const synthetic = (overrides: Partial<Monster>): Monster => ({ ...PRACTICE_MONSTERS[0], interactionPayload: undefined, distractorFeedback: undefined, ...overrides });

        // time-lens: a time cue that is itself the answer is never offered. The stem must really contain the
        // answer, otherwise the guard is never engaged: other cues in the same stem are still offered.
        const timeCueIsAnswer = synthetic({ question: 'Yesterday I went ___.', options: ['Yesterday', 'Today', 'Tomorrow', 'Tonight'], correctAnswer: 'Yesterday', correct_index: 0, learningObjectiveId: 'past_tense_basic' });
        expect(applyLinguisticStrategy('time-lens', timeCueIsAnswer, 'en')).toBeNull();
        expect(applyLinguisticStrategy('time-lens', timeCueIsAnswer, 'zh')).toBeNull();
        const mixedCues = synthetic({ ...timeCueIsAnswer, question: 'Yesterday I went ___ today.' });
        expect(runStrategy('time-lens', mixedCues, 'en').clues).toEqual(['today']);
        expect(JSON.stringify(runStrategy('time-lens', mixedCues, 'zh'))).not.toContain('Yesterday');

        // subject-link: a subject, or a pronoun to trace, that is the answer leaves nothing to offer, so the tool does not run.
        const subjectIsAnswer = synthetic({ question: 'She ___ (walk) to the library every Monday.', options: ['She', 'He', 'They', 'It'], correctAnswer: 'She', correct_index: 0, learningObjectiveId: 'present_simple' });
        expect(applyLinguisticStrategy('subject-link', subjectIsAnswer, 'en')).toBeNull();
        expect(applyLinguisticStrategy('subject-link', subjectIsAnswer, 'zh')).toBeNull();
        const pronounIsAnswer = synthetic({ question: 'Read: "Mia found a key. She polished it." Who does She refer to?', options: ['She', 'Mia', 'the key', 'the cloth'], correctAnswer: 'She', correct_index: 0, learningObjectiveId: 'pronoun_reference' });
        expect(applyLinguisticStrategy('subject-link', pronounIsAnswer, 'en')).toBeNull();

        // eliminate-trap: coaching whose every sentence names the answer is never reused verbatim.
        const allLeak = synthetic({
            question: 'The library opens ___ nine o’clock.',
            options: ['at', 'in', 'on', 'under'],
            correctAnswer: 'at',
            correct_index: 0,
            distractorFeedback: { in: { tip: 'Use at here. Clock times take at.', tipZh: '这里用 at。钟点用 at。' } }
        });
        for (const language of LANGUAGES) {
            const result = runStrategy('eliminate-trap', allLeak, language);
            expect(result.eliminatedOption).toBe('in');
            expect(textLeaksAnswer(result.reason, 'at')).toBe(false);
        }
    });

    test('sentence builders get no tool that could reveal tile order', () => {
        const builders = ALL_MONSTERS.filter((monster) => monster.interactionPayload?.kind === 'sentence-build');
        expect(builders).toHaveLength(17);
        builders.forEach((monster) => {
            expect(availableStrategiesForQuestion(monster)).toEqual([]);
            expect(applyLinguisticStrategy('eliminate-trap', monster, 'en')).toBeNull();
            expect(applyLinguisticStrategy('echo-read', monster, 'zh')).toBeNull();
            expect(strategyOptionPool(monster)).toBeUndefined();
        });
    });
});

// --- C. Evidence Honesty & Anti-Farming Constitution ----------------------------

describe('Pedagogy & Safety Constitution · C. Evidence honesty & anti-farming', () => {
    const STRATEGY_IDS: readonly LinguisticStrategyId[] = [...LINGUISTIC_STRATEGY_IDS];

    const evidenceFor = (question: Monster, overrides: Partial<Parameters<typeof buildAnswerLearningEvidence>[0]> = {}) => buildAnswerLearningEvidence({
        question,
        selectedOption: question.correctAnswer,
        result: 'correct',
        questionHash: `hash_${(question as UnitPackMonster).packItemId ?? question.id}`,
        responseLatencyMs: 1500,
        source: 'battle',
        isCritical: false,
        ...overrides
    });

    test('without a tool, each role earns exactly its own evidence (the baseline the tool must cap)', () => {
        const violations: string[] = [];
        ALL_MONSTERS.forEach((monster) => {
            const strength = evidenceFor(monster).learningEvent.evidenceStrength;
            const expected = monster.assessmentRole === 'delayed-probe' ? 'delayed-independent' : monster.assessmentRole === 'transfer' ? 'transfer-independent' : 'independent';
            if (strength !== expected) violations.push(`${monster.packItemId}: ${strength}, expected ${expected}`);
            if (monster.assessmentRole === 'delayed-probe' && monster.supportLevel !== 0) violations.push(`${monster.packItemId}: probe is not at zero support`);
            if (monster.assessmentRole === 'transfer' && (monster.supportLevel !== 0 || monster.transferDistance === 'same-context')) violations.push(`${monster.packItemId}: transfer item is not a fresh-context, zero-support item`);
        });
        expect(PRACTICE_MONSTERS).toHaveLength(85);
        expect(PROBE_MONSTERS).toHaveLength(24);
        expect(TRANSFER_MONSTERS).toHaveLength(15);
        expectNoViolations(violations);
    });

    test('on all 124 items, any strategy tool forces hintUsed and caps evidence at supported, on practice, delayed-probe, and transfer items alike', () => {
        const violations: string[] = [];
        let checks = 0;
        ALL_MONSTERS.forEach((monster) => {
            for (const strategyUsed of STRATEGY_IDS) {
                for (const result of ['correct', 'wrong'] as const) {
                    checks += 1;
                    const evidence = evidenceFor(monster, {
                        strategyUsed,
                        result,
                        selectedOption: result === 'correct' ? monster.correctAnswer : monster.options.find((option) => normalizeOption(option) !== normalizeOption(monster.correctAnswer))
                    });
                    const event = evidence.learningEvent;
                    const label = `${monster.packItemId}:${strategyUsed}:${result}`;
                    if (event.hintUsed !== true) violations.push(`${label}: hintUsed is not true`);
                    if (event.evidenceStrength !== 'supported') violations.push(`${label}: evidence is ${event.evidenceStrength}`);
                    if (event.strategyUsed !== strategyUsed) violations.push(`${label}: tool id missing from the event`);
                    if (evidence.objectiveMastery) {
                        if (evidence.objectiveMastery.hintUsed !== true) violations.push(`${label}: mastery update is not hinted`);
                        if (evidence.objectiveMastery.evidenceStrength !== 'supported') violations.push(`${label}: mastery evidence is ${evidence.objectiveMastery.evidenceStrength}`);
                    }
                    // The tool id is local-only telemetry: it never rides on the review card or the mistake record.
                    if ('strategyUsed' in evidence.review.questionData) violations.push(`${label}: tool id reached the review card`);
                    if (evidence.mistake && 'strategyUsed' in evidence.mistake) violations.push(`${label}: tool id reached the mistake record`);
                }
            }
        });
        expect(checks).toBe(124 * 4 * 2);
        expectNoViolations(violations);
    });

    test('a strategy-assisted answer never yields independent, delayed-independent, or transfer-independent evidence anywhere', () => {
        const strengths = new Set<string>();
        ALL_MONSTERS.forEach((monster) => {
            for (const strategyUsed of STRATEGY_IDS) {
                const evidence = evidenceFor(monster, { strategyUsed });
                strengths.add(evidence.learningEvent.evidenceStrength as string);
                if (evidence.objectiveMastery) strengths.add(evidence.objectiveMastery.evidenceStrength as string);
                strengths.add(evidence.review.questionData.evidenceStrength as string);
            }
        });
        expect([...strengths]).toEqual(['supported']);
    });

    test('a Twin Verification Check with a tool is supported too, and its twin flag lives only on the learning event', () => {
        const violations: string[] = [];
        ALL_MONSTERS.forEach((source) => {
            const twin: Monster = { ...source, isTwinRepairCheck: true, isImmediateRepair: false, assessmentRole: 'practice', attemptKind: 'practice', supportLevel: 1 };
            for (const strategyUsed of STRATEGY_IDS) {
                const evidence = evidenceFor(twin, { strategyUsed });
                if (evidence.learningEvent.hintUsed !== true || evidence.learningEvent.evidenceStrength !== 'supported') violations.push(`${source.packItemId}:${strategyUsed}: twin evidence is not supported`);
                if (evidence.learningEvent.isTwinRepairCheck !== true) violations.push(`${source.packItemId}:${strategyUsed}: twin flag missing from the event`);
                if ('isTwinRepairCheck' in evidence.review.questionData) violations.push(`${source.packItemId}:${strategyUsed}: twin flag reached the review card`);
                if (evidence.objectiveMastery && 'isTwinRepairCheck' in evidence.objectiveMastery) violations.push(`${source.packItemId}:${strategyUsed}: twin flag reached the mastery update`);
            }
            // Unassisted, the twin is an honest first-exposure practice retrieval: never more than independent.
            const unassisted = evidenceFor(twin).learningEvent.evidenceStrength;
            if (unassisted !== 'independent' && unassisted !== 'supported') violations.push(`${source.packItemId}: unassisted twin evidence is ${unassisted}`);
        });
        expectNoViolations(violations);
        STRATEGY_IDS.forEach((id) => expect(effectiveHintUsed(false, id)).toBe(true));
        expect(effectiveHintUsed(undefined, undefined)).toBe(false);
        expect(effectiveHintUsed(false, undefined)).toBe(false);
    });

    /** A correct, unassisted answer on a real pack item, carrying its real identity. */
    const solo = (monster: UnitPackMonster, overrides: Partial<LearningEvent> = {}): LearningEvent => ({
        eventType: 'answer',
        result: 'correct',
        evidenceStrength: 'independent',
        supportLevel: 1,
        source: 'battle',
        timestamp: 1_000,
        questionId: monster.id,
        questionHash: `hash_${monster.packItemId}`,
        learningObjectiveId: monster.learningObjectiveId,
        itemFamilyId: monster.itemFamilyId,
        contextId: monster.contextId,
        equivalenceGroup: monster.equivalenceGroup,
        assessmentRole: monster.assessmentRole,
        ...overrides
    } as LearningEvent);

    test('repeating any single one of the 124 items 50 times stays bronze', () => {
        const violations: string[] = [];
        ALL_MONSTERS.forEach((monster) => {
            const events = Array.from({ length: 50 }, (_, index) => solo(monster, { timestamp: 1_000 + index }));
            const tier = sealTierForObjective(monster.learningObjectiveId, events);
            if (tier !== 'bronze') violations.push(`${monster.packItemId}: 50 repeats reached ${tier}`);
            if (distinctIndependentItemCount(events) !== 1) violations.push(`${monster.packItemId}: repeats count as more than one item`);
        });
        expectNoViolations(violations);
    });

    test('50 strategy-assisted correct answers on any item never count towards a seal at all', () => {
        const violations: string[] = [];
        ALL_MONSTERS.forEach((monster) => {
            for (const strategyUsed of STRATEGY_IDS) {
                const events = Array.from({ length: 50 }, (_, index) => solo(monster, {
                    timestamp: 1_000 + index,
                    evidenceStrength: 'supported',
                    hintUsed: true,
                    strategyUsed
                }));
                if (distinctIndependentItemCount(events) !== 0) violations.push(`${monster.packItemId}:${strategyUsed}: tool-assisted repeats counted as independent`);
                if (sealTierForObjective(monster.learningObjectiveId, events) !== 'bronze') violations.push(`${monster.packItemId}:${strategyUsed}: tool-assisted repeats left bronze`);
            }
        });
        expectNoViolations(violations);
    });

    test('two variants of one family are still a single item: breadth needs two distinct itemFamilyId answers with zero mistakes', () => {
        const violations: string[] = [];
        let pairs = 0;
        FIXTURES.forEach(({ monsters }) => {
            const practice = practiceOf(monsters);
            practice.forEach((first) => {
                practice.forEach((second) => {
                    // Seals are per objective, so breadth is judged between two items of one objective.
                    if (first.learningObjectiveId !== second.learningObjectiveId) return;
                    if (first.itemFamilyId === second.itemFamilyId) {
                        // Same family, two real contexts (e.g. a Spot & Fix and its Listen First sibling).
                        if (sealTierForObjective(first.learningObjectiveId, [solo(first), solo(second, { timestamp: 2_000 })]) !== 'bronze') {
                            violations.push(`${first.packItemId} + ${second.packItemId}: one family reached silver`);
                        }
                        return;
                    }
                    pairs += 1;
                    if (sealTierForObjective(first.learningObjectiveId, [solo(first), solo(second, { timestamp: 2_000 })]) !== 'silver') {
                        violations.push(`${first.packItemId} + ${second.packItemId}: two distinct families did not reach silver`);
                    }
                });
            });
        });
        expect(pairs).toBeGreaterThan(0);
        expectNoViolations(violations);
    });

    test('gold strictly requires delayed-independent or transfer-independent evidence; breadth alone never reaches it', () => {
        const objective: LearningObjectiveId = 'past_tense_basic';
        const breadth = Array.from({ length: 50 }, (_, index) => ({
            eventType: 'answer', result: 'correct', evidenceStrength: 'independent', supportLevel: 1, source: 'battle', timestamp: 1_000 + index,
            learningObjectiveId: objective, itemFamilyId: `family_${index}`, questionHash: `hash_${index}`
        } as LearningEvent));
        expect(distinctIndependentItemCount(breadth)).toBe(50);
        expect(sealTierForObjective(objective, breadth)).toBe('silver');

        // Real Memory Echoes and transfer items are served at zero support, so these checks carry `supportLevel: 0` like the evidence builder records them.
        const delayed = { ...breadth[0], timestamp: 2_000, supportLevel: 0, evidenceStrength: 'delayed-independent', assessmentRole: 'delayed-probe' } as LearningEvent;
        const transfer = { ...breadth[1], timestamp: 3_000, supportLevel: 0, evidenceStrength: 'transfer-independent', assessmentRole: 'transfer', transferDistance: 'near' } as LearningEvent;
        expect(sealTierForObjective(objective, [...breadth, delayed])).toBe('gold');
        expect(sealTierForObjective(objective, [...breadth, transfer])).toBe('gold');

        // A probe role alone is not retention evidence: it must be correct, unassisted, and independently recalled.
        expect(sealTierForObjective(objective, [...breadth, { ...delayed, result: 'wrong' }])).toBe('silver');
        expect(sealTierForObjective(objective, [...breadth, { ...delayed, evidenceStrength: 'supported', hintUsed: true, strategyUsed: 'time-lens' }])).toBe('silver');
        expect(sealTierForObjective(objective, [...breadth, { ...delayed, evidenceStrength: 'independent' }])).toBe('silver');
        expect(sealTierForObjective(objective, [...breadth, { ...transfer, transferDistance: 'same-context', evidenceStrength: 'independent' }])).toBe('silver');
        // 50 strategy-assisted probe answers are still only bronze.
        const farmed = Array.from({ length: 50 }, (_, index) => ({ ...delayed, timestamp: 4_000 + index, itemFamilyId: `probe_${index}`, evidenceStrength: 'supported', hintUsed: true, strategyUsed: 'eliminate-trap' } as LearningEvent));
        expect(sealTierForObjective(objective, farmed)).toBe('bronze');
        // The mastery record can corroborate retention, but never on its own without any qualifying attempt.
        const mastery = { objectiveId: objective, delayedProbeCorrect: 1, transferCorrect: 0 } as ObjectiveMasteryRecord;
        expect(sealTierForObjective(objective, breadth, mastery)).toBe('gold');
        expect(sealTierForObjective(objective, [], mastery)).toBe('locked');
    });
});

// --- D. Twin-Repair Sovereignty & Zero-Contamination Constitution ----------------

describe('Pedagogy & Safety Constitution · D. Twin-repair sovereignty & zero contamination', () => {
    const repairedCopy = (monster: Monster): Monster => ({ ...monster, isImmediateRepair: true, isTwinRepairCheck: false });

    test('for every practice item in all six packs, the twin picker returns null or an unused practice sibling: never a probe, a transfer, a repair, or the repaired context', () => {
        const violations: string[] = [];
        let checks = 0;
        let withCandidate = 0;
        const candidatesPerPack: Record<string, number> = {};
        PRACTICE_MONSTERS.forEach((repaired) => {
            const pack = FIXTURES.find((fixture) => fixture.monsters.includes(repaired))!.pack;
            const scenarios = [
                ['own pack', monstersOf(pack), [repaired]],
                ['whole library', ALL_MONSTERS, [repaired]],
                // With nothing recorded in the session, the repaired instance itself must still be refused.
                ['own pack, empty session', monstersOf(pack), []]
            ] as const;
            for (const [poolLabel, pool, session] of scenarios) {
                checks += 1;
                const candidate = selectTwinRepairCandidate({ repairedQuestion: repairedCopy(repaired), sessionQuestions: [...session], candidatePool: [...pool] });
                if (!candidate) continue;
                if (poolLabel === 'own pack') {
                    withCandidate += 1;
                    candidatesPerPack[repaired.contentPackId] = (candidatesPerPack[repaired.contentPackId] ?? 0) + 1;
                }
                const label = `${repaired.packItemId} [${poolLabel}] → ${candidate.packItemId}`;
                if (MEASUREMENT_ITEM_IDS.has(candidate.packItemId)) violations.push(`${label}: measurement item`);
                if (candidate.assessmentRole !== 'practice' || candidate.attemptKind !== 'practice') violations.push(`${label}: role ${candidate.assessmentRole}/${candidate.attemptKind}`);
                if (candidate.isImmediateRepair || candidate.isTwinRepairCheck || candidate.isBoss) violations.push(`${label}: repair, twin, or boss`);
                if (candidate.probeStage !== undefined || candidate.transferDistance !== 'same-context') violations.push(`${label}: carries measurement metadata`);
                if (candidate.contextId === repaired.contextId || normalizeOption(candidate.question) === normalizeOption(repaired.question)) violations.push(`${label}: the repaired instance itself`);
                if (candidate.learningObjectiveId !== repaired.learningObjectiveId) violations.push(`${label}: another objective`);
            }
        });
        expect(PRACTICE_MONSTERS).toHaveLength(85);
        expect(checks).toBe(255);
        // The picker is not vacuous: every pack has real twins to give.
        PACKS.forEach((pack) => expect(candidatesPerPack[pack.packId] ?? 0).toBeGreaterThan(0));
        expect(withCandidate).toBeGreaterThan(0);
        expectNoViolations(violations);
    });

    test('the twin picker never hands back a page that is already in the session, even when it is the closest sibling of the repaired construct', () => {
        const violations: string[] = [];
        let pairs = 0;
        PRACTICE_MONSTERS.forEach((repaired) => {
            const pack = FIXTURES.find((fixture) => fixture.monsters.includes(repaired))!.pack;
            // The closest sibling (same equivalence group, another context) would win tier 1 outright if
            // the picker forgot to look at the session.
            const sibling = monstersOf(pack).find((monster) =>
                monster.assessmentRole === 'practice'
                && monster.packItemId !== repaired.packItemId
                && monster.equivalenceGroup === repaired.equivalenceGroup
            );
            if (!sibling) return;
            pairs += 1;
            const candidate = selectTwinRepairCandidate({
                repairedQuestion: repairedCopy(repaired),
                sessionQuestions: [repaired, sibling],
                candidatePool: [...monstersOf(pack)]
            });
            if (candidate && (
                candidate.packItemId === sibling.packItemId
                || candidate.contextId === sibling.contextId
                || normalizeOption(candidate.question) === normalizeOption(sibling.question)
            )) {
                violations.push(`${repaired.packItemId}: picked session member ${sibling.packItemId}`);
            }
        });
        expect(pairs).toBeGreaterThan(0);
        expectNoViolations(violations);
    });

    test('the twin builder re-asserts the practice contract even for a candidate mislabelled as measurement or repair', () => {
        const violations: string[] = [];
        PRACTICE_MONSTERS.forEach((candidate) => {
            const mislabelled: Monster = { ...candidate, assessmentRole: 'transfer', attemptKind: 'transfer', supportLevel: 0, isImmediateRepair: true };
            const twin = buildTwinRepairQuestion(mislabelled, repairedCopy(candidate), 1);
            if (twin.isTwinRepairCheck !== true || twin.isImmediateRepair !== false) violations.push(`${candidate.packItemId}: twin flags`);
            if (twin.assessmentRole !== 'practice' || twin.attemptKind !== 'practice' || twin.supportLevel !== 1) violations.push(`${candidate.packItemId}: twin kept a ${twin.assessmentRole}/${twin.attemptKind} label at support ${twin.supportLevel}`);
        });
        expectNoViolations(violations);
    });

    test('a poisoned pool cannot smuggle measurement, repair, twin, boss, or same-context items into a twin, even when they share the repaired construct', () => {
        const violations: string[] = [];
        let checks = 0;
        PRACTICE_MONSTERS.forEach((repaired) => {
            const pack = FIXTURES.find((fixture) => fixture.monsters.includes(repaired))!.pack;
            // Same equivalence group and family as the repaired item, brand-new context and stem, so it would
            // win tier 1 on construct proximity if the hygiene filters failed.
            const poison = (flags: Partial<Monster>) => ({
                ...repaired,
                id: repaired.id + 7_000_000,
                packItemId: `${repaired.packItemId}-poison`,
                contextId: `${repaired.contextId}_poison`,
                question: 'Poisoned sibling stem that is brand new.',
                ...flags
            });
            const candidatePool: Monster[] = [
                poison({ assessmentRole: 'delayed-probe', probeStage: 'day-1', supportLevel: 0 }),
                poison({ assessmentRole: 'delayed-probe', probeStage: 'day-7', supportLevel: 0 }),
                poison({ assessmentRole: 'transfer', attemptKind: 'transfer', transferDistance: 'near', supportLevel: 0 }),
                poison({ isImmediateRepair: true }),
                poison({ isTwinRepairCheck: true }),
                poison({ isBoss: true }),
                poison({ assessmentRole: 'practice', attemptKind: 'transfer' }),
                poison({ assessmentRole: 'practice', attemptKind: 'diagnostic' }),
                // The repaired context under a brand-new stem: still the page the learner just repaired.
                poison({ contextId: repaired.contextId }),
                // The repaired stem under a brand-new context: the same question in disguise.
                poison({ question: repaired.question }),
                ...monstersOf(pack)
            ];
            // With the repaired page recorded in the session, and again with nothing recorded at all.
            for (const sessionQuestions of [[repaired], []] as const) {
                checks += 1;
                const candidate = selectTwinRepairCandidate({ repairedQuestion: repairedCopy(repaired), sessionQuestions: [...sessionQuestions], candidatePool });
                if (candidate && candidate.packItemId.endsWith('-poison')) violations.push(`${repaired.packItemId}: picked the poisoned ${candidate.packItemId}`);
            }
        });
        expect(checks).toBe(170);
        expectNoViolations(violations);
    });

    test('a twin is a clean level-1 practice copy of its reviewed sibling, re-identified and anchored to the repaired context', () => {
        const violations: string[] = [];
        let twins = 0;
        PRACTICE_MONSTERS.forEach((repaired) => {
            const pool = monstersOf(FIXTURES.find((fixture) => fixture.monsters.includes(repaired))!.pack);
            const candidate = selectTwinRepairCandidate({ repairedQuestion: repairedCopy(repaired), sessionQuestions: [repaired], candidatePool: [...pool] });
            if (!candidate) return;
            twins += 1;
            const before = JSON.stringify(candidate);
            const twin = buildTwinRepairQuestion(candidate, repaired, nextTwinRepairIdSeed([repaired], candidate));
            const label = `${repaired.packItemId} → ${candidate.packItemId}`;
            if (twin.isTwinRepairCheck !== true || twin.isImmediateRepair !== false) violations.push(`${label}: twin flags`);
            if (twin.assessmentRole !== 'practice' || twin.attemptKind !== 'practice' || twin.supportLevel !== 1) violations.push(`${label}: twin is not a level-1 practice item`);
            if (twin.repairedFromContextId !== repaired.contextId) violations.push(`${label}: not anchored to the repaired context`);
            if (twin.id === candidate.id || twin.id < 2_000_000) violations.push(`${label}: twin kept the candidate id`);
            if (twin.question !== candidate.question || twin.options.join('|') !== candidate.options.join('|') || twin.correctAnswer !== candidate.correctAnswer) violations.push(`${label}: content drifted`);
            if (JSON.stringify(twin.interactionPayload) !== JSON.stringify(candidate.interactionPayload)) violations.push(`${label}: mechanic payload drifted`);
            if (JSON.stringify(twin.distractorFeedback) !== JSON.stringify(candidate.distractorFeedback)) violations.push(`${label}: coaching drifted`);
            if (twin.contextId !== candidate.contextId || twin.itemFamilyId !== candidate.itemFamilyId) violations.push(`${label}: construct identity drifted`);
            if (twin.learningTask?.encounterRole !== 'skirmish') violations.push(`${label}: encounter role is not skirmish`);
            if (JSON.stringify(candidate) !== before || candidate.isTwinRepairCheck !== undefined) violations.push(`${label}: candidate was mutated`);
        });
        expect(twins).toBeGreaterThan(0);
        expectNoViolations(violations);
    });

    interface SessionStats {
        sessions: number;
        twinsScheduled: number;
        twinTurns: number;
        maxTwins: number;
        maxLengthAfterTwin: number;
        capRefusals: number;
        lengthRefusals: number;
        noCandidate: number;
    }

    const emptyStats = (): SessionStats => ({ sessions: 0, twinsScheduled: 0, twinTurns: 0, maxTwins: 0, maxLengthAfterTwin: 0, capRefusals: 0, lengthRefusals: 0, noCandidate: 0 });

    /**
     * One free-play pack session: random misses queue an immediate repair right after the missed page
     * (the store's zero-penalty behaviour), most repairs succeed, and every success asks the scheduler
     * for a twin. Every step re-checks the bounds and the twin contract.
     */
    function simulateSession(pool: readonly Monster[], seed: number, stats: SessionStats, violations: string[]): void {
        const random = seededRandom(seed);
        const shuffled = seededShuffle(practiceOf(pool), random);
        const sessionLength = 4 + Math.floor(random() * 5);
        let questions: Monster[] = shuffled.slice(0, sessionLength).map((monster) => ({ ...monster }));
        let index = 0;
        stats.sessions += 1;

        const auditQueue = (moment: string) => {
            const twins = countTwinRepairChecks(questions);
            if (twins > MAX_TWIN_REPAIRS_PER_SESSION) violations.push(`seed ${seed}: ${moment}: ${twins} twins in one session`);
            stats.maxTwins = Math.max(stats.maxTwins, twins);
            questions.filter((question) => question.isTwinRepairCheck).forEach((twin) => {
                if (MEASUREMENT_ITEM_IDS.has((twin as UnitPackMonster).packItemId ?? '')) violations.push(`seed ${seed}: ${moment}: a measurement item is in the twin slot`);
                if (twin.assessmentRole !== 'practice' || twin.attemptKind !== 'practice' || twin.supportLevel !== 1) violations.push(`seed ${seed}: ${moment}: twin left the level-1 practice contract`);
                if (twin.isImmediateRepair) violations.push(`seed ${seed}: ${moment}: twin is also a repair`);
                // A twin is a strictly new page: no other question of the session (repairs aside) shares its page.
                const pages = questions.filter((question) => !question.isImmediateRepair && question !== twin);
                if (pages.some((question) => normalizeOption(question.contextId ?? '') === normalizeOption(twin.contextId ?? ''))) violations.push(`seed ${seed}: ${moment}: a twin repeats a page already in the session`);
            });
        };

        for (let step = 0; index < questions.length && step < 64; step += 1) {
            const current = questions[index];
            if (!current.isImmediateRepair && random() < 0.55) {
                const wrong = current.options.find((option) => normalizeOption(option) !== normalizeOption(current.correctAnswer)) ?? 'a wrong answer';
                questions = [...questions.slice(0, index + 1), buildImmediateRepairQuestion(current, wrong, index), ...questions.slice(index + 1)];
                index += 1;
                auditQueue('after a repair was queued');
                continue;
            }
            if (current.isTwinRepairCheck) {
                // A twin is an ordinary retrieval: answering it never schedules another twin, whatever flags are added.
                stats.twinTurns += 1;
                if (isTwinRepairSchedulingAllowed({ currentQuestion: current, questions, hasActiveLearningRun: false })) violations.push(`seed ${seed}: scheduling allowed from a twin`);
                if (isTwinRepairSchedulingAllowed({ currentQuestion: { ...current, isImmediateRepair: true }, questions, hasActiveLearningRun: false })) violations.push(`seed ${seed}: scheduling allowed from a twin flagged as a repair`);
            } else if (current.isImmediateRepair && random() < 0.8) {
                if (!isTwinRepairSchedulingAllowed({ currentQuestion: current, questions, hasActiveLearningRun: false })) {
                    if (countTwinRepairChecks(questions) >= MAX_TWIN_REPAIRS_PER_SESSION) stats.capRefusals += 1;
                    else if (questions.length >= MAX_SESSION_LENGTH_FOR_TWIN) stats.lengthRefusals += 1;
                    else violations.push(`seed ${seed}: scheduling refused for an unknown reason`);
                } else {
                    const candidate = selectTwinRepairCandidate({ repairedQuestion: current, sessionQuestions: questions, candidatePool: pool });
                    if (candidate) {
                        const twin = buildTwinRepairQuestion(candidate, current, nextTwinRepairIdSeed(questions, candidate));
                        questions = insertTwinRepairIntoQueue(questions, index, twin);
                        stats.twinsScheduled += 1;
                        if (questions.length > MAX_SESSION_LENGTH_FOR_TWIN) violations.push(`seed ${seed}: a twin pushed the session to ${questions.length} questions`);
                        stats.maxLengthAfterTwin = Math.max(stats.maxLengthAfterTwin, questions.length);
                    } else {
                        stats.noCandidate += 1;
                    }
                }
            }
            index += 1;
            auditQueue('after an answer');
        }
    }

    test('100 randomized miss-and-repair sessions per pack across all six chapters never exceed 2 twins or 12 questions, and never chain twin → twin', () => {
        const violations: string[] = [];
        const totals: Record<string, SessionStats> = {};
        FIXTURES.forEach(({ pack, monsters }) => {
            const stats = emptyStats();
            for (let seed = 0; seed < 100; seed += 1) simulateSession(monsters, seed * 7919 + pack.items.length, stats, violations);
            totals[pack.packId] = stats;
        });
        const overall = Object.values(totals).reduce<SessionStats>((sum, stats) => ({
            sessions: sum.sessions + stats.sessions,
            twinsScheduled: sum.twinsScheduled + stats.twinsScheduled,
            twinTurns: sum.twinTurns + stats.twinTurns,
            maxTwins: Math.max(sum.maxTwins, stats.maxTwins),
            maxLengthAfterTwin: Math.max(sum.maxLengthAfterTwin, stats.maxLengthAfterTwin),
            capRefusals: sum.capRefusals + stats.capRefusals,
            lengthRefusals: sum.lengthRefusals + stats.lengthRefusals,
            noCandidate: sum.noCandidate + stats.noCandidate
        }), emptyStats());

        expectNoViolations(violations);
        // The loop really exercised the bounds: 600 sessions, twins scheduled and answered in every pack,
        // both caps hit (a third twin refused, a repair refused at 12 questions), and never a breach.
        expect(overall.sessions).toBe(600);
        PACKS.forEach((pack) => {
            expect(totals[pack.packId].twinsScheduled).toBeGreaterThan(0);
            expect(totals[pack.packId].twinTurns).toBeGreaterThan(0);
        });
        expect(overall.twinsScheduled).toBeGreaterThan(0);
        expect(overall.twinTurns).toBeGreaterThan(0);
        expect(overall.maxTwins).toBe(MAX_TWIN_REPAIRS_PER_SESSION);
        expect(overall.maxLengthAfterTwin).toBeLessThanOrEqual(MAX_SESSION_LENGTH_FOR_TWIN);
        expect(overall.capRefusals).toBeGreaterThan(0);
        expect(overall.lengthRefusals).toBeGreaterThan(0);
        expect(MAX_TWIN_REPAIRS_PER_SESSION).toBe(2);
        expect(MAX_SESSION_LENGTH_FOR_TWIN).toBe(12);
    });

    test('the stress loop is deterministic: the same seeds produce the same twin schedule', () => {
        FIXTURES.forEach(({ pack, monsters }) => {
            const first = emptyStats();
            const second = emptyStats();
            const violations: string[] = [];
            for (let seed = 0; seed < 100; seed += 1) simulateSession(monsters, seed * 7919 + pack.items.length, first, violations);
            for (let seed = 0; seed < 100; seed += 1) simulateSession(monsters, seed * 7919 + pack.items.length, second, violations);
            expectNoViolations(violations);
            expect(second).toEqual(first);
        });
    });

    test('the scheduling predicate refuses every route that is not "right after a successful immediate repair, inside the bounds"', () => {
        const repair = buildImmediateRepairQuestion(PRACTICE_MONSTERS[0], PRACTICE_MONSTERS[0].options[1], 1);
        const plain: Monster = { ...PRACTICE_MONSTERS[0] };
        const twin = buildTwinRepairQuestion(PRACTICE_MONSTERS[1], repair, 1);
        const filler = (count: number): Monster[] => Array.from({ length: count }, (_, index) => ({ ...PRACTICE_MONSTERS[2], id: 900_000 + index, contextId: `filler_${index}` }));
        const ask = (currentQuestion: Monster, questions: Monster[], hasActiveLearningRun = false) =>
            isTwinRepairSchedulingAllowed({ currentQuestion, questions, hasActiveLearningRun });

        expect(ask(repair, [plain, repair])).toBe(true);
        expect(ask(repair, [plain, repair], true)).toBe(false);          // never inside a learning run
        expect(ask(plain, [plain, repair])).toBe(false);                 // only from an immediate repair
        expect(ask(twin, [repair, twin])).toBe(false);                   // never from a twin
        expect(ask({ ...twin, isImmediateRepair: true }, [repair, twin])).toBe(false);
        expect(ask(repair, [...filler(3), twin, repair])).toBe(true);
        expect(ask(repair, [...filler(3), twin, { ...twin, id: twin.id + 1 }, repair])).toBe(false);   // two twins already
        expect(ask(repair, [...filler(MAX_SESSION_LENGTH_FOR_TWIN - 2), repair])).toBe(true);
        expect(ask(repair, [...filler(MAX_SESSION_LENGTH_FOR_TWIN - 1), repair])).toBe(false);          // 12 questions already
    });
});

// --- E. Storybook Chapter & Printable Worksheet Privacy Constitution ------------

describe('Pedagogy & Safety Constitution · E. Storybook chapters & printable worksheets', () => {
    test('every starter pack resolves to a registered five-page chapter under its own name, six chapters and thirty pages in all', () => {
        expect(STORY_CHAPTERS).toHaveLength(6);
        expect(STORY_CHAPTERS.map((chapter) => chapter.packId)).toEqual(PACKS.map((pack) => pack.packId));
        expect(new Set(STORY_CHAPTERS.map((chapter) => chapter.packId)).size).toBe(6);
        let pages = 0;
        STARTER_UNIT_PACKS.forEach((meta) => {
            const chapter = getStoryChapterForPack(meta.pack.packId);
            expect(chapter).toBeDefined();
            expect(STORY_CHAPTERS).toContain(chapter);
            expect(chapter?.pages).toHaveLength(5);
            expect(chapter?.title).toBe(meta.shortTitle);
            expect(chapter?.titleZh).toBe(meta.shortTitleZh);
            pages += chapter?.pages.length ?? 0;
        });
        expect(pages).toBe(30);
        expect(getStoryChapterForPack('unknown-pack')).toBeUndefined();
    });

    test('every highlight word occurs verbatim in its English paragraph, and every page teaches known objectives', () => {
        const violations: string[] = [];
        let highlights = 0;
        STORY_CHAPTERS.forEach((chapter) => chapter.pages.forEach((page, index) => {
            if (page.pageNumber !== index + 1) violations.push(`${chapter.packId} page ${page.pageNumber}: out of order`);
            if (page.highlightWords.length === 0) violations.push(`${chapter.packId} page ${page.pageNumber}: no highlight words`);
            page.highlightWords.forEach((word) => {
                highlights += 1;
                if (!word.trim() || !page.paragraph.includes(word)) violations.push(`${chapter.packId} page ${page.pageNumber}: "${word}" is not in the paragraph`);
            });
            if (!page.objectiveIds.length) violations.push(`${chapter.packId} page ${page.pageNumber}: no objectives`);
            page.objectiveIds.forEach((objectiveId) => {
                if (!LEARNING_OBJECTIVES.some((objective) => objective.objectiveId === objectiveId)) violations.push(`${chapter.packId} page ${page.pageNumber}: unknown objective ${objectiveId}`);
            });
            if (/[\u3400-\u9FFF]/.test(page.paragraph)) violations.push(`${chapter.packId} page ${page.pageNumber}: English paragraph contains Chinese`);
            if (!/[\u3400-\u9FFF]/.test(page.paragraphZh)) violations.push(`${chapter.packId} page ${page.pageNumber}: missing Chinese translation`);
        }));
        expect(highlights).toBeGreaterThan(0);
        expectNoViolations(violations);
    });

    test('page restoration is monotonic and honest: 0 → 0, 6+ → all 5, and a fogged page never reaches the narration', () => {
        const violations: string[] = [];
        STORY_CHAPTERS.forEach((chapter) => {
            let previous = -1;
            for (let count = 0; count <= 12; count += 1) {
                const progress = deriveStoryChapterProgress(chapter, { restoredCount: count });
                if (progress.restoredPageCount < previous) violations.push(`${chapter.packId}: ${count} correct restored fewer pages than ${count - 1}`);
                previous = progress.restoredPageCount;
                if (progress.restoredPageCount > progress.totalPages) violations.push(`${chapter.packId}: ${count} correct restored more pages than exist`);
                // Restored pages are always a prefix of the chapter.
                progress.pages.forEach((entry, index) => {
                    if (entry.restored !== (index < progress.restoredPageCount)) violations.push(`${chapter.packId}: ${count} correct: page ${index + 1} restored out of order`);
                });
                const expectedNarration = chapter.pages.slice(0, progress.restoredPageCount).map((page) => page.paragraph).join(' ');
                if (progress.fullRestoredNarrationText !== expectedNarration) violations.push(`${chapter.packId}: ${count} correct: narration is not exactly the restored pages`);
                chapter.pages.slice(progress.restoredPageCount).forEach((page) => {
                    if (progress.fullRestoredNarrationText.includes(page.paragraph)) violations.push(`${chapter.packId}: ${count} correct: a fogged page is in the narration`);
                });
                if (progress.allRestored !== (progress.restoredPageCount === 5)) violations.push(`${chapter.packId}: ${count} correct: allRestored is wrong`);
            }
            expect(deriveStoryChapterProgress(chapter, { restoredCount: 0 }).restoredPageCount).toBe(0);
            expect(deriveStoryChapterProgress(chapter, { restoredCount: 0 }).fullRestoredNarrationText).toBe('');
            expect(deriveStoryChapterProgress(chapter, { restoredCount: -3 }).restoredPageCount).toBe(0);
            for (let count = 6; count <= 12; count += 1) {
                const progress = deriveStoryChapterProgress(chapter, { restoredCount: count });
                expect(progress.restoredPageCount).toBe(5);
                expect(progress.allRestored).toBe(true);
            }
        });
        expectNoViolations(violations);
    });

    /** Keys a student row may carry; everything else is answer-key data. */
    const STUDENT_ITEM_KEYS: ReadonlySet<string> = new Set(['number', 'id', 'objectiveId', 'prompt', 'options', 'interactionKind', 'spotFixSentence', 'wordBankTiles', 'passage']);
    const ANSWER_KEY_FIELD_NAMES = ['correctAnswer', 'correctIndex', 'explanation', 'hint', 'evidenceIndices', 'correctOrder', 'distractorFeedback', 'spokenText', 'transcriptHint', 'tipZh', 'causeTag'];

    test('student sheets for all six packs never carry an explanation, an answer key, or any other answer-key field', () => {
        const violations: string[] = [];
        let studentRows = 0;
        PACKS.forEach((pack) => {
            const worksheet = buildPrintableWorksheet({ title: pack.title, titleZh: pack.titleZh, gradeBand: pack.gradeBand, items: pack.items, chapter: getStoryChapterForPack(pack.packId) });
            expect(worksheet.studentItems).toHaveLength(pack.items.length);
            expect(worksheet.answerKey).toHaveLength(pack.items.length);
            const serialized = JSON.stringify(worksheet.studentItems);
            ANSWER_KEY_FIELD_NAMES.forEach((field) => {
                if (serialized.includes(`"${field}"`)) violations.push(`${pack.packId}: student sheet carries a "${field}" key`);
            });
            worksheet.studentItems.forEach((studentItem, index) => {
                studentRows += 1;
                const source = pack.items[index];
                Object.keys(studentItem).forEach((key) => {
                    if (!STUDENT_ITEM_KEYS.has(key)) violations.push(`${pack.packId}: ${source.id}: unexpected student key "${key}"`);
                });
                if (studentItem.number !== index + 1 || studentItem.id !== source.id || studentItem.prompt !== source.question) violations.push(`${pack.packId}: ${source.id}: student row does not match its item`);
                if (studentItem.options.join('|') !== source.options.join('|')) violations.push(`${pack.packId}: ${source.id}: options drifted`);
                if (serialized.includes(JSON.stringify(source.explanation).slice(1, -1))) violations.push(`${pack.packId}: ${source.id}: explanation text is on the student sheet`);
                // (A builder's stem legitimately repeats its own hint phrase as an instruction, so only the
                // `hint` field itself is answer-key data; it never has a key on the student row.)
                const printed = [studentItem.prompt, studentItem.spotFixSentence, studentItem.passage].filter(Boolean).join(' ');
                if (GRAMMAR_FORM_OBJECTIVE_IDS.includes(source.learningObjectiveId) && questionStemLeaksAnswer(printed, source.correctAnswer)) {
                    violations.push(`${pack.packId}: ${source.id}: the printed sheet gives away "${source.correctAnswer}"`);
                }
                if (source.interactionPayload?.kind === 'sentence-build' && studentItem.wordBankTiles?.join('|') === source.interactionPayload.correctOrder.join('|')) {
                    violations.push(`${pack.packId}: ${source.id}: the word bank is the target sentence in order`);
                }
            });
            // The answer key is separate and complete: that is where the answer and explanation live.
            worksheet.answerKey.forEach((answer, index) => {
                if (answer.correctAnswer !== pack.items[index].correctAnswer || answer.explanation !== pack.items[index].explanation) violations.push(`${pack.packId}: answer key row ${index + 1} is wrong`);
            });
            worksheet.storyPages.forEach((page) => {
                if (Object.keys(page).sort().join(',') !== 'pageNumber,paragraph,title,titleZh') violations.push(`${pack.packId}: story page carries more than static text`);
            });
        });
        expect(studentRows).toBe(124);
        expectNoViolations(violations);
    });

    test('grammar-form Evidence Highlight passages are withheld on the student sheet because they print the target form', () => {
        const violations: string[] = [];
        let withheld = 0;
        let printed = 0;
        PACKS.forEach((pack) => {
            const worksheet = buildPrintableWorksheet({ title: pack.title, items: pack.items });
            pack.items.forEach((item, index) => {
                if (item.interactionPayload?.kind !== 'evidence-highlight') return;
                const payload = item.interactionPayload as EvidenceHighlightPayload;
                const studentItem = worksheet.studentItems[index] as PrintableStudentItem;
                if (GRAMMAR_FORM_OBJECTIVE_IDS.includes(item.learningObjectiveId)) {
                    withheld += 1;
                    if (studentItem.passage !== undefined) violations.push(`${pack.packId}: ${item.id}: passage not withheld`);
                    if (!questionStemLeaksAnswer(payload.passageSegments.join(' '), item.correctAnswer)) violations.push(`${pack.packId}: ${item.id}: nothing to withhold`);
                } else {
                    printed += 1;
                    if (studentItem.passage !== payload.passageSegments.join(' ')) violations.push(`${pack.packId}: ${item.id}: reading passage missing`);
                }
            });
        });
        expect(withheld).toBe(2);
        expect(printed).toBe(20);
        expectNoViolations(violations);
    });
});

// --- F. Receipt & Telemetry Sentinel Privacy Constitution -----------------------

describe('Pedagogy & Safety Constitution · F. Receipt & telemetry sentinels', () => {
    const NOW = new Date(2026, 11, 2, 10, 0, 0, 0).getTime(); // 2026-12-02 local

    /** Real telemetry from real pack items: a tool was opened, some answers were twin checks. */
    const telemetry = (overrides: Partial<LearningEvent> = {}): LearningEvent[] => {
        const sources: UnitPackMonster[] = [
            FIXTURES[0].monsters.find((monster) => monster.packItemId === 'past-went-spot-fix')!,
            FIXTURES[0].monsters.find((monster) => monster.packItemId === 'past-visited-day-1')!,
            FIXTURES[1].monsters.find((monster) => monster.packItemId === 'observatory-waters-spot-fix')!,
            FIXTURES[2].monsters.find((monster) => monster.packItemId === 'harbor-past-gave-transfer')!
        ];
        const events: LearningEvent[] = [];
        sources.forEach((monster, index) => {
            const strategyUsed = LINGUISTIC_STRATEGY_IDS[index % LINGUISTIC_STRATEGY_IDS.length];
            const built = buildAnswerLearningEvidence({
                question: { ...monster, isTwinRepairCheck: index % 2 === 0 },
                selectedOption: index % 2 === 1 ? monster.options.find((option) => option !== monster.correctAnswer)! : monster.correctAnswer,
                result: index % 2 === 1 ? 'wrong' : 'correct',
                questionHash: `hash_${monster.packItemId}`,
                responseLatencyMs: 1500,
                source: 'battle',
                isCritical: false,
                strategyUsed
            }).learningEvent;
            const firstTip = monster.distractorFeedback ? Object.values(monster.distractorFeedback)[0].tip : undefined;
            events.push({
                ...built,
                timestamp: NOW + index,
                // A polluted or hand-edited store: sentinels and coaching text in every free-text field.
                skillTag: `${SENTINEL_CHILD_NAME}:${monster.skillTag}`,
                sourceContextSpan: `${SENTINEL_API_KEY} ${monster.explanation}`,
                causeTag: firstTip ?? SENTINEL_CHILD_NAME,
                learningRunId: `${SENTINEL_CHILD_NAME}-run`,
                studentName: SENTINEL_CHILD_NAME,
                apiKey: SENTINEL_API_KEY,
                distractorFeedback: monster.distractorFeedback,
                ...overrides
            } as unknown as LearningEvent);
        });
        return events;
    };

    /** Tokens that must never survive any export or summary. */
    const FORBIDDEN_TOKENS: readonly string[] = [
        SENTINEL_CHILD_NAME, SENTINEL_API_KEY,
        'strategyUsed', 'isTwinRepairCheck', 'distractorFeedback',
        'time-lens', 'subject-link', 'eliminate-trap', 'echo-read',
        'Twin Verification', 'Strategy Pouch', 'sk-'
    ];

    test('the classroom receipt keeps exactly its allowlisted keys and carries zero sentinels, zero tool ids, and zero twin flags', () => {
        const events = telemetry();
        expect(events.every((event) => event.strategyUsed !== undefined)).toBe(true);
        expect(events.some((event) => event.isTwinRepairCheck === true)).toBe(true);
        expect(events.some((event) => event.distractorFeedback !== undefined)).toBe(true);

        for (const packId of [SENTINEL_API_KEY, `sk-${SENTINEL_API_KEY}`, 'golden-lost-clockwork-library', null]) {
            const receipt = buildClassroomReceipt({ events, packId, now: NOW });
            const serialized = JSON.stringify(receipt) + serializeClassroomReceipt(receipt);
            expect(Object.keys(receipt).sort()).toEqual([...RECEIPT_ALLOWLIST]);
            FORBIDDEN_TOKENS.forEach((token) => expect(serialized).not.toContain(token));
            events.forEach((event) => {
                // No question text, explanation, coaching, or run id survives.
                [event.skillTag, event.sourceContextSpan, event.causeTag, event.learningRunId].forEach((text) => {
                    if (text) expect(serialized).not.toContain(text);
                });
            });
            Object.values(receipt.objectives).forEach((counts) => expect(Object.keys(counts).sort()).toEqual([...RECEIPT_COUNT_KEYS]));
            expect(Object.keys(receipt.objectives)).toEqual(LEARNING_OBJECTIVES.map((objective) => objective.objectiveId));
            // Only cause tags this codebase defines may be tallied, so free text is dropped, not normalised.
            Object.keys(receipt.causeTagCounts).forEach((tag) => expect(CANONICAL_CAUSE_TAGS.has(tag)).toBe(true));

            // The receipt still tells the truth at aggregate level ...
            expect(receipt.totalAttempts).toBe(4);
            expect(receipt.hintUsedCount).toBe(4);
            expect(receipt.dateBucket).toBe('2026-12-02');
            expect(receipt.packId).toBe(packId === 'golden-lost-clockwork-library' ? packId : null);
            // ... and round-trips through its own validator, which refuses any extra key.
            expect(validateClassroomReceipt(JSON.parse(serializeClassroomReceipt(receipt)))).toEqual(receipt);
            expect(parseClassroomReceiptJson(serializeClassroomReceipt(receipt)).receipt).toEqual(receipt);
            expect(validateClassroomReceipt({ ...receipt, strategyUsed: 'time-lens' })).toBeUndefined();
            expect(validateClassroomReceipt({ ...receipt, isTwinRepairCheck: true })).toBeUndefined();
            expect(validateClassroomReceipt({ ...receipt, [SENTINEL_CHILD_NAME]: 'x' })).toBeUndefined();
        }
    });

    test('a receipt built only from strategy-assisted twin checks counts them as supported, hinted attempts and nothing more', () => {
        const events = telemetry();
        const receipt = buildClassroomReceipt({ events, now: NOW });
        const totals = Object.values(receipt.objectives).reduce(
            (sum, counts) => ({ supported: sum.supported + counts.supported, independent: sum.independent + counts.independent, delayed: sum.delayed + counts.delayed, transfer: sum.transfer + counts.transfer, correct: sum.correct + counts.correct, total: sum.total + counts.total }),
            { supported: 0, independent: 0, delayed: 0, transfer: 0, correct: 0, total: 0 }
        );
        expect(totals).toEqual({ supported: 4, independent: 0, delayed: 0, transfer: 0, correct: 2, total: 4 });
        expect(receipt.hintUsedCount).toBe(4);
    });

    test('deriveStrategyIndependence hides the twin transfer rate below 3 twin checks, on sentinel-laden events', () => {
        expect(STRATEGY_PRIVACY_FLOOR).toBe(3);
        const events = telemetry();
        for (let twinChecks = 0; twinChecks <= 4; twinChecks += 1) {
            const summary = deriveStrategyIndependence(events.map((event, index) => ({ ...event, isTwinRepairCheck: index < twinChecks })));
            expect(summary.twinChecksAttempted).toBe(twinChecks);
            if (twinChecks < STRATEGY_PRIVACY_FLOOR) expect(summary.twinTransferRate).toBeNull();
            else expect(summary.twinTransferRate).toBe(summary.twinChecksCorrect / twinChecks);
            expect(Object.keys(summary).sort()).toEqual([
                'byStrategy', 'independentAfterStrategyCount', 'independentAfterStrategyObjectives', 'strategyUsedCount', 'topStrategy', 'twinChecksAttempted', 'twinChecksCorrect', 'twinTransferRate'
            ]);
            const serialized = JSON.stringify(summary);
            expect(serialized).not.toContain(SENTINEL_CHILD_NAME);
            expect(serialized).not.toContain(SENTINEL_API_KEY);
            expect(serialized).not.toContain('isTwinRepairCheck');
            expect(serialized).not.toContain('distractorFeedback');
            // Counts only: the raw event fields never appear.
            expect(serialized).not.toMatch(/skillTag|sourceContextSpan|causeTag|learningRunId|questionHash/);
        }
        // A tool-assisted answer is never an "independent after strategy" success, so polluted events cannot fake progression.
        expect(deriveStrategyIndependence(events).independentAfterStrategyCount).toBe(0);
        expect(deriveStrategyIndependence(events).strategyUsedCount).toBe(4);
    });

    test('deriveAdultThreeQuestions embeds the same privacy-floored analytics and carries no sentinel, tool id, or twin flag', () => {
        const events = telemetry();
        const summary = deriveAdultThreeQuestions(events);
        const serialized = JSON.stringify(summary);
        expect(summary.strategyAnalytics).toEqual(deriveStrategyIndependence(events));
        expect(summary.strategyAnalytics.twinTransferRate).toBeNull();
        expect(serialized).not.toContain(SENTINEL_CHILD_NAME);
        expect(serialized).not.toContain(SENTINEL_API_KEY);
        expect(serialized).not.toContain('isTwinRepairCheck');
        expect(serialized).not.toContain('distractorFeedback');
        // The only "strategyUsed" text is the aggregate count key; no raw tool id is echoed as event data.
        expect(serialized.match(/strategyUsed/g)?.length).toBe(1);
        expect(serialized).toContain('"strategyUsedCount":4');
        // Tool ids appear only as the registry's own keys: one count each in `byStrategy`, plus the id of
        // the most-used tool. Never with event data around them.
        expect(Object.keys(summary.strategyAnalytics.byStrategy)).toEqual([...LINGUISTIC_STRATEGY_IDS]);
        for (const token of LINGUISTIC_STRATEGY_IDS) {
            const expectedOccurrences = 1 + (summary.strategyAnalytics.topStrategy?.id === token ? 1 : 0);
            expect(serialized.split(`"${token}"`).length - 1).toBe(expectedOccurrences);
        }
        expect(summary.nextStep.objectiveId === undefined || LEARNING_OBJECTIVES.some((objective) => objective.objectiveId === summary.nextStep.objectiveId)).toBe(true);
        expect(summary.strategyAnalytics.topStrategy).not.toBeNull();
    });
});

// --- V3 fixtures ------------------------------------------------------------------

const DAY_MS = 24 * 60 * 60 * 1000;
/** A reviewed practice answer is given at this instant; its 24-hour echo falls due a day later, its 7-day echo a week later. */
const LEARNED_AT = Date.parse('2026-07-01T08:00:00Z');
const DAY_1_AT = LEARNED_AT + DAY_MS + 60 * 60 * 1000;
const DAY_7_AT = LEARNED_AT + 7 * DAY_MS + 60 * 60 * 1000;
const SETTLED_AT = LEARNED_AT + 8 * DAY_MS;
const V3_REVIEWED_STATUSES: ReadonlySet<string> = new Set(['system-reviewed', 'educator-approved', 'educator-edited']);
/** The legacy junk the pre-V3 notebook padded missing distractors with. */
const PLACEHOLDER_OPTION = /^Option\s+\d+$/i;
const SENTINEL_GUARDIAN_EMAIL = 'guardian@example.test';

type AnswerEvidenceInput = Parameters<typeof buildAnswerLearningEvidence>[0];

/** A correct, unhinted answer on a real pack item through the real store evidence builder, as the battle, a warm-up, or a Memory Echo records it. */
function answerEventFor(monster: Monster, timestamp: number, overrides: Partial<AnswerEvidenceInput> = {}): LearningEvent {
    const evidence = buildAnswerLearningEvidence({
        question: monster,
        selectedOption: monster.correctAnswer,
        result: 'correct',
        questionHash: `hash_${(monster as UnitPackMonster).packItemId ?? monster.id}`,
        responseLatencyMs: 1500,
        source: 'battle',
        isCritical: false,
        ...overrides
    });
    return { ...evidence.learningEvent, timestamp } as LearningEvent;
}

/** A reviewed, independent, correct practice answer for one content family: the only kind of event that schedules a Memory Echo. */
function baselineFor(objectiveId: LearningObjectiveId, itemFamilyId: string, equivalenceGroup: string, contextId: string): LearningEvent {
    return {
        eventType: 'answer',
        result: 'correct',
        evidenceStrength: 'independent',
        supportLevel: 1,
        source: 'battle',
        timestamp: LEARNED_AT,
        questionId: 700_001,
        questionHash: `hash_${itemFamilyId}`,
        learningObjectiveId: objectiveId,
        itemFamilyId,
        equivalenceGroup,
        contextId,
        assessmentRole: 'practice',
        reviewerStatus: 'system-reviewed'
    } as LearningEvent;
}

/** Unwraps a resolution a clause asserts must exist; a missing one fails with a clear message. */
function must<T>(value: T | null | undefined, label: string): T {
    if (value === null || value === undefined) throw new Error(`Expected ${label} to exist.`);
    return value;
}

// --- G. V3 Offline Gold-Seal Earnability Constitution (28 / 28 matrix) -----------

describe('Pedagogy & Safety Constitution · G. V3 offline Gold-Seal earnability (28 / 28 matrix, no pack, no key)', () => {
    test('the six reviewed chapters fill every one of the 28 offline Gold-Seal slots (7 objectives × practice / 24-hour / 7-day / transfer) with 124 reviewed items: the Foundations chapters alone complete it, every Foundations chapter is still needed, and the Bridge chapters only deepen it', () => {
        expect(getActiveUnitPack()).toBeNull();
        expect(LEARNING_OBJECTIVES).toHaveLength(7);
        expect(MEASUREMENT_SLOTS).toEqual(['practice', 'day-1', 'day-7', 'transfer']);
        expect(MEASUREMENT_SLOT_TOTAL).toBe(28);

        const coverage = summarizeOfflineMeasurementCoverage(PACKS);
        expect(coverage.packCount).toBe(6);
        expect(coverage.itemCount).toBe(STARTER_UNIT_PACK_ITEM_COUNT);
        expect(coverage.complete).toBe(true);
        expect(coverage.missingSlots).toEqual([]);
        expect(countFilledSlots(coverage)).toEqual({ filled: 28, total: 28 });
        expect(coverage.objectives.map((entry) => entry.objectiveId)).toEqual(LEARNING_OBJECTIVES.map((objective) => objective.objectiveId));
        coverage.objectives.forEach((entry) => {
            expect(entry.missingSlots).toEqual([]);
            MEASUREMENT_SLOTS.forEach((slot) => {
                expect(entry.counts[slot]).toBeGreaterThanOrEqual(1);
                expect(entry.families[slot]).toBeGreaterThanOrEqual(1);
            });
        });

        // The Foundations Track completes the matrix on its own (the V3 / Q02 fact, unchanged), and so does the Bridge Track beside it.
        const foundations = summarizeOfflineMeasurementCoverage(FOUNDATIONS_PACKS);
        expect(foundations.packCount).toBe(4);
        expect(foundations.complete).toBe(true);
        expect(countFilledSlots(foundations)).toEqual({ filled: 28, total: 28 });

        // 28 / 28 is a property of the whole Foundations library: removing any one of its four chapters leaves a slot no other
        // chapter (Bridge included) can fill, so the Bridge chapters never stand in for a Foundations chapter.
        FOUNDATIONS_PACKS.forEach((chapter) => {
            const without = summarizeOfflineMeasurementCoverage(PACKS.filter((pack) => pack !== chapter));
            expect(without.packCount).toBe(5);
            expect(without.complete).toBe(false);
            expect(without.missingSlots.length).toBeGreaterThan(0);
            expect(countFilledSlots(without).filled).toBeLessThan(28);
            expect(countFilledSlots(without).total).toBe(28);
        });
        // The Foundations chapters' one-of-a-kind echoes are exactly the ones the Bridge chapters leave alone.
        expect(summarizeOfflineMeasurementCoverage(PACKS.filter((pack) => pack !== FOUNDATIONS_PACKS[0])).missingSlots).toContainEqual({ objectiveId: 'past_tense_basic', slot: 'day-7' });
        expect(summarizeOfflineMeasurementCoverage(PACKS.filter((pack) => pack !== FOUNDATIONS_PACKS[1])).missingSlots).toContainEqual({ objectiveId: 'preposition_place_time', slot: 'day-7' });
        expect(summarizeOfflineMeasurementCoverage(PACKS.filter((pack) => pack !== FOUNDATIONS_PACKS[2])).missingSlots).toContainEqual({ objectiveId: 'pronoun_reference', slot: 'day-7' });

        // A Bridge chapter is depth, not a slot of its own: without one the matrix stays complete, and every Bridge
        // measurement item lands in a slot the Foundations chapters already fill (a second family per slot).
        BRIDGE_PACKS.forEach((chapter) => {
            const without = summarizeOfflineMeasurementCoverage(PACKS.filter((pack) => pack !== chapter));
            expect(without.packCount).toBe(5);
            expect(without.complete).toBe(true);
            expect(countFilledSlots(without)).toEqual({ filled: 28, total: 28 });
        });
        expect(summarizeOfflineMeasurementCoverage(BRIDGE_PACKS).complete).toBe(false);
        const foundationsCoverage = summarizeOfflineMeasurementCoverage(FOUNDATIONS_PACKS);
        const bridgeMeasurement = BRIDGE_PACKS.flatMap((pack) => pack.items.filter((item) => item.assessmentRole !== 'practice'));
        expect(bridgeMeasurement).toHaveLength(12);
        bridgeMeasurement.forEach((item) => {
            const slot = measurementSlotForItem(item)!;
            expect(foundationsCoverage.objectives.find((entry) => entry.objectiveId === item.learningObjectiveId)!.counts[slot]).toBeGreaterThanOrEqual(1);
            // Every Bridge probe re-measures a family its own chapter practises, so a Bridge learner's same-family echo is always
            // served from Bridge content. For the target-specific families (irregular verbs, routines, vocabulary) that family exists
            // nowhere else in the library: that, not a slot, is what makes a Bridge chapter needed. The reading and pronoun probes
            // keep the library's shared generic skill families, as every Foundations chapter does.
            const owner = BRIDGE_PACKS.find((pack) => pack.items.includes(item))!;
            if (item.assessmentRole === 'delayed-probe') {
                expect(owner.items.some((other) => other.assessmentRole === 'practice' && other.itemFamilyId === item.itemFamilyId)).toBe(true);
                if (!/^(reading_|pronoun_)/.test(item.skillTag ?? '')) {
                    expect(FOUNDATIONS_PACKS.some((pack) => pack.items.some((other) => other.itemFamilyId === item.itemFamilyId))).toBe(false);
                }
            }
        });
        // The six target-specific Bridge families are taught nowhere else on the ladder.
        ['family_past_irregular_flew', 'family_present_routine_records', 'family_vocab_gust_context', 'family_past_irregular_sent', 'family_vocab_smudged_context', 'family_past_irregular_brought'].forEach((family) => {
            expect(FOUNDATIONS_PACKS.some((pack) => pack.items.some((item) => item.itemFamilyId === family))).toBe(false);
            expect(PACKS.some((pack) => pack.items.some((item) => item.assessmentRole === 'practice' && item.itemFamilyId === family))).toBe(true);
        });
    });

    test('every one of the 85 practice items walks practice → 24-hour echo → 7-day echo → Gold Seal with no pack active and no API key, and both echoes clear', () => {
        expect(getActiveUnitPack()).toBeNull();
        const violations: string[] = [];
        const goldObjectives = new Set<string>();

        PRACTICE_MONSTERS.forEach((monster) => {
            const label = monster.packItemId;
            const learned = answerEventFor(monster, LEARNED_AT);
            if (learned.evidenceStrength !== 'independent' || learned.assessmentRole !== 'practice' || !V3_REVIEWED_STATUSES.has(learned.reviewerStatus ?? '')) {
                violations.push(`${label}: the practice answer is not a reviewed independent baseline (${learned.evidenceStrength})`);
                return;
            }
            const events: LearningEvent[] = [learned];
            const echoContexts: string[] = [];

            ([['day-1', DAY_1_AT], ['day-7', DAY_7_AT]] as const).forEach(([stage, now]) => {
                const launch = buildMemoryEchoLaunch(events, { now, activePack: null });
                if (launch.dueCount !== 1) violations.push(`${label}: ${stage}: ${launch.dueCount} echoes due, expected exactly the ${stage} one`);
                const echo = launch.resolved.find((item) => item.probe.stage === stage && item.probe.itemFamilyId === learned.itemFamilyId);
                if (!echo) {
                    violations.push(`${label}: ${stage}: the due echo found no reviewed content to carry it`);
                    return;
                }
                if (echo.sourceKind !== 'starter-pack') violations.push(`${label}: ${stage}: served from ${echo.sourceKind}`);
                if (!PACKS.some((pack) => pack.packId === echo.sourcePackId)) violations.push(`${label}: ${stage}: served from unknown chapter ${echo.sourcePackId}`);
                const served = echo.monster;
                if (served.assessmentRole !== 'delayed-probe' || served.probeStage !== stage || served.supportLevel !== 0 || served.attemptKind !== 'review' || !V3_REVIEWED_STATUSES.has(served.reviewerStatus ?? '')) {
                    violations.push(`${label}: ${stage}: the echo is not a reviewed, zero-support ${stage} probe`);
                }
                if (served.learningObjectiveId !== monster.learningObjectiveId || served.itemFamilyId !== learned.itemFamilyId) violations.push(`${label}: ${stage}: the echo lost the objective or the family`);
                if (served.contextId === learned.contextId) violations.push(`${label}: ${stage}: the learning sentence was served back as the probe`);
                if (!ALL_MONSTERS.some((authored) => authored.id === served.id && authored.packItemId === (served as UnitPackMonster).packItemId && authored.assessmentRole === 'delayed-probe' && authored.probeStage === stage)) {
                    violations.push(`${label}: ${stage}: the echo is not a reviewed library item`);
                }
                if (/sk-|apiKey|SENTINEL/.test(JSON.stringify(launch))) violations.push(`${label}: ${stage}: the launch carries a credential`);
                echoContexts.push(String(served.contextId));
                events.push(answerEventFor(served, now, { source: 'srs' }));
            });

            if (echoContexts.length === 2 && echoContexts[0] === echoContexts[1]) violations.push(`${label}: both echoes are the same page`);
            events.slice(1).forEach((event) => {
                if (event.evidenceStrength !== 'delayed-independent' || event.assessmentRole !== 'delayed-probe' || event.hintUsed !== false) {
                    violations.push(`${label}: an echo answer was recorded as ${event.evidenceStrength}`);
                }
            });
            if (buildDueRetentionProbes(events, SETTLED_AT).length !== 0) violations.push(`${label}: an echo is still due after both were answered`);
            if (sealTierForObjective(monster.learningObjectiveId as LearningObjectiveId, [learned]) !== 'bronze') violations.push(`${label}: practice alone is not bronze`);
            if (sealTierForObjective(monster.learningObjectiveId as LearningObjectiveId, events) !== 'gold') violations.push(`${label}: the full walk did not reach gold`);
            goldObjectives.add(String(monster.learningObjectiveId));
        });

        expectNoViolations(violations);
        // All seven canonical objectives were walked to gold, each from its own reviewed practice items.
        expect(goldObjectives.size).toBe(7);
        expect(getActiveUnitPack()).toBeNull();
    });

    /** Rewrites every delayed probe of a chapter: re-roled, unreviewed, rejected, or gone. Practice and transfer items stay exactly as authored. */
    function mutateProbes(pack: ReviewedUnitPack, mode: 'practice' | 'transfer' | 'unreviewed' | 'rejected' | 'drop'): ReviewedUnitPack {
        return {
            ...pack,
            items: pack.items.flatMap((item) => {
                if (item.assessmentRole !== 'delayed-probe') return [item];
                if (mode === 'drop') return [];
                if (mode === 'practice') return [{ ...item, assessmentRole: 'practice', attemptKind: 'practice', probeStage: undefined, supportLevel: 1 }];
                if (mode === 'transfer') return [{ ...item, assessmentRole: 'transfer', attemptKind: 'transfer', probeStage: undefined, transferDistance: 'near' }];
                return [{ ...item, reviewerStatus: mode }];
            })
        };
    }

    test('zero promotion under mutation: when only practice, transfer, unreviewed, rejected, or no probes remain for an objective, every due echo waits and nothing is promoted to carry it', () => {
        expect(getActiveUnitPack()).toBeNull();
        const mutations: ReadonlyArray<['practice' | 'transfer' | 'unreviewed' | 'rejected' | 'drop', string]> = [
            ['practice', 'every probe re-labelled as practice'],
            ['transfer', 'every probe re-labelled as transfer'],
            ['unreviewed', 'every probe marked unreviewed'],
            ['rejected', 'every probe rejected'],
            ['drop', 'every probe deleted']
        ];
        const violations: string[] = [];
        let echoes = 0;

        LEARNING_OBJECTIVES.forEach((objective) => {
            (['day-1', 'day-7'] as const).forEach((stage) => {
                echoes += 1;
                const itemFamilyId = `family_mutation_${objective.objectiveId}`;
                const equivalenceGroup = `equiv_mutation_${objective.objectiveId}`;
                const originalContextId = `mutation_${objective.objectiveId}_context_1`;
                const probe: DueRetentionProbe = {
                    probeId: `probe_${stage}_${itemFamilyId}`,
                    stage,
                    objectiveId: objective.objectiveId,
                    itemFamilyId,
                    equivalenceGroup,
                    originalContextId,
                    sourceEventAt: LEARNED_AT,
                    scheduledFor: LEARNED_AT + (stage === 'day-1' ? DAY_MS : 7 * DAY_MS),
                    overdueMs: DAY_MS,
                    priorFailedAttempts: 0
                };
                const baseline = baselineFor(objective.objectiveId, itemFamilyId, equivalenceGroup, originalContextId);
                const label = `${objective.objectiveId} ${stage}`;

                // The mutation only means something if the untouched library really carries this echo: a reviewed probe of the
                // objective and stage from a built-in chapter (a cross-family stand-in, since the family is synthetic).
                const healthy = must(resolveRetentionProbeItem(probe, { activePack: null, starterPacks: PACKS }), `${label} echo`);
                expect(healthy.sourceKind).toBe('starter-pack');
                expect(healthy.monster).toEqual(expect.objectContaining({
                    assessmentRole: 'delayed-probe', probeStage: stage, supportLevel: 0, learningObjectiveId: objective.objectiveId, itemFamilyId
                }));
                expect(healthy.monster.contextId).not.toBe(originalContextId);
                expect(buildMemoryEchoLaunch([baseline], { now: SETTLED_AT, activePack: null }).monsters).toHaveLength(2);
                // The controlled pack is no way round: with both pack tiers disabled it carries no family it does not own.
                expect(resolveRetentionProbeItem(probe, { activePack: null, starterPacks: [] })).toBeNull();

                // Every chapter mutated at once: the objective keeps its practice items (and, unless dropped, its ex-probes), so a promotion would have something to reach for.
                mutations.forEach(([mode, description]) => {
                    const mutated = PACKS.map((pack) => mutateProbes(pack, mode));
                    const items = mutated.flatMap((pack) => pack.items).filter((item) => item.learningObjectiveId === objective.objectiveId);
                    if (!items.some((item) => item.assessmentRole === 'practice')) violations.push(`${label} · ${description}: no practice item left to be promoted`);
                    if (items.some((item) => item.assessmentRole === 'delayed-probe' && V3_REVIEWED_STATUSES.has(item.reviewerStatus))) violations.push(`${label} · ${description}: a reviewed probe survived the mutation`);
                    if (resolveRetentionProbeItem(probe, { activePack: null, starterPacks: mutated }) !== null) violations.push(`${label} · ${description}: the resolver promoted something`);
                    const launch = buildMemoryEchoLaunch([baseline], { now: SETTLED_AT, activePack: null, starterPacks: mutated });
                    if (launch.monsters.length !== 0 || launch.resolved.length !== 0 || launch.dueCount !== 2) violations.push(`${label} · ${description}: the launch served ${launch.monsters.length} of ${launch.dueCount} due echoes`);
                    if (!/waiting for reviewed probe content/.test(launch.context)) violations.push(`${label} · ${description}: the banner does not say the echoes are waiting`);
                });

                // One chapter at a time, as the only starter chapter and again as the active pack: that chapter never serves a stand-in it no longer holds.
                PACKS.forEach((chapter) => mutations.forEach(([mode, description]) => {
                    const mutatedChapter = mutateProbes(chapter, mode);
                    if (resolveRetentionProbeItem(probe, { activePack: null, starterPacks: [mutatedChapter] }) !== null) violations.push(`${label} · ${chapter.packId} · ${description}: served as the only starter chapter`);
                    if (resolveRetentionProbeItem(probe, { activePack: mutatedChapter, starterPacks: [] }) !== null) violations.push(`${label} · ${chapter.packId} · ${description}: served as the active pack`);
                }));
            });
        });

        expect(echoes).toBe(14);
        expectNoViolations(violations);
        expect(getActiveUnitPack()).toBeNull();
    });
});

// --- H. V3 Untimed Daily Warm-Up Honesty Constitution ---------------------------

describe('Pedagogy & Safety Constitution · H. V3 untimed Daily Warm-Up honesty & 365-day determinism', () => {
    /** Every reviewed practice family, learned months before the sampled year, so every 24-hour and 7-day echo is due all year. */
    const LEARNED_LONG_AGO = Date.parse('2025-10-01T08:00:00Z');
    const allBaselines = (): LearningEvent[] => PRACTICE_MONSTERS.map((monster, index) => answerEventFor(monster, LEARNED_LONG_AGO + index * 60_000));

    test('365 calendar days (2026-01-01 … 2026-12-31), with nothing due and with echoes due: every queue is six reviewed library items, distinct by family, context, and monster, leak-free, and never a promoted or unreviewed item', () => {
        expect(DAILY_WARMUP_QUESTION_COUNT).toBe(6);
        expect(DAILY_WARMUP_MAX_PROBES).toBe(2);
        expect(getActiveUnitPack()).toBeNull();
        const baselines = allBaselines();
        const libraryIds = new Set(ALL_MONSTERS.map((monster) => monster.id));
        const violations: string[] = [];
        const signatures = { nothingDue: new Set<string>(), echoesDue: new Set<string>() };
        const dateKeys: string[] = [];
        let queues = 0;

        for (let day = 0; day < 365; day += 1) {
            const now = Date.UTC(2026, 0, 1 + day, 9);
            const dateKey = dailyWarmupDateKey(now);
            dateKeys.push(dateKey);
            for (const [scenario, events] of [['nothing due', []], ['echoes due', baselines]] as const) {
                queues += 1;
                const label = `${dateKey} · ${scenario}`;
                const queue = buildDailyWarmupQueue(events, { dateKey, now, activePack: null });
                const items = queue.items;
                if (queue.dateKey !== dateKey) violations.push(`${label}: dateKey is ${queue.dateKey}`);
                if (items.length !== DAILY_WARMUP_QUESTION_COUNT) violations.push(`${label}: ${items.length} items`);
                if (queue.memoryEchoCount + queue.practiceCount !== items.length) violations.push(`${label}: the counts do not add up`);
                if (queue.memoryEchoCount > DAILY_WARMUP_MAX_PROBES) violations.push(`${label}: ${queue.memoryEchoCount} echoes`);
                if ((scenario === 'echoes due') !== (queue.memoryEchoCount > 0)) violations.push(`${label}: ${queue.memoryEchoCount} echoes with ${scenario}`);
                const families = items.map((item) => item.itemFamilyId);
                const contexts = items.map((item) => item.contextId);
                const ids = items.map((item) => item.id);
                if (new Set(families).size !== families.length) violations.push(`${label}: a family repeats`);
                if (new Set(contexts).size !== contexts.length) violations.push(`${label}: a context repeats`);
                if (new Set(ids).size !== ids.length) violations.push(`${label}: a monster repeats`);
                items.forEach((item) => {
                    const authored = ALL_MONSTERS.find((monster) => monster.id === item.id);
                    if (!authored || !libraryIds.has(item.id)) {
                        violations.push(`${label}: item ${item.id} is not a library item`);
                        return;
                    }
                    if (!V3_REVIEWED_STATUSES.has(item.reviewerStatus ?? '')) violations.push(`${label}: ${authored.packItemId} is not reviewed`);
                    if (item.assessmentRole === 'delayed-probe') {
                        if (item.supportLevel !== 0 || item.attemptKind !== 'review' || !item.probeStage) violations.push(`${label}: echo ${authored.packItemId} is not a zero-support scheduled probe`);
                        if (authored.assessmentRole !== 'delayed-probe') violations.push(`${label}: ${authored.packItemId} was promoted into an echo`);
                    } else if (item.assessmentRole !== 'practice') {
                        violations.push(`${label}: ${authored.packItemId} was served with role ${item.assessmentRole}`);
                    } else if (authored.assessmentRole !== 'practice') {
                        violations.push(`${label}: measurement item ${authored.packItemId} was served as practice`);
                    }
                    if (GRAMMAR_FORM_OBJECTIVE_IDS.includes(item.learningObjectiveId) && questionStemLeaksAnswer(item.question, item.options[item.correct_index])) {
                        violations.push(`${label}: ${authored.packItemId} stem prints the answer`);
                    }
                    // Every served item is the authored page, untouched apart from the resolver's zero-support posture and the scheduler's bookkeeping.
                    if (item.question !== authored.question || item.options.join('|') !== authored.options.join('|') || item.correctAnswer !== authored.correctAnswer || item.contextId !== authored.contextId) {
                        violations.push(`${label}: ${authored.packItemId} drifted from the reviewed page`);
                    }
                });
                // Determinism: the same day rebuilds the identical queue, whatever the clock says inside that day.
                if (JSON.stringify(buildDailyWarmupQueue(events, { dateKey, now, activePack: null })) !== JSON.stringify(queue)) violations.push(`${label}: the queue is not deterministic`);
                const laterSameDay = buildDailyWarmupQueue(events, { dateKey, now: now + 7 * 60 * 60 * 1000, activePack: null });
                if (laterSameDay.items.map((item) => item.id).join(',') !== ids.join(',')) violations.push(`${label}: the queue changed with the clock inside one day`);
                signatures[scenario === 'echoes due' ? 'echoesDue' : 'nothingDue'].add(ids.join(','));
            }
        }

        expectNoViolations(violations);
        expect(queues).toBe(730);
        expect(new Set(dateKeys).size).toBe(365);
        expect(dateKeys[0]).toBe('2026-01-01');
        expect(dateKeys[364]).toBe('2026-12-31');
        // The daily rotation keeps the year fresh: most days serve a queue no other day serves.
        expect(signatures.nothingDue.size).toBeGreaterThan(300);
        expect(signatures.echoesDue.size).toBeGreaterThan(300);
    });

    test('buildDailyWarmupAnswerEvent derives evidence from the item\'s role and the hint flag alone: a hinted answer never exceeds supported, a practice item never earns delayed-independent, and only an unhinted reviewed Memory Echo does', () => {
        const paramsFor = (item: Monster, hintUsed: boolean, isCorrect: boolean): DailyWarmupAnswerParams => ({
            isCorrect,
            selectedAnswer: isCorrect ? item.options[item.correct_index] : item.options.find((_option, index) => index !== item.correct_index) ?? 'a wrong answer',
            hintUsed,
            responseTimeMs: 4200
        });
        const violations: string[] = [];
        const delayedEarners = new Set<string>();
        let answers = 0;

        ALL_MONSTERS.forEach((item) => {
            for (const hintUsed of [false, true]) {
                for (const isCorrect of [true, false]) {
                    answers += 1;
                    const params = paramsFor(item, hintUsed, isCorrect);
                    const event = buildDailyWarmupAnswerEvent(item, params);
                    const mastery = buildDailyWarmupMasteryUpdate(item, params);
                    const label = `${item.packItemId}:${hintUsed ? 'hinted' : 'unhinted'}:${isCorrect ? 'correct' : 'wrong'}`;
                    if (event.source !== 'daily' || event.mode !== 'choice' || event.hintUsed !== hintUsed || event.result !== (isCorrect ? 'correct' : 'wrong')) violations.push(`${label}: the event misdescribes the answer`);
                    if (event.learningObjectiveId !== item.learningObjectiveId || event.itemFamilyId !== item.itemFamilyId || event.contextId !== item.contextId || event.assessmentRole !== item.assessmentRole) violations.push(`${label}: the item identity drifted`);
                    const expected = hintUsed ? 'supported' : item.assessmentRole === 'delayed-probe' ? 'delayed-independent' : item.assessmentRole === 'transfer' ? 'transfer-independent' : 'independent';
                    if (event.evidenceStrength !== expected) violations.push(`${label}: ${event.evidenceStrength}, expected ${expected}`);
                    if (item.assessmentRole !== 'delayed-probe' && event.evidenceStrength === 'delayed-independent') violations.push(`${label}: a ${item.assessmentRole} item earned delayed-independent`);
                    if (event.evidenceStrength === 'delayed-independent') {
                        delayedEarners.add(item.packItemId);
                        if (item.assessmentRole !== 'delayed-probe' || hintUsed || !V3_REVIEWED_STATUSES.has(item.reviewerStatus ?? '')) violations.push(`${label}: delayed-independent without an unhinted, reviewed Memory Echo`);
                    }
                    if (mastery && (mastery.evidenceStrength !== event.evidenceStrength || mastery.hintUsed !== hintUsed || mastery.objectiveId !== item.learningObjectiveId)) violations.push(`${label}: the mastery update disagrees with the event`);
                    if ('correctAnswer' in event || 'options' in event || 'explanation' in event || 'correct_index' in event) violations.push(`${label}: answer-key data rides on the event`);
                }
            }
        });

        expect(answers).toBe(124 * 4);
        // Exactly the twenty-four reviewed Memory Echo items ever earn delayed-independent, and only unhinted.
        expect([...delayedEarners].sort()).toEqual(PROBE_MONSTERS.map((monster) => monster.packItemId).sort());
        expectNoViolations(violations);
    });

    test('a forged probe label, a scaffold, a repair flag, or a missing review never inflates a warm-up answer, and the clock never feeds evidence or score', () => {
        const probe = PROBE_MONSTERS[0];
        const practice = PRACTICE_MONSTERS[0];
        const transfer = TRANSFER_MONSTERS[0];
        const correct = (item: Monster, hintUsed = false, responseTimeMs = 4200): DailyWarmupAnswerParams => ({ isCorrect: true, selectedAnswer: item.options[item.correct_index], hintUsed, responseTimeMs });
        const strength = (item: Monster, params: DailyWarmupAnswerParams): string => buildDailyWarmupAnswerEvent(item, params).evidenceStrength as string;

        // A practice or transfer item with a probe stage stamped on it keeps its own role: never delayed-independent.
        expect(strength({ ...practice, probeStage: 'day-7', probeScheduledFor: LEARNED_AT }, correct(practice))).toBe('independent');
        expect(strength({ ...transfer, probeStage: 'day-1' }, correct(transfer))).toBe('transfer-independent');
        // A scaffolded or repair-flagged echo is supported, not independent recall.
        expect(strength({ ...probe, supportLevel: 2 }, correct(probe))).toBe('supported');
        expect(strength({ ...probe, supportLevel: 3 }, correct(probe))).toBe('supported');
        expect(strength({ ...probe, isImmediateRepair: true }, correct(probe))).toBe('supported');
        // An unreviewed or rejected echo is no-credit on the event and on the mastery update alike, so neither ledger can count it.
        for (const reviewerStatus of ['unreviewed', 'rejected'] as const) {
            const forged: Monster = { ...probe, reviewerStatus };
            expect(strength(forged, correct(forged))).toBe('no-credit');
            expect(buildDailyWarmupMasteryUpdate(forged, correct(forged))).toEqual(expect.objectContaining({ evidenceStrength: 'no-credit' }));
        }
        // Untimed: the clock never changes a strength, a mastery update, or the summary score.
        for (const responseTimeMs of [0, 250, 4_200, 60_000, 1_800_000]) {
            expect(strength(probe, correct(probe, false, responseTimeMs))).toBe('delayed-independent');
            expect(strength(practice, correct(practice, false, responseTimeMs))).toBe('independent');
            expect(buildDailyWarmupMasteryUpdate(probe, correct(probe, false, responseTimeMs))).toEqual(expect.objectContaining({ evidenceStrength: 'delayed-independent', latencyMs: responseTimeMs }));
        }
        const summaryFor = (responseTimeMs: number) => summarizeDailyWarmupAnswers([
            { item: probe, isCorrect: true, hintUsed: false, responseTimeMs, evidenceStrength: 'delayed-independent' },
            { item: practice, isCorrect: true, hintUsed: false, responseTimeMs, evidenceStrength: 'independent' }
        ]);
        expect(summaryFor(100)).toEqual(summaryFor(1_200_000));
        expect(summaryFor(100).score).toBe(24);
        expect(summaryFor(100).memoryEchoCorrect).toBe(1);
        expect(summarizeDailyWarmupAnswers([{ item: probe, isCorrect: true, hintUsed: true, responseTimeMs: 1, evidenceStrength: 'supported' }]).memoryEchoCorrect).toBe(0);
    });
});

// --- I. V3 Gremlin Casebook Option Integrity Constitution ------------------------

describe('Pedagogy & Safety Constitution · I. V3 Gremlin Casebook option integrity & 6-Gremlin coverage', () => {
    /** Fields no Counter-Attack practice item may carry: they belong to measurement or to a learning run. */
    const NEVER_ON_PRACTICE = ['probeStage', 'probeScheduledFor', 'evidenceStrength', 'isTwinRepairCheck', 'isImmediateRepair', 'learningRunId', 'isBoss'] as const;

    test('every one of the six Gremlins gets a deterministic zero-AI Counter-Attack session of reviewed practice-only library items: no duplicate stem or context, no measurement-role leakage, no placeholder, with no pack and with each chapter active', () => {
        expect(GREMLINS.map((gremlin) => gremlin.id)).toEqual(['clock-thief', 'echo-skip', 'signpost', 'mirror-trick', 'fog-clue', 'word-swap']);
        expect(GREMLIN_PRACTICE_ITEM_LIMIT).toBe(3);
        const violations: string[] = [];
        const activePacks: Array<ReviewedUnitPack | null> = [null, ...PACKS];
        let sessions = 0;

        GREMLINS.forEach((gremlin) => activePacks.forEach((activePack) => {
            sessions += 1;
            const label = `${gremlin.id}${activePack ? ` @ ${activePack.packId}` : ' (no pack)'}`;
            const launch = buildGremlinCounterAttackLaunch(gremlin.id, { activePack });
            if (launch.gremlin !== gremlin) violations.push(`${label}: wrong Gremlin`);
            if (launch.monsters.length === 0 || launch.monsters.length > GREMLIN_PRACTICE_ITEM_LIMIT) violations.push(`${label}: ${launch.monsters.length} items`);
            if (launch.fallbackCount !== 0) violations.push(`${label}: ${launch.fallbackCount} controlled-pool items`);
            if (launch.packIds.length !== new Set(launch.packIds).size) violations.push(`${label}: a chapter was drawn twice`);
            if (activePack && launch.packIds[0] !== activePack.packId) violations.push(`${label}: the active chapter was not searched first`);
            if (launch.packIds.some((packId) => !PACKS.some((pack) => pack.packId === packId))) violations.push(`${label}: an unknown chapter was drawn`);
            if (launch.context !== `Casebook Counter-Attack: ${gremlin.name}`) violations.push(`${label}: the banner is not static Gremlin copy`);
            if (JSON.stringify(launch) !== JSON.stringify(buildGremlinCounterAttackLaunch(gremlin.id, { activePack }))) violations.push(`${label}: not deterministic`);
            if (/sk-|apiKey|SENTINEL|@/.test(JSON.stringify(launch))) violations.push(`${label}: the session carries a credential or an address`);
            const stems = launch.monsters.map((monster) => normalizeOption(monster.question));
            const contexts = launch.monsters.map((monster) => monster.contextId ?? '');
            const ids = launch.monsters.map((monster) => monster.id);
            if (new Set(stems).size !== stems.length) violations.push(`${label}: a stem repeats`);
            if (new Set(contexts).size !== contexts.length) violations.push(`${label}: a context repeats`);
            if (new Set(ids).size !== ids.length) violations.push(`${label}: a monster repeats`);

            launch.monsters.forEach((monster) => {
                const packItemId = (monster as UnitPackMonster).packItemId ?? '';
                const authored = ALL_MONSTERS.find((item) => item.packItemId === packItemId && item.id === monster.id);
                if (!authored) {
                    violations.push(`${label}: ${packItemId || monster.id} is not a library item`);
                    return;
                }
                if (monster.assessmentRole !== 'practice' || monster.attemptKind !== 'practice') violations.push(`${label}: ${packItemId} is ${monster.assessmentRole}/${monster.attemptKind}`);
                if (!V3_REVIEWED_STATUSES.has(monster.reviewerStatus ?? '')) violations.push(`${label}: ${packItemId} is not reviewed`);
                if (!gremlin.objectiveIds.includes(monster.learningObjectiveId as LearningObjectiveId)) violations.push(`${label}: ${packItemId} is outside the Gremlin's objectives`);
                if (monster.transferDistance !== 'same-context') violations.push(`${label}: ${packItemId} carries a transfer distance`);
                NEVER_ON_PRACTICE.forEach((field) => {
                    if (monster[field] !== undefined) violations.push(`${label}: ${packItemId} carries ${field}`);
                });
                if (monster.options.length < 2 || monster.options[monster.correct_index] !== monster.correctAnswer) violations.push(`${label}: ${packItemId} has a broken option set`);
                if (monster.options.some((option) => PLACEHOLDER_OPTION.test(option) || isPlaceholderOption(option) || !option.trim())) violations.push(`${label}: ${packItemId} carries a placeholder or blank option`);
                if (new Set(monster.options.map(normalizeOption)).size !== monster.options.length) violations.push(`${label}: ${packItemId} has duplicate options`);
                if (GRAMMAR_FORM_OBJECTIVE_IDS.includes(monster.learningObjectiveId) && questionStemLeaksAnswer(monster.question, monster.correctAnswer)) violations.push(`${label}: ${packItemId} stem prints the answer`);
                // The session serves the reviewed page exactly: no re-authored stem, option set, or key.
                if (monster.question !== authored.question || monster.options.join('|') !== authored.options.join('|') || monster.correctAnswer !== authored.correctAnswer) violations.push(`${label}: ${packItemId} drifted from the reviewed page`);
            });
        }));

        expect(sessions).toBe(6 * 7);
        expectNoViolations(violations);
    });

    const record = (overrides: Partial<MistakeRecord> = {}): MistakeRecord => ({
        id: 1,
        questionId: 101,
        questionText: 'Synthetic stem that matches no reviewed item.',
        wrongAnswer: 'visit',
        correctAnswer: 'visited',
        explanation: 'Yesterday signals the past.',
        timestamp: 1_000,
        ...overrides
    });

    /** Whitespace-collapsed text, the same normalisation the Casebook applies to a record's free-text fields. */
    const cleanRecordText = (value: unknown): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');

    /**
     * Every structural promise a Casebook review monster makes, checked against the record it was rebuilt from:
     * a borrowed reviewed item is that authored page with its measurement metadata stripped; a monster built from
     * the record is a real choice (two or more authentic options, never a placeholder in any form) or a free recall of
     * the record's own answer verbatim (the builder invents nothing, and a placeholder answer is no answer). Nothing
     * is ever `/^Option \d+$/`.
     */
    function auditReviewMonster(monster: Monster | null, sample: MistakeRecord, label: string, violations: string[]): void {
        if (!monster) return;
        // Never a placeholder, in any legacy spelling, as a distractor or as a free-recall target.
        if (monster.options.some((option) => PLACEHOLDER_OPTION.test(option) || isPlaceholderOption(option))) violations.push(`${label}: placeholder option in ${JSON.stringify(monster.options)}`);
        if (monster.options.some((option) => !option.trim())) violations.push(`${label}: blank option in ${JSON.stringify(monster.options)}`);
        if (new Set(monster.options.map(normalizeOption)).size !== monster.options.length) violations.push(`${label}: duplicate options`);
        if (monster.correct_index < 0 || monster.correct_index >= monster.options.length || monster.options[monster.correct_index] !== monster.correctAnswer) violations.push(`${label}: broken key`);
        if (!monster.question.trim()) violations.push(`${label}: empty stem`);
        // A Casebook replay is review: measurement-only metadata never survives the rebuild.
        if (monster.assessmentRole !== undefined || monster.probeStage !== undefined || monster.transferDistance !== undefined || monster.attemptKind !== undefined || monster.evidenceStrength !== undefined || monster.probeScheduledFor !== undefined) {
            violations.push(`${label}: measurement metadata survived`);
        }

        const authored = findReviewedStarterItems(sample.questionText).map((entry) => entry.monster).find((entry) => entry.id === monster.id);
        if (authored) {
            // Borrowed reviewed item: the authored page exactly (an authored `typing` word bank keeps its four options).
            if (monster.questionMode !== authored.questionMode || monster.question !== authored.question || monster.options.join('|') !== authored.options.join('|') || monster.correctAnswer !== authored.correctAnswer) {
                violations.push(`${label}: drifted from the reviewed page it borrowed`);
            }
            return;
        }
        if (monster.questionMode === 'choice') {
            if (monster.options.length < 2) violations.push(`${label}: a choice with ${monster.options.length} options`);
            if (normalizeOption(monster.correctAnswer) !== normalizeOption(cleanRecordText(sample.correctAnswer)) && !(sample.revengeQuestion && normalizeOption(monster.correctAnswer) === normalizeOption(sample.revengeQuestion.options[sample.revengeQuestion.correct_index]))) {
                violations.push(`${label}: the key points at an answer neither the record nor its revenge question gave`);
            }
            return;
        }
        if (monster.questionMode !== 'typing' || monster.options.length !== 1) {
            violations.push(`${label}: a record-built item that is neither a real choice nor a free recall (${monster.questionMode}, ${monster.options.length} options)`);
            return;
        }
        // Free recall: the lone option is the record's own answer, copied verbatim (a placeholder answer never gets this far).
        if (monster.options[0] !== cleanRecordText(sample.correctAnswer)) violations.push(`${label}: free recall of an answer the record never gave`);
    }

    test('buildSafeReviewMonsterFromMistake never emits an "Option N" placeholder: the corruption shapes, every reviewed stem with placeholders injected, and a 500-record seeded fuzz', () => {
        const violations: string[] = [];
        const shapes: ReadonlyArray<[string, MistakeRecord]> = [
            ['missing options', record({ options: undefined })],
            ['empty options', record({ options: [] })],
            ['single option', record({ options: ['visited'] })],
            ['single placeholder', record({ options: ['Option 1'], correctIndex: 0 })],
            ['placeholders injected into legacy options', record({ options: ['visited', 'Option 1', 'Option 2', 'Option 3'], correctIndex: 0 })],
            ['nothing but placeholders', record({ options: ['Option 1', 'Option 2', 'Option 3', 'Option 4'], correctIndex: 2 })],
            ['missing revenge question', record({ options: ['Option 1', 'Option 2'], correctIndex: 0 })],
            ['revenge question of placeholders', record({ options: ['Option 1', 'Option 2'], revengeQuestion: { question: 'Pick one.', options: ['Option 1', 'Option 2', 'Choice 3'], correct_index: 1 } })],
            ['revenge question without options', record({ revengeQuestion: { question: 'Pick one.', options: [], correct_index: 0 } })],
            ['options without the answer', record({ options: ['went', 'saw', 'came'], correctAnswer: 'visited' })],
            ['wrong legacy key', record({ options: ['Option 1', 'visited', 'went'], correctIndex: 2 })]
        ];
        shapes.forEach(([shape, sample]) => {
            const monster = buildSafeReviewMonsterFromMistake(sample, '');
            auditReviewMonster(monster, sample, shape, violations);
            if (buildSafeReviewMonsterFromMistake(sample, '')?.id !== monster?.id) violations.push(`${shape}: not deterministic`);
            if (monster && JSON.stringify(monster).match(/\bOption\s+\d/i)) violations.push(`${shape}: "Option N" text survived somewhere`);
        });
        // Legacy padding is dropped and the real answer survives as free recall; two authentic options keep a real choice.
        expect(must(buildSafeReviewMonsterFromMistake(shapes[4][1], ''), 'injected record')).toEqual(expect.objectContaining({ questionMode: 'typing', options: ['visited'], correctAnswer: 'visited', correct_index: 0 }));
        expect(must(buildSafeReviewMonsterFromMistake(shapes[10][1], ''), 'wrong key record')).toEqual(expect.objectContaining({ questionMode: 'choice', options: ['visited', 'went'], correctAnswer: 'visited', correct_index: 0 }));
        expect(must(buildSafeReviewMonsterFromMistake(shapes[0][1], ''), 'missing options record')).toEqual(expect.objectContaining({ questionMode: 'typing', options: ['visited'] }));

        // Every reviewed stem in the library, with legacy placeholders injected and no revenge question: the learner gets authored options back, never the padding.
        ALL_MONSTERS.forEach((item) => {
            const sample = record({ questionText: item.question, correctAnswer: item.correctAnswer, options: ['Option 1', 'Option 2', 'Option 3', 'Option 4'], correctIndex: 0 });
            const monster = must(buildSafeReviewMonsterFromMistake(sample, ''), item.packItemId);
            auditReviewMonster(monster, sample, item.packItemId, violations);
            const candidates = findReviewedStarterItems(item.question).map((entry) => entry.monster);
            if (!candidates.some((candidate) => candidate.options.join('|') === monster.options.join('|') && candidate.correctAnswer === monster.correctAnswer)) violations.push(`${item.packItemId}: the options are not the reviewed ones`);
            if (monster.options.join('|') !== item.options.join('|') || monster.questionMode !== item.questionMode) violations.push(`${item.packItemId}: the record answer did not select its own reviewed item`);
        });

        // Seeded fuzz: 500 corrupted legacy records assembled from junk, real, blank, and duplicate options.
        const random = seededRandom(20_261_202);
        const OPTION_POOL = ['visited', 'visit', 'visits', 'VISITED', 'Option 1', 'option 2', 'Choice 3', 'Answer-4', 'Option 10', 'Option-1', '', '  ', 'waters', 'the glass key', 'x'];
        const TYPES = ['grammar', 'vocab', 'reading', undefined] as const;
        const pick = <T>(pool: readonly T[]): T => pool[Math.floor(random() * pool.length)];
        for (let index = 0; index < 500; index += 1) {
            const optionCount = Math.floor(random() * 7) - 1;
            const sample = record({
                questionText: random() < 0.3 ? pick(ALL_MONSTERS).question : `Synthetic fuzz stem ${index}, matching nothing reviewed.`,
                wrongAnswer: pick(OPTION_POOL),
                correctAnswer: random() < 0.85 ? 'visited' : pick(OPTION_POOL),
                options: optionCount < 0 ? undefined : Array.from({ length: optionCount }, () => pick(OPTION_POOL)),
                correctIndex: Math.floor(random() * 8) - 1,
                type: pick(TYPES),
                revengeQuestion: random() < 0.25
                    ? { question: random() < 0.1 ? '' : `Synthetic fuzz revenge ${index}.`, options: Array.from({ length: Math.floor(random() * 5) }, () => pick(OPTION_POOL)), correct_index: Math.floor(random() * 6) - 1 }
                    : undefined
            });
            const monster = buildSafeReviewMonsterFromMistake(sample, '');
            auditReviewMonster(monster, sample, `fuzz ${index}`, violations);
            if (monster && JSON.stringify(monster).match(/\bOption\s+\d/i)) violations.push(`fuzz ${index}: "Option N" text survived somewhere`);
            if (buildSafeReviewMonsterFromMistake(sample, '')?.id !== monster?.id) violations.push(`fuzz ${index}: not deterministic`);
        }

        expectNoViolations(violations);
    });
});

// --- J. V3 Read-Along Sentence Integrity Constitution ---------------------------

describe('Pedagogy & Safety Constitution · J. V3 Read-Along sentence integrity (6 chapters × 5 pages)', () => {
    test('every one of the 30 pages splits into two or more trimmed sentences that reproduce the paragraph word for word, with every highlight word landing whole inside one sentence', () => {
        const violations: string[] = [];
        const normalizeProse = (text: string): string => text.toLowerCase().replace(/\s+/g, ' ').trim();
        let pages = 0;
        let sentences = 0;
        let highlights = 0;

        STORY_CHAPTERS.forEach((chapter) => chapter.pages.forEach((page) => {
            pages += 1;
            const label = `${chapter.packId} · page ${page.pageNumber}`;
            const parts = splitStorySentences(page.paragraph);
            sentences += parts.length;
            if (parts.length < 2) violations.push(`${label}: ${parts.length} sentences`);
            parts.forEach((sentence, index) => {
                if (!sentence.trim() || sentence !== sentence.trim()) violations.push(`${label}: sentence ${index + 1} is empty or untrimmed`);
                if (!/[.!?]["'”’)\]]*$/.test(sentence)) violations.push(`${label}: sentence ${index + 1} does not end at terminal punctuation`);
            });
            if (parts.join(' ') !== page.paragraph) violations.push(`${label}: the sentences do not reproduce the paragraph`);
            if (normalizeProse(parts.join(' ')) !== normalizeProse(page.paragraph)) violations.push(`${label}: the normalised text drifted`);
            const words = page.paragraph.trim().split(/\s+/);
            if (parts.flatMap((sentence) => sentence.split(/\s+/)).join('\u0000') !== words.join('\u0000')) violations.push(`${label}: a word was dropped or duplicated`);
            if (parts[0] !== page.paragraph.slice(0, parts[0].length)) violations.push(`${label}: the first sentence does not open the page`);

            // Highlights: every practised word or phrase lands whole inside a single sentence (never cut in two), keeps its
            // occurrence count, and underlining sentence by sentence underlines exactly what the whole page underlines.
            const pattern = must(buildHighlightPattern(page.highlightWords), `${label} highlight pattern`);
            const wholeMatches = page.paragraph.match(pattern)?.length ?? 0;
            const perSentence = parts.reduce((sum, sentence) => sum + (sentence.match(pattern)?.length ?? 0), 0);
            if (wholeMatches === 0) violations.push(`${label}: nothing to underline`);
            if (perSentence !== wholeMatches) violations.push(`${label}: per-sentence underlining (${perSentence}) differs from the whole page (${wholeMatches})`);
            page.highlightWords.forEach((word) => {
                highlights += 1;
                if (!parts.some((sentence) => sentence.includes(word))) violations.push(`${label}: "${word}" is lost or split across sentences`);
                if (page.paragraph.split(word).length !== parts.join(' ').split(word).length) violations.push(`${label}: "${word}" occurrences changed`);
            });
        }));

        expect(pages).toBe(30);
        expect(sentences).toBeGreaterThanOrEqual(60);
        expect(highlights).toBeGreaterThan(0);
        expectNoViolations(violations);
    });

    test('the read-along offers exactly the engine pace and one calm Slow Story pace', () => {
        expect(STORY_READ_SPEEDS).toEqual({ normal: 1, slow: 0.75 });
    });
});

// --- K. V3 8-Key Anonymous Receipt Allowlist Constitution -----------------------

describe('Pedagogy & Safety Constitution · K. V3 8-key anonymous classroom receipt allowlist', () => {
    const NOW = new Date(2026, 11, 2, 10, 0, 0, 0).getTime(); // 2026-12-02 local
    /** The eight top-level keys in the builder's own insertion order. Nothing else may ever appear. */
    const V3_RECEIPT_KEYS = ['format', 'version', 'packId', 'dateBucket', 'totalAttempts', 'hintUsedCount', 'objectives', 'causeTagCounts'];
    /** Event field names that must never surface as a key on the receipt. */
    const V3_EVENT_FIELDS = [
        'strategyUsed', 'isTwinRepairCheck', 'probeStage', 'probeScheduledFor', 'transferDistance', 'learningRunId', 'learningRunNodeId', 'learningRunEncounterType',
        'learningRunStrategyId', 'studentName', 'guardianEmail', 'childName', 'apiKey', 'skillTag', 'sourceContextSpan', 'itemFamilyId', 'contextId', 'equivalenceGroup',
        'questionHash', 'questionId', 'timestamp', 'source', 'options', 'explanation', 'correctAnswer'
    ];
    const RICH_ITEMS = [
        FIXTURES[0].monsters.find((monster) => monster.packItemId === 'past-went-spot-fix')!,
        PROBE_MONSTERS.find((monster) => monster.probeStage === 'day-7')!,
        TRANSFER_MONSTERS[0],
        FIXTURES[2].monsters.find((monster) => monster.assessmentRole === 'practice')!
    ];

    /** Rich V3 telemetry: a warm-up answer, a Memory Echo, a transfer, a strategy-assisted twin check, a hinted answer, and a miss, each polluted with identity, a credential, question text, and run metadata. */
    const richEvents = (): LearningEvent[] => {
        const [practice, probe, transfer, twin] = RICH_ITEMS;
        const built: LearningEvent[] = [
            answerEventFor(practice, NOW, { source: 'daily' }),
            answerEventFor(probe, NOW + 1, { source: 'srs' }),
            answerEventFor(transfer, NOW + 2, { source: 'battle' }),
            answerEventFor({ ...twin, isTwinRepairCheck: true }, NOW + 3, { source: 'battle', strategyUsed: 'time-lens', hintUsed: true }),
            answerEventFor(twin, NOW + 4, { source: 'daily', hintUsed: true }),
            answerEventFor(probe, NOW + 5, { source: 'daily', result: 'wrong', selectedOption: probe.options.find((_option, index) => index !== probe.correct_index)! })
        ];
        return built.map((event, index) => ({
            ...event,
            probeScheduledFor: index === 1 ? NOW - DAY_MS : event.probeScheduledFor,
            learningRunId: `${SENTINEL_CHILD_NAME}-run`,
            learningRunNodeId: 'run_node',
            learningRunEncounterType: 'review',
            learningRunStrategyId: 'recall-compass',
            skillTag: `${SENTINEL_CHILD_NAME}:${event.skillTag}`,
            sourceContextSpan: `${SENTINEL_API_KEY} ${RICH_ITEMS[index % RICH_ITEMS.length].question}`,
            causeTag: index === 5 ? 'tense_confusion' : SENTINEL_CHILD_NAME,
            studentName: SENTINEL_CHILD_NAME,
            guardianEmail: SENTINEL_GUARDIAN_EMAIL,
            apiKey: SENTINEL_API_KEY
        } as unknown as LearningEvent));
    };

    test('fed rich V3 events, the receipt emits exactly its eight allowlisted keys and never a name, an email, a question, an explanation, a run id, a V3 field, or a raw timestamp', () => {
        const events = richEvents();
        // The input really is V3-shaped, so the clause is not vacuous.
        expect(events.some((event) => event.source === 'daily')).toBe(true);
        expect(events.some((event) => event.source === 'srs' && event.assessmentRole === 'delayed-probe' && event.probeStage === 'day-7' && event.probeScheduledFor === NOW - DAY_MS)).toBe(true);
        expect(events.some((event) => event.assessmentRole === 'transfer' && event.transferDistance !== 'same-context')).toBe(true);
        expect(events.some((event) => event.strategyUsed === 'time-lens' && event.isTwinRepairCheck === true)).toBe(true);
        expect(events.some((event) => event.result === 'wrong' && event.causeTag === 'tense_confusion')).toBe(true);
        expect(events.every((event) => (event as unknown as Record<string, unknown>).studentName === SENTINEL_CHILD_NAME)).toBe(true);

        const receipt = buildClassroomReceipt({ events, packId: FIXTURES[0].pack.packId, now: NOW });
        expect(Object.keys(receipt)).toEqual(V3_RECEIPT_KEYS);
        expect(Object.keys(receipt).sort()).toEqual([...RECEIPT_ALLOWLIST]);
        expect(RECEIPT_ALLOWLIST).toHaveLength(8);
        const serialized = [JSON.stringify(receipt), serializeClassroomReceipt(receipt), JSON.stringify(validateClassroomReceipt(JSON.parse(serializeClassroomReceipt(receipt))))].join('');

        // No ninth key and no V3 event field as a key ...
        V3_EVENT_FIELDS.forEach((field) => expect(serialized).not.toContain(`"${field}"`));
        // ... no identity, credential, address, tool id, or twin label ...
        [SENTINEL_CHILD_NAME, SENTINEL_API_KEY, SENTINEL_GUARDIAN_EMAIL, '@', 'example', 'sk-', 'time-lens', 'recall-compass', 'Twin', 'run_node'].forEach((token) => {
            expect(serialized).not.toContain(token);
        });
        // ... and no question text, explanation, skill tag, or raw timestamp.
        RICH_ITEMS.forEach((item) => {
            expect(item.question.length).toBeGreaterThan(20);
            expect(serialized).not.toContain(item.question.slice(0, 20));
            expect(serialized).not.toContain(item.explanation.slice(0, 20));
            expect(serialized).not.toContain(item.skillTag);
        });
        events.forEach((event) => expect(serialized).not.toContain(String(event.timestamp)));

        // Aggregate truth survives: every qualifying answer of the day counts once, hints once, strength by bucket, canonical cause tags only.
        expect(receipt).toEqual(expect.objectContaining({
            format: 'word-quest-classroom-receipt',
            version: 1,
            packId: FIXTURES[0].pack.packId,
            dateBucket: '2026-12-02',
            totalAttempts: 6,
            hintUsedCount: 2,
            causeTagCounts: { tense_confusion: 1 }
        }));
        Object.values(receipt.objectives).forEach((counts) => expect(Object.keys(counts).sort()).toEqual([...RECEIPT_COUNT_KEYS]));
        expect(Object.keys(receipt.objectives)).toEqual(LEARNING_OBJECTIVES.map((objective) => objective.objectiveId));
        const totals = Object.values(receipt.objectives).reduce(
            (sum, counts) => ({ supported: sum.supported + counts.supported, independent: sum.independent + counts.independent, delayed: sum.delayed + counts.delayed, transfer: sum.transfer + counts.transfer, correct: sum.correct + counts.correct, total: sum.total + counts.total }),
            { supported: 0, independent: 0, delayed: 0, transfer: 0, correct: 0, total: 0 }
        );
        expect(totals).toEqual({ supported: 2, independent: 1, delayed: 2, transfer: 1, correct: 5, total: 6 });

        // The validator refuses any ninth key, V3-shaped or not, and the receipt round-trips through its own serialisation.
        [...V3_EVENT_FIELDS, SENTINEL_CHILD_NAME].forEach((key) => expect(validateClassroomReceipt({ ...receipt, [key]: 'x' })).toBeUndefined());
        expect(parseClassroomReceiptJson(serializeClassroomReceipt(receipt)).receipt).toEqual(receipt);
    });

    test('a receipt built from every library item answered through every V3 source still has exactly eight keys and counts each answer once', () => {
        const events = ALL_MONSTERS.flatMap((monster, index) => [
            answerEventFor(monster, NOW + index * 2, { source: 'daily' }),
            answerEventFor(monster, NOW + index * 2 + 1, { source: 'srs', hintUsed: true, strategyUsed: LINGUISTIC_STRATEGY_IDS[index % LINGUISTIC_STRATEGY_IDS.length] })
        ]);
        expect(events).toHaveLength(248);
        const receipt = buildClassroomReceipt({ events, now: NOW });
        expect(Object.keys(receipt)).toEqual(V3_RECEIPT_KEYS);
        expect(receipt.totalAttempts).toBe(248);
        expect(receipt.hintUsedCount).toBe(124);
        const serialized = serializeClassroomReceipt(receipt);
        V3_EVENT_FIELDS.forEach((field) => expect(serialized).not.toContain(`"${field}"`));
        ALL_MONSTERS.forEach((monster) => {
            expect(serialized).not.toContain(monster.question.slice(0, 20));
            expect(serialized).not.toContain(monster.explanation.slice(0, 20));
        });
        events.forEach((event) => expect(serialized).not.toContain(String(event.timestamp)));
        const totals = Object.values(receipt.objectives).reduce((sum, counts) => sum + counts.total, 0);
        expect(totals).toBe(248);
    });
});

// --- Ledger ---------------------------------------------------------------------

describe('Pedagogy & Safety Constitution · ledger (the matrix is exhaustive)', () => {
    test('pins the dimensions every block above iterated', () => {
        const mechanics = ALL_MONSTERS.reduce<Record<string, number>>((counts, monster) => {
            const kind = monster.interactionPayload?.kind ?? 'standard';
            counts[kind] = (counts[kind] ?? 0) + 1;
            return counts;
        }, {});
        expect(mechanics).toEqual({ 'spot-fix': 28, 'evidence-highlight': 22, 'listen-first': 18, 'sentence-build': 17, standard: 39 });
        expect({
            packs: PACKS.length,
            items: ALL_MONSTERS.length,
            practice: PRACTICE_MONSTERS.length,
            delayedProbes: PROBE_MONSTERS.length,
            transfers: TRANSFER_MONSTERS.length,
            measurementItems: MEASUREMENT_ITEM_IDS.size,
            grammarFormItems: ALL_MONSTERS.filter((monster) => GRAMMAR_FORM_OBJECTIVE_IDS.includes(monster.learningObjectiveId)).length,
            coachedItems: ALL_MONSTERS.filter((monster) => monster.distractorFeedback).length,
            storyPages: STORY_CHAPTERS.reduce((sum, chapter) => sum + chapter.pages.length, 0),
            strategies: LINGUISTIC_STRATEGIES.length,
            languages: LANGUAGES.length,
            strategyCells: ALL_MONSTERS.length * LINGUISTIC_STRATEGIES.length * LANGUAGES.length
        }).toEqual({
            packs: 6,
            items: 124,
            practice: 85,
            delayedProbes: 24,
            transfers: 15,
            measurementItems: 39,
            grammarFormItems: 76,
            coachedItems: 124,
            storyPages: 30,
            strategies: 4,
            languages: 2,
            strategyCells: 992
        });
    });

    test('pins the dimensions every V3 block above iterated', () => {
        expect({
            canonicalObjectives: LEARNING_OBJECTIVES.length,
            measurementSlots: MEASUREMENT_SLOTS.length,
            offlineGoldSealSlots: MEASUREMENT_SLOT_TOTAL,
            practiceItemsWalkedToGold: PRACTICE_MONSTERS.length,
            objectivesAndStagesMutated: LEARNING_OBJECTIVES.length * 2,
            warmupDaysSampled: 365,
            warmupScenariosPerDay: 2,
            warmupItemsPerQueue: DAILY_WARMUP_QUESTION_COUNT,
            warmupEchoesPerQueue: DAILY_WARMUP_MAX_PROBES,
            warmupAnswerCells: ALL_MONSTERS.length * 4,
            gremlins: GREMLINS.length,
            counterAttackItemLimit: GREMLIN_PRACTICE_ITEM_LIMIT,
            counterAttackSessions: GREMLINS.length * (PACKS.length + 1),
            casebookFuzzRecords: 500,
            readAlongPages: STORY_CHAPTERS.reduce((sum, chapter) => sum + chapter.pages.length, 0),
            readAlongSpeeds: Object.keys(STORY_READ_SPEEDS).length,
            receiptKeys: RECEIPT_ALLOWLIST.length
        }).toEqual({
            canonicalObjectives: 7,
            measurementSlots: 4,
            offlineGoldSealSlots: 28,
            practiceItemsWalkedToGold: 85,
            objectivesAndStagesMutated: 14,
            warmupDaysSampled: 365,
            warmupScenariosPerDay: 2,
            warmupItemsPerQueue: 6,
            warmupEchoesPerQueue: 2,
            warmupAnswerCells: 496,
            gremlins: 6,
            counterAttackItemLimit: 3,
            counterAttackSessions: 42,
            casebookFuzzRecords: 500,
            readAlongPages: 30,
            readAlongSpeeds: 2,
            receiptKeys: 8
        });
    });
});
