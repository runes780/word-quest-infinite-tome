import {
    CLOUDBRIDGE_WEATHER_PACK,
    CLOUDBRIDGE_WEATHER_PACK_ID,
    CLOUDBRIDGE_WEATHER_PACK_JSON,
    FORGOTTEN_LETTERS_PACK,
    FORGOTTEN_LETTERS_PACK_ID,
    FORGOTTEN_LETTERS_PACK_JSON,
    LANTERN_MARKET_PACK,
    LANTERN_MARKET_PACK_ID,
    LANTERN_MARKET_PACK_JSON,
    MOONLIT_OBSERVATORY_PACK,
    MOONLIT_OBSERVATORY_PACK_ID,
    MOONLIT_OBSERVATORY_PACK_JSON,
    STARTER_UNIT_PACKS,
    STARTER_UNIT_PACK_ITEM_COUNT,
    WHISPERING_HARBOR_PACK,
    WHISPERING_HARBOR_PACK_ID,
    WHISPERING_HARBOR_PACK_JSON,
    cloudbridgeWeatherMonsters,
    forgottenLettersMonsters,
    getStarterPackMeta,
    getStarterUnitPack,
    lanternMarketMonsters,
    moonlitObservatoryMonsters,
    whisperingHarborMonsters
} from './starterUnitPacks';
import { GOLDEN_UNIT_PACK, GOLDEN_UNIT_PACK_ID, GOLDEN_UNIT_PACK_JSON } from './goldenUnitPack';
import { MAX_UNIT_PACK_JSON_CHARS, parseUnitPackJson, selectSessionItems, unitPackToMonsters, type ReviewedUnitPack, type UnitPackItem } from './unitPack';
import type { EvidenceHighlightPayload, ListenFirstPayload, SentenceBuildPayload, SpotFixPayload } from './questionInteractions';
import { GRAMMAR_FORM_OBJECTIVE_IDS, questionStemLeaksAnswer } from './controlledContentPack';
import { evaluateGeneratedQuestion } from './generatedContentEval';
import { lookupDistractorFeedback, MAX_DISTRACTOR_TIP_CHARS, sanitizeDistractorFeedback } from './distractorFeedback';
import { GREMLINS, gremlinForCauseTag, gremlinForObjective, isGremlinId } from './gremlins';
import { evidenceStrengthForAttempt } from './learningEvidenceContract';
import { LEARNING_OBJECTIVES } from './learningObjectives';
import { normalizeMissionMonsters } from './missionSanitizer';
import { getStoryChapterForPack, STORY_CHAPTERS } from './storyChapter';
import { validateLearningTaskContract } from './learningTaskContract';
import { availableStrategiesForQuestion } from './linguisticStrategies';
import { selectTwinRepairCandidate } from './twinRepair';
import { applyLearningMetadataForSource } from '@/store/modules/questionFlow';

const ALL_PACKS: readonly ReviewedUnitPack[] = STARTER_UNIT_PACKS.map((meta) => meta.pack);
const ALL_ITEMS: readonly UnitPackItem[] = ALL_PACKS.flatMap((pack) => pack.items);
const packItem = (pack: ReviewedUnitPack, id: string) => {
    const item = pack.items.find((entry) => entry.id === id);
    if (!item) throw new Error(`${pack.packId} item ${id} is missing`);
    return item;
};
const observatoryItem = (id: string) => packItem(MOONLIT_OBSERVATORY_PACK, id);
const harborItem = (id: string) => packItem(WHISPERING_HARBOR_PACK, id);
const lanternItem = (id: string) => packItem(LANTERN_MARKET_PACK, id);
const cloudbridgeItem = (id: string) => packItem(CLOUDBRIDGE_WEATHER_PACK, id);
const forgottenLettersItem = (id: string) => packItem(FORGOTTEN_LETTERS_PACK, id);
const monstersOf = (pack: ReviewedUnitPack) => unitPackToMonsters(pack);
const countByMechanic = (pack: ReviewedUnitPack, kind: string) => pack.items.filter((item) => item.interactionPayload?.kind === kind).length;
const practiceOf = (pack: ReviewedUnitPack) => pack.items.filter((item) => item.assessmentRole === 'practice');
const objectivesOf = (items: readonly UnitPackItem[]) => new Set(items.map((item) => item.learningObjectiveId));
const REGULAR_ED_WORD = /\b[A-Za-z]+ed\b/;

/** The session a learner gets from the Storybook Shelf / Golden button: `selectSessionItems(practice, 10)`. */
const defaultSession = (pack: ReviewedUnitPack) => selectSessionItems(practiceOf(pack), 10).map((item) => item.id);

// Author order is the session: one item per family, scarcest mechanic first. These pins are exactly what a
// ten-page chapter session serves (order included), and they are the reason the items interleave the way they do.
const OBSERVATORY_DEFAULT_SESSION = [
    'observatory-waters-spot-fix', 'observatory-infer-lantern-evidence', 'observatory-opens-listen', 'observatory-prep-at-build',
    'observatory-past-planted-listen', 'observatory-detail-fern-evidence', 'observatory-prep-in-build', 'observatory-prep-under-spot-fix',
    'observatory-vocab-dew-listen', 'observatory-pronoun-he-evidence'
];
const HARBOR_DEFAULT_SESSION = [
    'harbor-past-found-spot-fix', 'harbor-pronoun-she-evidence', 'harbor-vocab-faded-listen', 'harbor-past-took-build',
    'harbor-prep-at-spot-fix', 'harbor-detail-compass-evidence', 'harbor-present-checks-listen', 'harbor-past-gave-build',
    'harbor-infer-ferry-evidence', 'harbor-past-visited-listen'
];
const LANTERN_DEFAULT_SESSION = [
    'lantern-past-made-spot-fix', 'lantern-pronoun-she-evidence', 'lantern-vocab-dim-listen', 'lantern-present-lights-build',
    'lantern-past-wrote-spot-fix', 'lantern-prep-between-build', 'lantern-past-bought-listen', 'lantern-detail-bell-evidence',
    'lantern-past-came-listen', 'lantern-infer-coins-evidence'
];
/** Bridge Track (V4 / R05): the same one-item-per-family, scarcest-mechanic-first order, with three builders each. */
const CLOUDBRIDGE_DEFAULT_SESSION = [
    'cloudbridge-past-flew-spot-fix', 'cloudbridge-pronoun-she-evidence', 'cloudbridge-vocab-gust-listen', 'cloudbridge-present-records-build',
    'cloudbridge-past-knew-spot-fix', 'cloudbridge-prep-beside-build', 'cloudbridge-past-kept-listen', 'cloudbridge-detail-cracked-evidence',
    'cloudbridge-past-told-listen', 'cloudbridge-infer-stormglass-evidence'
];
const FORGOTTEN_DEFAULT_SESSION = [
    'archive-past-sent-spot-fix', 'archive-pronoun-they-evidence', 'archive-vocab-smudged-listen', 'archive-present-sorts-build',
    'archive-past-brought-spot-fix', 'archive-prep-behind-build', 'archive-detail-postmark-evidence', 'archive-present-wipes-listen',
    'archive-infer-missedtrain-evidence', 'archive-pronoun-it-evidence'
];

/** What one chapter is shaped like, so the shared integrity blocks below can pin every chapter exactly. */
interface ChapterShape {
    items: number;
    practice: number;
    measurement: number;
    /** `probeStage` of every delayed probe, sorted. */
    probeStages: string[];
    transfers: number;
    /** Practice items outside the default ten-page session (twin siblings and extra exposures). */
    leftovers: number;
    /** The fewest items any one of the four mechanics ships with in this chapter. */
    minPerMechanic: number;
    builders: number;
}
const OBSERVATORY_SHAPE: ChapterShape = { items: 18, practice: 14, measurement: 4, probeStages: ['day-1', 'day-7'], transfers: 2, leftovers: 4, minPerMechanic: 3, builders: 3 };
const HARBOR_SHAPE: ChapterShape = { items: 18, practice: 14, measurement: 4, probeStages: ['day-1', 'day-7'], transfers: 2, leftovers: 4, minPerMechanic: 3, builders: 3 };
/** Chapter 4 spends its twelve practice slots on four irregular verbs and seven objectives, so two mechanics ship twice. */
const LANTERN_SHAPE: ChapterShape = { items: 25, practice: 12, measurement: 13, probeStages: ['day-1', 'day-1', 'day-1', 'day-1', 'day-1', 'day-7', 'day-7', 'day-7', 'day-7'], transfers: 4, leftovers: 2, minPerMechanic: 2, builders: 2 };
/** Bridge chapters (V4 / R05): fourteen practice items with every mechanic at least three times, plus six reviewed measurement items. */
const CLOUDBRIDGE_SHAPE: ChapterShape = { items: 20, practice: 14, measurement: 6, probeStages: ['day-1', 'day-1', 'day-7', 'day-7'], transfers: 2, leftovers: 4, minPerMechanic: 3, builders: 3 };
const FORGOTTEN_LETTERS_SHAPE: ChapterShape = { items: 20, practice: 14, measurement: 6, probeStages: ['day-1', 'day-1', 'day-7', 'day-7'], transfers: 2, leftovers: 4, minPerMechanic: 3, builders: 3 };

const NEW_CHAPTERS: ReadonlyArray<{ pack: ReviewedUnitPack; packId: string; json: string; itemIds: Array<(id: string) => UnitPackItem>; monsters: () => ReturnType<typeof unitPackToMonsters>; session: string[] }> = [
    { pack: MOONLIT_OBSERVATORY_PACK, packId: MOONLIT_OBSERVATORY_PACK_ID, json: MOONLIT_OBSERVATORY_PACK_JSON, itemIds: [observatoryItem], monsters: moonlitObservatoryMonsters, session: OBSERVATORY_DEFAULT_SESSION },
    { pack: WHISPERING_HARBOR_PACK, packId: WHISPERING_HARBOR_PACK_ID, json: WHISPERING_HARBOR_PACK_JSON, itemIds: [harborItem], monsters: whisperingHarborMonsters, session: HARBOR_DEFAULT_SESSION },
    { pack: LANTERN_MARKET_PACK, packId: LANTERN_MARKET_PACK_ID, json: LANTERN_MARKET_PACK_JSON, itemIds: [lanternItem], monsters: lanternMarketMonsters, session: LANTERN_DEFAULT_SESSION },
    { pack: CLOUDBRIDGE_WEATHER_PACK, packId: CLOUDBRIDGE_WEATHER_PACK_ID, json: CLOUDBRIDGE_WEATHER_PACK_JSON, itemIds: [cloudbridgeItem], monsters: cloudbridgeWeatherMonsters, session: CLOUDBRIDGE_DEFAULT_SESSION },
    { pack: FORGOTTEN_LETTERS_PACK, packId: FORGOTTEN_LETTERS_PACK_ID, json: FORGOTTEN_LETTERS_PACK_JSON, itemIds: [forgottenLettersItem], monsters: forgottenLettersMonsters, session: FORGOTTEN_DEFAULT_SESSION }
];

const ALL_PACK_IDS = [GOLDEN_UNIT_PACK_ID, MOONLIT_OBSERVATORY_PACK_ID, WHISPERING_HARBOR_PACK_ID, LANTERN_MARKET_PACK_ID, CLOUDBRIDGE_WEATHER_PACK_ID, FORGOTTEN_LETTERS_PACK_ID];

describe('starter curriculum storybook packs · catalogue', () => {
    test('is a six-chapter, 124-item library on two tracks, ordered 1 → 6 with unique pack ids', () => {
        expect(STARTER_UNIT_PACKS.map((meta) => meta.chapterNumber)).toEqual([1, 2, 3, 4, 5, 6]);
        expect(STARTER_UNIT_PACKS.map((meta) => meta.pack.packId)).toEqual(ALL_PACK_IDS);
        expect(new Set(STARTER_UNIT_PACKS.map((meta) => meta.pack.packId)).size).toBe(6);
        expect(STARTER_UNIT_PACKS[0].pack).toBe(GOLDEN_UNIT_PACK);
        expect(STARTER_UNIT_PACKS[3].pack).toBe(LANTERN_MARKET_PACK);
        expect(STARTER_UNIT_PACKS[4].pack).toBe(CLOUDBRIDGE_WEATHER_PACK);
        expect(STARTER_UNIT_PACKS[5].pack).toBe(FORGOTTEN_LETTERS_PACK);
        expect(LANTERN_MARKET_PACK_ID).toBe('starter-lantern-market');
        expect(CLOUDBRIDGE_WEATHER_PACK_ID).toBe('starter-cloudbridge-weather');
        expect(FORGOTTEN_LETTERS_PACK_ID).toBe('starter-forgotten-letters');
        expect(STARTER_UNIT_PACK_ITEM_COUNT).toBe(124);
        expect(STARTER_UNIT_PACKS.map((meta) => meta.pack.items.length)).toEqual([23, 18, 18, 25, 20, 20]);
        expect(ALL_ITEMS).toHaveLength(124);
        // Chapters 1–4 are the Foundations Track, Chapters 5–6 the Bridge Track (V4 / R05).
        expect(STARTER_UNIT_PACKS.map((meta) => meta.track)).toEqual(['foundations', 'foundations', 'foundations', 'foundations', 'bridge', 'bridge']);
        expect(STARTER_UNIT_PACKS.map((meta) => meta.pack.gradeBand)).toEqual(['upper-primary', 'upper-primary', 'upper-primary', 'upper-primary', 'bridge', 'bridge']);
    });

    test('every chapter badge, short title, and focus summary is bilingual and matches its pack, track, and story chapter', () => {
        STARTER_UNIT_PACKS.forEach((meta) => {
            expect(meta.badge).toBe(`Chapter ${meta.chapterNumber}`);
            expect(meta.badgeZh).toBe(`第 ${meta.chapterNumber} 章`);
            expect(meta.focusSummary.trim()).toBe(meta.focusSummary);
            expect(meta.focusSummaryZh).toMatch(/[\u3400-\u9FFF]/);
            expect(meta.shortTitle.trim()).toBe(meta.shortTitle);
            expect(meta.shortTitleZh).toMatch(/[\u3400-\u9FFF]/);
            // The short title is the pack title before its colon, in both languages.
            expect(meta.pack.title.startsWith(`${meta.shortTitle}:`)).toBe(true);
            expect(meta.pack.titleZh?.startsWith(`${meta.shortTitleZh}：`)).toBe(true);
            // A chapter's grade band follows its track: upper-primary Foundations, lower-secondary Bridge.
            expect(meta.pack.gradeBand).toBe(meta.track === 'bridge' ? 'bridge' : 'upper-primary');
            // The story registry restores exactly the same chapters the catalogue launches, under the same names.
            const chapter = getStoryChapterForPack(meta.pack.packId);
            expect(chapter?.title).toBe(meta.shortTitle);
            expect(chapter?.titleZh).toBe(meta.shortTitleZh);
        });
        expect(STORY_CHAPTERS.map((chapter) => chapter.packId)).toEqual(STARTER_UNIT_PACKS.map((meta) => meta.pack.packId));
    });

    test('context ids and item ids are unique across all 124 items, not just inside each pack', () => {
        expect(new Set(ALL_ITEMS.map((item) => item.contextId)).size).toBe(124);
        expect(new Set(ALL_ITEMS.map((item) => item.id)).size).toBe(124);
        ALL_PACKS.forEach((pack) => {
            expect(new Set(pack.items.map((item) => item.contextId)).size).toBe(pack.items.length);
            expect(pack.items.every((item) => item.sourceContextSpan.trim().length > 0)).toBe(true);
            expect(pack.items.every((item) => item.itemFamilyId.trim().length > 0)).toBe(true);
            expect(pack.reviewerStatus).toBe('system-reviewed');
        });
    });

    test('looks a starter pack and its catalogue entry up by id and returns undefined for anything else', () => {
        STARTER_UNIT_PACKS.forEach((meta) => {
            expect(getStarterUnitPack(meta.pack.packId)).toBe(meta.pack);
            expect(getStarterPackMeta(meta.pack.packId)).toBe(meta);
        });
        ['teacher-pack', 'GOLDEN', `${GOLDEN_UNIT_PACK_ID} `, '', null, undefined].forEach((unknown) => {
            expect(getStarterUnitPack(unknown as string | null | undefined)).toBeUndefined();
            expect(getStarterPackMeta(unknown as string | null | undefined)).toBeUndefined();
        });
    });

    test('the five later chapters serialise to JSON that round-trips through the validator with zero warnings and zero quarantined items', () => {
        NEW_CHAPTERS.forEach(({ pack, json }) => {
            expect(json.length).toBeLessThan(MAX_UNIT_PACK_JSON_CHARS);
            const parsed = parseUnitPackJson(json);
            expect(parsed.valid).toBe(true);
            expect(parsed.errors).toEqual([]);
            expect(parsed.warnings).toEqual([]);
            expect(parsed.quarantined).toEqual([]);
            expect(parsed.pack).toEqual(pack);
            expect(JSON.stringify(parsed.pack)).not.toMatch(/SENTINEL|studentName|schoolId|apiKey|sk-|@/);
        });
        // Chapter 1 keeps the same guarantee through its own module.
        const golden = parseUnitPackJson(GOLDEN_UNIT_PACK_JSON);
        expect(golden.valid).toBe(true);
        expect(golden.warnings).toEqual([]);
        expect(golden.quarantined).toEqual([]);
    });
});

describe.each([
    ['Chapter 2 · Moonlit Botanical Observatory', MOONLIT_OBSERVATORY_PACK, OBSERVATORY_SHAPE],
    ['Chapter 3 · Harbor of Whispering Maps', WHISPERING_HARBOR_PACK, HARBOR_SHAPE],
    ['Chapter 4 · Lantern Market of Irregular Verbs', LANTERN_MARKET_PACK, LANTERN_SHAPE],
    ['Chapter 5 · Cloudbridge Weather Station', CLOUDBRIDGE_WEATHER_PACK, CLOUDBRIDGE_SHAPE],
    ['Chapter 6 · Archive of Forgotten Letters', FORGOTTEN_LETTERS_PACK, FORGOTTEN_LETTERS_SHAPE]
] as const)('%s · content integrity', (_label, pack, shape) => {
    test(`carries ${shape.items} synthetic items: ${shape.practice} mechanic practice items plus ${shape.measurement} reviewed measurement items across all seven objectives`, () => {
        expect(pack.items).toHaveLength(shape.items);
        const practice = practiceOf(pack);
        const measurement = pack.items.filter((entry) => entry.assessmentRole !== 'practice');
        expect(practice).toHaveLength(shape.practice);
        expect(measurement).toHaveLength(shape.measurement);
        // Every practice item is a mechanic item and every mechanic item is a practice item.
        expect(practice.every((entry) => entry.interactionPayload)).toBe(true);
        expect(pack.items.filter((entry) => entry.interactionPayload)).toHaveLength(shape.practice);
        expect(measurement.every((entry) => entry.interactionPayload === undefined)).toBe(true);
        practice.forEach((entry) => {
            expect(entry.supportLevel).toBe(1);
            expect(['system-reviewed', 'educator-approved', 'educator-edited']).toContain(entry.reviewerStatus);
        });
        const objectives = objectivesOf(pack.items);
        LEARNING_OBJECTIVES.forEach((objective) => expect(objectives.has(objective.objectiveId)).toBe(true));
    });

    test('ships every one of the four interactive mechanics (at least the chapter minimum), with construct-scoped skill tags', () => {
        (['evidence-highlight', 'spot-fix', 'sentence-build', 'listen-first'] as const).forEach((kind) => {
            expect(countByMechanic(pack, kind)).toBeGreaterThanOrEqual(shape.minPerMechanic);
        });
        pack.items.forEach((entry) => {
            // `construct:target`, e.g. `past_tense:irregular_took` or `preposition_time:at`.
            expect(entry.skillTag).toMatch(/^[a-z_]+:[a-z_]+$/);
        });
        // A probe re-measures its practice sibling's target under the same tag; everything else is its own target.
        const distinctTargets = new Set(pack.items.map((entry) => `${entry.skillTag}@${entry.contextId}`));
        expect(distinctTargets.size).toBe(pack.items.length);
        // Only a measurement item and its practice sibling (or a builder and its Spot & Fix sibling) share a tag.
        expect(new Set(pack.items.map((entry) => entry.skillTag)).size).toBeGreaterThanOrEqual(10);
    });

    test('every grammar-form stem withholds its answer and every hint avoids revealing it', () => {
        pack.items.forEach((entry) => {
            if (GRAMMAR_FORM_OBJECTIVE_IDS.includes(entry.learningObjectiveId)) {
                expect(questionStemLeaksAnswer(entry.question, entry.correctAnswer)).toBe(false);
            }
            if (entry.correctAnswer.length >= 4) {
                expect(entry.hint?.toLowerCase().includes(entry.correctAnswer.toLowerCase())).toBe(false);
            }
            expect(entry.hint?.trim().length).toBeGreaterThan(0);
            expect(entry.explanation.split(/\s+/).filter(Boolean).length).toBeGreaterThanOrEqual(4);
            // Reading and vocabulary items are grounded in the passage the learner reads.
            if (entry.type === 'reading' || entry.type === 'vocab') {
                expect(entry.question).toContain(entry.sourceContextSpan);
            }
            // A Spot & Fix never shows the real fix anywhere in its token line.
            if (entry.interactionPayload?.kind === 'spot-fix') {
                const payload = entry.interactionPayload as SpotFixPayload;
                expect(payload.tokens.join(' ')).not.toMatch(new RegExp(`(^|[^A-Za-z])${entry.correctAnswer}([^A-Za-z]|$)`, 'i'));
                expect(payload.tokens[payload.bugIndex]).not.toBe(entry.correctAnswer);
            }
        });
    });

    test('every item passes the generated-content safety evaluation and locks its reviewed objective through the task contract', () => {
        monstersOf(pack).forEach((monster) => {
            const result = evaluateGeneratedQuestion(monster, {});
            if (!result.automatedPass) {
                throw new Error(`${monster.packItemId} failed: ${JSON.stringify(result.axes)}`);
            }
            expect(result.qualityReport.rejectReasons).toEqual([]);
            expect(monster.learningTask).toBeTruthy();
            expect(validateLearningTaskContract(monster)).toEqual({ accepted: true, reasons: [] });
            const throughPipeline = applyLearningMetadataForSource(monster, 'battle');
            expect(throughPipeline.learningObjectiveId).toBe(monster.learningObjectiveId);
            expect(throughPipeline.objectiveClassificationStatus).toBe('canonical');
            expect(throughPipeline.interactionPayload).toEqual(monster.interactionPayload);
            expect(monster.contentPackId).toBe(pack.packId);
        });
    });

    test('practice items never earn delayed or transfer evidence; reviewed measurement items always do', () => {
        monstersOf(pack).forEach((monster) => {
            const strength = evidenceStrengthForAttempt({
                learningObjectiveId: monster.learningObjectiveId,
                objectiveClassificationStatus: monster.objectiveClassificationStatus,
                reviewerStatus: monster.reviewerStatus,
                assessmentRole: monster.assessmentRole,
                transferDistance: monster.transferDistance,
                supportLevel: monster.supportLevel,
                hintUsed: false
            });
            if (monster.assessmentRole === 'delayed-probe') expect(strength).toBe('delayed-independent');
            else if (monster.assessmentRole === 'transfer') expect(strength).toBe('transfer-independent');
            else expect(strength).toBe('independent');
        });
    });

    test('every practice stem stays self-contained on the text-only SRS re-serve path', () => {
        const mechanicInstructions = /^(One word is wrong|Put the word tiles|Listen first|Read the story\. Tap|Tap the sentence)/i;
        monstersOf(pack).filter((monster) => monster.assessmentRole === 'practice').forEach((monster) => {
            expect(monster.question).not.toMatch(mechanicInstructions);
            const [reServed] = normalizeMissionMonsters([{ ...monster, difficulty: 'medium', hint: monster.hint ?? 'Look for the clue word.', interactionPayload: undefined }]);
            expect(reServed).toBeTruthy();
            expect(reServed.question).toBe(monster.question);
            expect(reServed.options[reServed.correct_index]).toBe(monster.correctAnswer);
            expect(reServed.learningObjectiveId).toBe(monster.learningObjectiveId);
        });
    });

    test('gremlin tags resolve to registered Misconception Gremlins', () => {
        const gremlins = new Set<string>();
        pack.items.forEach((entry) => {
            if (entry.gremlinId) {
                expect(isGremlinId(entry.gremlinId)).toBe(true);
                gremlins.add(entry.gremlinId);
            }
            const payloadGremlin = entry.interactionPayload && 'gremlinId' in entry.interactionPayload ? entry.interactionPayload.gremlinId : undefined;
            if (payloadGremlin) expect(isGremlinId(payloadGremlin as string)).toBe(true);
        });
        // Each pack meets at least four different Gremlins.
        expect(gremlins.size).toBeGreaterThanOrEqual(4);
    });

    test('diagnostic coaching is keyed by real wrong options only, bilingual, concise, and tagged with a canonical cause', () => {
        const coached = pack.items.filter((entry) => entry.distractorFeedback);
        expect(coached.length).toBeGreaterThanOrEqual(8);
        const canonicalTags = new Set(['tense_confusion', 'vocab_meaning', 'distractor_trap', 'pronoun_reference', 'inference_gap', 'spelling_or_form', 'collocation_mixup', 'preposition', 'preposition_place_time', 'reading_detail', 'detail']);
        coached.forEach((entry) => {
            const map = entry.distractorFeedback as Record<string, { tip: string; tipZh?: string; causeTag?: string }>;
            const wrongOptions = entry.options.filter((option) => option !== entry.correctAnswer);
            Object.keys(map).forEach((option) => {
                expect(wrongOptions).toContain(option);
                expect(option.toLowerCase()).not.toBe(entry.correctAnswer.toLowerCase());
                const coaching = map[option];
                expect(coaching.tip.trim()).toBe(coaching.tip);
                expect(coaching.tip.length).toBeGreaterThan(20);
                expect(coaching.tip.length).toBeLessThanOrEqual(MAX_DISTRACTOR_TIP_CHARS);
                expect(coaching.tipZh?.trim()).toBe(coaching.tipZh);
                expect(coaching.tipZh!.length).toBeGreaterThan(4);
                expect(coaching.tipZh!.length).toBeLessThanOrEqual(MAX_DISTRACTOR_TIP_CHARS);
                expect(`${coaching.tip} ${coaching.tipZh}`).not.toMatch(/[\u0000-\u001F\u007F]|@|\d{5,}|SENTINEL|sk-/);
                expect(canonicalTags.has(coaching.causeTag as string)).toBe(true);
                expect(lookupDistractorFeedback(entry.distractorFeedback, option, 'en')).not.toBeNull();
                expect(lookupDistractorFeedback(entry.distractorFeedback, option, 'zh')).not.toBeNull();
            });
            expect(lookupDistractorFeedback(entry.distractorFeedback, entry.correctAnswer, 'en')).toBeNull();
            // Re-sanitizing an already sanitized map is a fixed point.
            expect(sanitizeDistractorFeedback(map, entry.options, entry.correctAnswer)).toEqual({ value: map, warnings: [] });
        });
        // Coaching rides along unchanged through the monster conversion.
        const firstCoached = coached[0];
        expect(monstersOf(pack).find((monster) => monster.packItemId === firstCoached.id)?.distractorFeedback).toEqual(firstCoached.distractorFeedback);
    });

    test('reviewed day-1, day-7, and transfer variants sit in contexts distinct from practice and measure practised objectives', () => {
        const practiceContexts = new Set(practiceOf(pack).map((entry) => entry.contextId));
        const probes = pack.items.filter((entry) => entry.assessmentRole === 'delayed-probe');
        const transfers = pack.items.filter((entry) => entry.assessmentRole === 'transfer');
        const practiceObjectives = objectivesOf(practiceOf(pack));

        expect(probes.map((probe) => probe.probeStage).sort()).toEqual(shape.probeStages);
        expect(transfers).toHaveLength(shape.transfers);
        expect(transfers.every((entry) => entry.transferDistance === 'near')).toBe(true);
        [...probes, ...transfers].forEach((entry) => {
            expect(practiceContexts.has(entry.contextId)).toBe(false);
            expect(['system-reviewed', 'educator-approved', 'educator-edited']).toContain(entry.reviewerStatus);
            expect(entry.supportLevel).toBe(0);
            expect(practiceObjectives.has(entry.learningObjectiveId)).toBe(true);
            // Measurement items are plain choices: no mechanic scaffold can soften a probe.
            expect(entry.questionMode).toBe('choice');
        });
        // A probe re-measures the exact target it practised: same family and equivalence group.
        probes.forEach((probe) => {
            const sibling = practiceOf(pack).find((entry) => entry.itemFamilyId === probe.itemFamilyId);
            expect(sibling).toBeTruthy();
            expect(sibling?.equivalenceGroup).toBe(probe.equivalenceGroup);
            expect(sibling?.skillTag).toBe(probe.skillTag);
        });
        expect(new Set(pack.items.map((entry) => entry.contextId)).size).toBe(pack.items.length);
    });

    test('sentence builders keep tiles as an exact permutation and trap tiles are coached misconceptions of the same construct', () => {
        const builds = pack.items.filter((entry) => entry.interactionPayload?.kind === 'sentence-build');
        expect(builds).toHaveLength(shape.builders);
        builds.forEach((entry) => {
            const payload = entry.interactionPayload as SentenceBuildPayload;
            expect([...payload.tiles].sort()).toEqual([...payload.correctOrder].sort());
            const traps = payload.distractorTiles ?? [];
            expect(traps.length).toBeGreaterThanOrEqual(1);
            expect(traps.length).toBeLessThanOrEqual(2);
            const needed = new Set(payload.correctOrder.map((word) => word.toLowerCase()));
            traps.forEach((trap) => {
                expect(needed.has(trap.toLowerCase())).toBe(false);
                // A trap is never a random word: a sibling item of the same objective coaches it as a wrong option.
                const coachedBy = pack.items.find((sibling) =>
                    sibling.id !== entry.id
                    && sibling.learningObjectiveId === entry.learningObjectiveId
                    && lookupDistractorFeedback(sibling.distractorFeedback, trap, 'en') !== null
                );
                expect(coachedBy?.id).toBeTruthy();
            });
        });
        const built = monstersOf(pack).find((monster) => monster.packItemId === builds[0].id)!;
        expect(applyLearningMetadataForSource(built, 'battle').interactionPayload).toEqual(built.interactionPayload);
    });
});

describe('Chapter 2 · Moonlit Botanical Observatory · authoring', () => {
    const pack = MOONLIT_OBSERVATORY_PACK;

    test('teaches third-person -s routines, place/time prepositions, and one regular -ed past in context', () => {
        expect((observatoryItem('observatory-waters-spot-fix').interactionPayload as SpotFixPayload).allowFreeInput).toBe(true);
        const spotFixes = pack.items.filter((entry) => entry.interactionPayload?.kind === 'spot-fix');
        // The free-typing ladder (P10) is opt-in: only the routine item uses it, and its fix options are its stem options.
        expect(spotFixes.filter((entry) => (entry.interactionPayload as SpotFixPayload).allowFreeInput === true).map((entry) => entry.id)).toEqual(['observatory-waters-spot-fix']);
        spotFixes.forEach((entry) => {
            const payload = entry.interactionPayload as SpotFixPayload;
            expect([...payload.fixOptions].sort()).toEqual([...entry.options].sort());
            expect(payload.correctFix).toBe(entry.correctAnswer);
        });
        const planted = observatoryItem('observatory-past-planted-listen');
        expect(planted.learningObjectiveId).toBe('past_tense_basic');
        expect(REGULAR_ED_WORD.test(planted.correctAnswer)).toBe(true);
        expect(planted.options).toContain('plant');
        expect(observatoryItem('observatory-prep-under-spot-fix').skillTag).toBe('preposition_place:under');
        expect(new Set(pack.items.filter((entry) => entry.learningObjectiveId === 'preposition_place_time').map((entry) => (entry.skillTag ?? '').split(':')[1])))
            .toEqual(new Set(['on_day', 'at', 'in_month', 'under']));
    });

    test('sentence builders plant the Signpost and Echo-Skip traps the pack coaches elsewhere', () => {
        expect((observatoryItem('observatory-prep-at-build').interactionPayload as SentenceBuildPayload).distractorTiles).toEqual(['in', 'on']);
        expect((observatoryItem('observatory-prep-in-build').interactionPayload as SentenceBuildPayload).distractorTiles).toEqual(['on', 'at']);
        expect((observatoryItem('observatory-waters-build').interactionPayload as SentenceBuildPayload).distractorTiles).toEqual(['water']);
        expect(lookupDistractorFeedback(observatoryItem('observatory-waters-spot-fix').distractorFeedback, 'water', 'en')?.causeTag).toBe('spelling_or_form');
    });
});

describe('Chapter 3 · Harbor of Whispering Maps · authoring', () => {
    const pack = WHISPERING_HARBOR_PACK;
    const IRREGULAR = [
        { base: 'find', past: 'found', trap: 'finded', spotFix: 'harbor-past-found-spot-fix', build: 'harbor-past-found-build' },
        { base: 'take', past: 'took', trap: 'taked', spotFix: 'harbor-past-took-spot-fix', build: 'harbor-past-took-build' },
        { base: 'give', past: 'gave', trap: 'gaved', spotFix: 'harbor-past-gave-spot-fix', build: 'harbor-past-gave-build' }
    ] as const;

    test('teaches three shape-shifting verbs (find/take/give) with their -ed traps planted beside a regular -ed verb', () => {
        const regular = harborItem('harbor-past-visited-listen');
        expect(REGULAR_ED_WORD.test(regular.correctAnswer)).toBe(true);
        expect(regular.skillTag).toBe('past_tense:regular_visited');

        IRREGULAR.forEach(({ base, past, trap, spotFix, build }) => {
            const fix = harborItem(spotFix);
            expect(fix.learningObjectiveId).toBe('past_tense_basic');
            expect(fix.type).toBe('grammar');
            expect(fix.gremlinId).toBe('clock-thief');
            expect(fix.skillTag).toBe(`past_tense:irregular_${past}`);
            // The stem supplies the base form and withholds the irregular answer.
            expect(fix.question).toMatch(new RegExp(`___ \\(${base}\\)`));
            expect(questionStemLeaksAnswer(fix.question, past)).toBe(false);
            expect(fix.options[fix.correctIndex]).toBe(past);
            expect(fix.options).toContain(trap);
            expect(REGULAR_ED_WORD.test(past)).toBe(false);
            expect(fix.hint).toContain('-ed');
            expect(fix.explanation).toMatch(/shape-shift/i);
            expect(fix.explanation).toContain(`never ${trap}`);
            expect(questionStemLeaksAnswer(fix.sourceContextSpan, past)).toBe(true);

            // The Spot & Fix payload shows the disguised token and flags the past-time clue.
            const payload = fix.interactionPayload as SpotFixPayload;
            expect(payload.kind).toBe('spot-fix');
            expect(payload.gremlinId).toBe('clock-thief');
            expect(payload.correctFix).toBe(past);
            expect(payload.tokens[payload.bugIndex]).toBe(trap);
            expect(payload.clueIndex).not.toBe(payload.bugIndex);
            expect(['Yesterday', 'Last night', 'Last Tuesday', 'Last week', 'Last Sunday']).toContain(payload.tokens[0] === 'Last' ? `Last ${payload.tokens[1]}` : payload.tokens[0]);

            // L0 free production (P10): the learner may type the fix, so a typed trap still meets its coaching.
            expect(payload.allowFreeInput).toBe(true);
            expect([...payload.fixOptions].sort()).toEqual([...fix.options].sort());

            // The trap is coached as the -ed overgeneralization it is, in both languages.
            const coaching = lookupDistractorFeedback(fix.distractorFeedback, trap, 'en');
            expect(coaching?.causeTag).toBe('distractor_trap');
            expect(coaching?.tip).toMatch(/-ed/);
            expect(coaching?.tip).toMatch(/shape-shift/i);
            expect(lookupDistractorFeedback(fix.distractorFeedback, trap, 'zh')?.tip).toContain('不加 -ed');
            // Every wrong option is coached.
            expect(Object.keys(fix.distractorFeedback as object).sort()).toEqual(fix.options.filter((option) => option !== past).sort());

            // The Sentence Builder sibling plants the same trap as a tile beside the real verb.
            const buildPayload = harborItem(build).interactionPayload as SentenceBuildPayload;
            expect(buildPayload.distractorTiles).toEqual([trap]);
            expect(buildPayload.correctOrder).toContain(past);
            expect(harborItem(build).equivalenceGroup).toBe(fix.equivalenceGroup);
        });

        // Exactly the three irregular Spot & Fix items opt into free typing, and nothing else does.
        const freeInput = pack.items.filter((entry) => (entry.interactionPayload as SpotFixPayload | undefined)?.allowFreeInput === true);
        expect(freeInput.map((entry) => entry.id).sort()).toEqual(IRREGULAR.map((entry) => entry.spotFix).sort());

        // Both moves ship together: regular -ed is a rule with exceptions, not the only rule.
        const pastItems = pack.items.filter((entry) => entry.learningObjectiveId === 'past_tense_basic');
        expect(pastItems.filter((entry) => (entry.skillTag ?? '').startsWith('past_tense:regular')).length).toBeGreaterThanOrEqual(1);
        const trapWordFor = (trap: string) => new RegExp(`(^|[^A-Za-z])${trap}([^A-Za-z]|$)`);
        pastItems.filter((entry) => (entry.skillTag ?? '').startsWith('past_tense:irregular')).forEach((entry) => {
            const shape = IRREGULAR.find(({ past, build }) => past === entry.correctAnswer || build === entry.id)!;
            expect(shape).toBeTruthy();
            // Every irregular option set baits the -ed trap: as a word, or inside a builder sentence.
            expect(entry.options.some((option) => trapWordFor(shape.trap).test(option))).toBe(true);
            if (entry.interactionPayload?.kind !== 'sentence-build') {
                expect(entry.options).toContain(shape.trap);
                expect(entry.options[entry.correctIndex]).toBe(shape.past);
                expect(REGULAR_ED_WORD.test(entry.correctAnswer)).toBe(false);
            }
        });
        expect(pastItems.filter((entry) => (entry.skillTag ?? '').startsWith('past_tense:irregular'))).toHaveLength(8);
    });

    test('resolves pronoun reference and reading inference with the Mirror-Trick and Fog-Clue Gremlins', () => {
        const pronouns = pack.items.filter((entry) => entry.learningObjectiveId === 'pronoun_reference');
        expect(pronouns.map((entry) => entry.skillTag).sort()).toEqual(['pronoun_reference:she', 'pronoun_reference:she', 'pronoun_reference:they']);
        pronouns.forEach((entry) => {
            expect(entry.gremlinId).toBe('mirror-trick');
            expect(entry.question).toMatch(/Who does (She|They) refer to\?/);
        });
        const inference = pack.items.filter((entry) => entry.learningObjectiveId === 'reading_inference');
        expect(inference.length).toBe(2);
        inference.forEach((entry) => {
            expect(entry.gremlinId).toBe('fog-clue');
            expect(entry.type).toBe('reading');
        });
    });
});

describe('Chapter 4 · Lantern Market of Irregular Verbs · authoring', () => {
    const pack = LANTERN_MARKET_PACK;
    const IRREGULAR = [
        { base: 'make', past: 'made', trap: 'maked', itemId: 'lantern-past-made-spot-fix', mechanic: 'spot-fix' },
        { base: 'write', past: 'wrote', trap: 'writed', itemId: 'lantern-past-wrote-spot-fix', mechanic: 'spot-fix' },
        { base: 'buy', past: 'bought', trap: 'buyed', itemId: 'lantern-past-bought-listen', mechanic: 'listen-first' },
        { base: 'come', past: 'came', trap: 'comed', itemId: 'lantern-past-came-listen', mechanic: 'listen-first' }
    ] as const;

    test('teaches four shape-shifting verbs (make / write / buy / come) with their -ed traps, the Clock-Thief, and coaching for every wrong option', () => {
        const pastItems = pack.items.filter((entry) => entry.learningObjectiveId === 'past_tense_basic');
        expect(pastItems.map((entry) => entry.id)).toEqual(IRREGULAR.map((entry) => entry.itemId));

        IRREGULAR.forEach(({ base, past, trap, itemId, mechanic }) => {
            const item = lanternItem(itemId);
            expect(item.type).toBe('grammar');
            expect(item.gremlinId).toBe('clock-thief');
            expect(item.skillTag).toBe(`past_tense:irregular_${past}`);
            expect(item.itemFamilyId).toBe(`family_past_irregular_${past}`);
            // The stem supplies the base form and withholds the irregular answer; the trap is an explicit option.
            expect(item.question).toMatch(new RegExp(`___ \\(${base}\\)`));
            expect(questionStemLeaksAnswer(item.question, past)).toBe(false);
            expect(item.options[item.correctIndex]).toBe(past);
            expect(item.options).toContain(trap);
            expect(REGULAR_ED_WORD.test(past)).toBe(false);
            expect(item.hint).toContain('-ed');
            expect(questionStemLeaksAnswer(item.hint, past)).toBe(false);
            expect(item.explanation).toMatch(/shape-shift/i);
            expect(item.explanation).toContain(`never ${trap}`);
            expect(questionStemLeaksAnswer(item.sourceContextSpan, past)).toBe(true);
            // Bilingual coaching for every wrong option; the trap is coached as the -ed overgeneralization it is.
            expect(Object.keys(item.distractorFeedback as object).sort()).toEqual(item.options.filter((option) => option !== past).sort());
            const coaching = lookupDistractorFeedback(item.distractorFeedback, trap, 'en');
            expect(coaching?.causeTag).toBe('distractor_trap');
            expect(coaching?.tip).toMatch(/-ed/);
            expect(coaching?.tip).toMatch(/shape-shift/i);
            expect(lookupDistractorFeedback(item.distractorFeedback, trap, 'zh')?.tip).toContain('不加 -ed');
            item.options.filter((option) => option !== past).forEach((option) => {
                expect(lookupDistractorFeedback(item.distractorFeedback, option, 'en')).not.toBeNull();
                expect(lookupDistractorFeedback(item.distractorFeedback, option, 'zh')).not.toBeNull();
            });

            expect(item.interactionPayload?.kind).toBe(mechanic);
            if (mechanic === 'spot-fix') {
                // The Clock-Thief's disguised token, the past-time clue flagged, and L0 free production (P10):
                // the learner may type the fix from memory, so a typed trap still meets its coaching.
                const payload = item.interactionPayload as SpotFixPayload;
                expect(payload.gremlinId).toBe('clock-thief');
                expect(payload.tokens[payload.bugIndex]).toBe(trap);
                expect(payload.correctFix).toBe(past);
                expect(payload.clueIndex).not.toBe(payload.bugIndex);
                expect(payload.tokens.join(' ')).not.toMatch(new RegExp(`(^|[^A-Za-z])${past}([^A-Za-z]|$)`, 'i'));
                expect(payload.allowFreeInput).toBe(true);
                expect([...payload.fixOptions].sort()).toEqual([...item.options].sort());
            } else {
                // A Listen First retrieval: hear the real past form before the blanked transcript appears.
                const payload = item.interactionPayload as ListenFirstPayload;
                expect(payload.spokenText).toBe(item.sourceContextSpan);
                expect(payload.transcriptHint).toContain(`___ (${base})`);
                expect(payload.transcriptHint).not.toContain(past);
                expect(payload.hideTextByDefault).toBe(true);
            }
        });

        // Exactly the two irregular Spot & Fix items and the routine Spot & Fix opt into free typing (P10), and nothing else.
        const freeInput = pack.items.filter((entry) => (entry.interactionPayload as SpotFixPayload | undefined)?.allowFreeInput === true).map((entry) => entry.id).sort();
        expect(freeInput).toEqual(['lantern-past-made-spot-fix', 'lantern-past-wrote-spot-fix', 'lantern-present-lights-spot-fix']);
    });

    test('plants each Sentence Builder trap as a coached wrong option of its own Spot & Fix sibling of the same family (P10 / P11)', () => {
        const builds = pack.items.filter((entry) => entry.interactionPayload?.kind === 'sentence-build');
        expect(builds.map((entry) => entry.id)).toEqual(['lantern-present-lights-build', 'lantern-prep-between-build']);
        builds.forEach((build) => {
            const payload = build.interactionPayload as SentenceBuildPayload;
            // The sibling is the family's Spot & Fix: its fix is the very word the builder needs.
            const sibling = pack.items.find((entry) =>
                entry.id !== build.id
                && entry.itemFamilyId === build.itemFamilyId
                && entry.interactionPayload?.kind === 'spot-fix'
                && payload.correctOrder.includes((entry.interactionPayload as SpotFixPayload).correctFix)
            ) as UnitPackItem;
            expect(sibling).toBeTruthy();
            expect(sibling.equivalenceGroup).toBe(build.equivalenceGroup);
            expect(sibling.skillTag).toBe(build.skillTag);
            // Every trap is a wrong option the sibling Spot & Fix coaches, never a random word.
            (payload.distractorTiles ?? []).forEach((trap) => {
                expect(sibling.options).toContain(trap);
                expect(lookupDistractorFeedback(sibling.distractorFeedback, trap, 'en')).not.toBeNull();
                expect(lookupDistractorFeedback(sibling.distractorFeedback, trap, 'zh')).not.toBeNull();
            });
            // The builder prints the real form in its own standard options; every other option is a real error.
            expect(build.options[build.correctIndex]).toBe(build.correctAnswer);
            build.options.filter((option) => option !== build.correctAnswer).forEach((option) => {
                expect(option).not.toBe(build.correctAnswer);
            });
        });
        expect((lanternItem('lantern-present-lights-build').interactionPayload as SentenceBuildPayload).distractorTiles).toEqual(['light']);
        expect(lanternItem('lantern-present-lights-build').options[0]).toContain('lights');
        expect(lanternItem('lantern-present-lights-build').options[1]).toContain('light the');
        expect((lanternItem('lantern-prep-between-build').interactionPayload as SentenceBuildPayload).distractorTiles).toEqual(['in', 'on']);
        expect(lanternItem('lantern-prep-between-build').options[0]).toContain('between');
        expect(lanternItem('lantern-prep-between-build').options[1]).toContain('on the two old gates');
    });

    test('rounds out the six other objectives with the Gremlin that owns each one', () => {
        const byObjective = (objectiveId: string) => pack.items.filter((entry) => entry.learningObjectiveId === objectiveId);
        expect(byObjective('present_simple').map((entry) => entry.gremlinId)).toEqual(['echo-skip', 'echo-skip', 'echo-skip', 'echo-skip']);
        expect(byObjective('preposition_place_time').map((entry) => entry.skillTag)).toEqual([
            'preposition_place:between', 'preposition_place:between', 'preposition_place:between', 'preposition_place:between'
        ]);
        expect(byObjective('preposition_place_time').every((entry) => entry.gremlinId === 'signpost')).toBe(true);
        const pronouns = byObjective('pronoun_reference');
        expect(pronouns.map((entry) => entry.skillTag).sort()).toEqual(['pronoun_reference:she', 'pronoun_reference:she', 'pronoun_reference:she']);
        pronouns.forEach((entry) => {
            expect(entry.gremlinId).toBe('mirror-trick');
            expect(entry.question).toMatch(/Who does She refer to\?/);
        });
        expect(byObjective('vocab_context_meaning').map((entry) => entry.skillTag)).toEqual(['vocab_context:dim', 'vocab_context:dim', 'vocab_context:dim', 'vocab_context:dim']);
        expect(byObjective('vocab_context_meaning').every((entry) => entry.gremlinId === 'word-swap' && entry.correctAnswer === 'not very bright')).toBe(true);
        expect(byObjective('reading_detail').every((entry) => entry.gremlinId === 'fog-clue' && entry.type === 'reading')).toBe(true);
        expect(byObjective('reading_inference').every((entry) => entry.gremlinId === 'fog-clue' && entry.type === 'reading')).toBe(true);
    });

    test('the two Spot & Fix items outside the default session are true twins of served builders, ready for the Twin Verification Check', () => {
        const practice = unitPackToMonsters(pack).filter((monster) => monster.assessmentRole === 'practice');
        const served = practice.filter((monster) => LANTERN_DEFAULT_SESSION.includes(monster.packItemId));
        const twins = [
            { repaired: 'lantern-present-lights-build', twin: 'lantern-present-lights-spot-fix' },
            { repaired: 'lantern-prep-between-build', twin: 'lantern-prep-between-spot-fix' }
        ];
        twins.forEach(({ repaired, twin }) => {
            const repairedQuestion = served.find((monster) => monster.packItemId === repaired)!;
            expect(repairedQuestion).toBeTruthy();
            const candidate = selectTwinRepairCandidate({
                repairedQuestion: { ...repairedQuestion, isImmediateRepair: true, isTwinRepairCheck: false },
                sessionQuestions: served,
                candidatePool: practice
            });
            expect(candidate?.packItemId).toBe(twin);
            expect(candidate?.equivalenceGroup).toBe(repairedQuestion.equivalenceGroup);
            expect(candidate?.contextId).not.toBe(repairedQuestion.contextId);
        });
    });

    test('never offers the Time-Lens for the place-preposition items (their cue is a quantity word, not a time word), and every tool runs somewhere in the chapter', () => {
        const monsters = unitPackToMonsters(pack);
        const between = monsters.filter((monster) => monster.skillTag === 'preposition_place:between');
        expect(between).toHaveLength(4);
        between.forEach((monster) => expect(availableStrategiesForQuestion(monster).map((definition) => definition.id)).not.toContain('time-lens'));
        const offered = (itemId: string) => availableStrategiesForQuestion(monsters.find((monster) => monster.packItemId === itemId)!).map((definition) => definition.id);
        expect(offered('lantern-past-made-spot-fix')).toContain('time-lens');
        expect(offered('lantern-present-lights-spot-fix')).toEqual(expect.arrayContaining(['time-lens', 'subject-link']));
        expect(offered('lantern-prep-between-spot-fix')).toContain('eliminate-trap');
        expect(offered('lantern-past-bought-listen')).toContain('echo-read');
    });
});

describe('Chapter 5 · Cloudbridge Weather Station · authoring (Bridge Track, V4 / R05)', () => {
    const pack = CLOUDBRIDGE_WEATHER_PACK;
    const IRREGULAR = [
        { base: 'fly', past: 'flew', trap: 'flied', itemId: 'cloudbridge-past-flew-spot-fix', mechanic: 'spot-fix' },
        { base: 'know', past: 'knew', trap: 'knowed', itemId: 'cloudbridge-past-knew-spot-fix', mechanic: 'spot-fix' },
        { base: 'keep', past: 'kept', trap: 'keeped', itemId: 'cloudbridge-past-kept-listen', mechanic: 'listen-first' },
        { base: 'tell', past: 'told', trap: 'telled', itemId: 'cloudbridge-past-told-listen', mechanic: 'listen-first' }
    ] as const;

    test('teaches four shape-shifting verbs (fly / know / keep / tell) with their -ed traps, the Clock-Thief, and coaching for every wrong option', () => {
        const servedPast = pack.items.filter((entry) => entry.learningObjectiveId === 'past_tense_basic' && CLOUDBRIDGE_DEFAULT_SESSION.includes(entry.id));
        expect(servedPast.map((entry) => entry.id)).toEqual(IRREGULAR.map((entry) => entry.itemId));

        IRREGULAR.forEach(({ base, past, trap, itemId, mechanic }) => {
            const item = cloudbridgeItem(itemId);
            expect(item.type).toBe('grammar');
            expect(item.gremlinId).toBe('clock-thief');
            expect(item.skillTag).toBe(`past_tense:irregular_${past}`);
            expect(item.itemFamilyId).toBe(`family_past_irregular_${past}`);
            // The stem supplies the base form and withholds the irregular answer; the trap is an explicit option.
            expect(item.question).toMatch(new RegExp(`___ \\(${base}\\)`));
            expect(questionStemLeaksAnswer(item.question, past)).toBe(false);
            expect(item.options[item.correctIndex]).toBe(past);
            expect(item.options).toContain(trap);
            expect(REGULAR_ED_WORD.test(past)).toBe(false);
            expect(item.hint).toContain('-ed');
            expect(questionStemLeaksAnswer(item.hint, past)).toBe(false);
            expect(item.explanation).toMatch(/shape-shift/i);
            expect(item.explanation).toContain(`never ${trap}`);
            expect(questionStemLeaksAnswer(item.sourceContextSpan, past)).toBe(true);
            // Bilingual coaching for every wrong option; the trap is coached as the -ed overgeneralization it is.
            expect(Object.keys(item.distractorFeedback as object).sort()).toEqual(item.options.filter((option) => option !== past).sort());
            const coaching = lookupDistractorFeedback(item.distractorFeedback, trap, 'en');
            expect(coaching?.causeTag).toBe('distractor_trap');
            expect(coaching?.tip).toMatch(/-ed/);
            expect(coaching?.tip).toMatch(/shape-shift/i);
            expect(lookupDistractorFeedback(item.distractorFeedback, trap, 'zh')?.tip).toContain('不加 -ed');
            item.options.filter((option) => option !== past).forEach((option) => {
                expect(lookupDistractorFeedback(item.distractorFeedback, option, 'en')).not.toBeNull();
                expect(lookupDistractorFeedback(item.distractorFeedback, option, 'zh')).not.toBeNull();
            });

            expect(item.interactionPayload?.kind).toBe(mechanic);
            if (mechanic === 'spot-fix') {
                const payload = item.interactionPayload as SpotFixPayload;
                expect(payload.gremlinId).toBe('clock-thief');
                expect(payload.tokens[payload.bugIndex]).toBe(trap);
                expect(payload.correctFix).toBe(past);
                expect(payload.clueIndex).not.toBe(payload.bugIndex);
                expect(payload.tokens.join(' ')).not.toMatch(new RegExp(`(^|[^A-Za-z])${past}([^A-Za-z]|$)`, 'i'));
                expect(payload.allowFreeInput).toBe(true);
                expect([...payload.fixOptions].sort()).toEqual([...item.options].sort());
            } else {
                const payload = item.interactionPayload as ListenFirstPayload;
                expect(payload.spokenText).toBe(item.sourceContextSpan);
                expect(payload.transcriptHint).toContain(`___ (${base})`);
                expect(payload.transcriptHint).not.toContain(past);
                expect(payload.hideTextByDefault).toBe(true);
            }
        });

        // The fourth shape-shifter also ships as a Spot & Fix + Sentence Builder pair outside the default session, trap tile and all.
        const toldFix = cloudbridgeItem('cloudbridge-past-told-spot-fix');
        expect(questionStemLeaksAnswer(toldFix.sourceContextSpan, 'told')).toBe(true);
        expect((cloudbridgeItem('cloudbridge-past-told-build').interactionPayload as SentenceBuildPayload).distractorTiles).toEqual(['telled']);

        // Exactly the three irregular Spot & Fix items and the routine Spot & Fix opt into free typing (P10), and nothing else does.
        const freeInput = pack.items.filter((entry) => (entry.interactionPayload as SpotFixPayload | undefined)?.allowFreeInput === true).map((entry) => entry.id).sort();
        expect(freeInput).toEqual(['cloudbridge-past-flew-spot-fix', 'cloudbridge-past-knew-spot-fix', 'cloudbridge-past-told-spot-fix', 'cloudbridge-present-records-spot-fix']);
    });

    test('plants each Sentence Builder trap as a coached wrong option of its own Spot & Fix sibling of the same family (P10 / P11)', () => {
        const builds = pack.items.filter((entry) => entry.interactionPayload?.kind === 'sentence-build');
        expect(builds.map((entry) => entry.id)).toEqual(['cloudbridge-present-records-build', 'cloudbridge-prep-beside-build', 'cloudbridge-past-told-build']);
        builds.forEach((build) => {
            const payload = build.interactionPayload as SentenceBuildPayload;
            // The sibling is the family's Spot & Fix: its fix is the very word the builder needs.
            const sibling = pack.items.find((entry) =>
                entry.id !== build.id
                && entry.itemFamilyId === build.itemFamilyId
                && entry.interactionPayload?.kind === 'spot-fix'
                && payload.correctOrder.includes((entry.interactionPayload as SpotFixPayload).correctFix)
            ) as UnitPackItem;
            expect(sibling).toBeTruthy();
            expect(sibling.equivalenceGroup).toBe(build.equivalenceGroup);
            expect(sibling.skillTag).toBe(build.skillTag);
            // Every trap is a wrong option the sibling Spot & Fix coaches, never a random word.
            (payload.distractorTiles ?? []).forEach((trap) => {
                expect(sibling.options).toContain(trap);
                expect(lookupDistractorFeedback(sibling.distractorFeedback, trap, 'en')).not.toBeNull();
                expect(lookupDistractorFeedback(sibling.distractorFeedback, trap, 'zh')).not.toBeNull();
            });
            expect(build.options[build.correctIndex]).toBe(build.correctAnswer);
        });
        expect((cloudbridgeItem('cloudbridge-present-records-build').interactionPayload as SentenceBuildPayload).distractorTiles).toEqual(['record']);
        // The bridge-level Signpost trap: `between` (taught in Chapter 4 for two landmarks) misapplied to a single wind vane.
        expect((cloudbridgeItem('cloudbridge-prep-beside-build').interactionPayload as SentenceBuildPayload).distractorTiles).toEqual(['between', 'under']);
        expect(cloudbridgeItem('cloudbridge-prep-beside-build').options[1]).toContain('between the old wind vane');
        expect((cloudbridgeItem('cloudbridge-past-told-build').interactionPayload as SentenceBuildPayload).distractorTiles).toEqual(['telled']);
        expect(cloudbridgeItem('cloudbridge-past-told-build').options[1]).toContain('telled');
    });

    test('rounds out the six other objectives with the Gremlin that owns each one, on three-sentence passages and a pronoun across a clause', () => {
        const byObjective = (objectiveId: string) => pack.items.filter((entry) => entry.learningObjectiveId === objectiveId);
        expect(byObjective('present_simple').map((entry) => entry.gremlinId)).toEqual(['echo-skip', 'echo-skip', 'echo-skip']);
        expect(byObjective('preposition_place_time').map((entry) => entry.skillTag)).toEqual([
            'preposition_place:beside', 'preposition_place:beside', 'preposition_place:beside'
        ]);
        expect(byObjective('preposition_place_time').every((entry) => entry.gremlinId === 'signpost')).toBe(true);
        const pronouns = byObjective('pronoun_reference');
        expect(pronouns.map((entry) => entry.skillTag)).toEqual(['pronoun_reference:she']);
        pronouns.forEach((entry) => {
            expect(entry.gremlinId).toBe('mirror-trick');
            expect(entry.question).toMatch(/Who does She refer to\?/);
            // Bridge step: the pronoun sits on the far side of a subordinate clause, not the adjacent sentence.
            expect(entry.sourceContextSpan).toMatch(/while Mei studied the storm glass\. She /);
        });
        expect(byObjective('vocab_context_meaning').map((entry) => entry.skillTag)).toEqual(['vocab_context:gust', 'vocab_context:gust']);
        expect(byObjective('vocab_context_meaning').every((entry) => entry.gremlinId === 'word-swap' && entry.correctAnswer === 'a short, strong wind')).toBe(true);
        expect(byObjective('reading_detail').every((entry) => entry.gremlinId === 'fog-clue' && entry.type === 'reading')).toBe(true);
        expect(byObjective('reading_inference').every((entry) => entry.gremlinId === 'fog-clue' && entry.type === 'reading')).toBe(true);
        // Every reading and vocabulary Evidence Highlight passage is three sentences long: the bridge-level reading load.
        pack.items.filter((entry) => entry.interactionPayload?.kind === 'evidence-highlight').forEach((entry) => {
            const payload = entry.interactionPayload as EvidenceHighlightPayload;
            expect(payload.passageSegments).toHaveLength(3);
            expect(payload.evidenceIndices.length).toBeGreaterThanOrEqual(1);
            expect(entry.question).toContain(payload.passageSegments.join(' '));
        });
    });

    test('the Spot & Fix items outside the default session are true twins of served items, ready for the Twin Verification Check', () => {
        const practice = unitPackToMonsters(pack).filter((monster) => monster.assessmentRole === 'practice');
        const served = practice.filter((monster) => CLOUDBRIDGE_DEFAULT_SESSION.includes(monster.packItemId));
        const twins = [
            { repaired: 'cloudbridge-present-records-build', twin: 'cloudbridge-present-records-spot-fix' },
            { repaired: 'cloudbridge-prep-beside-build', twin: 'cloudbridge-prep-beside-spot-fix' },
            { repaired: 'cloudbridge-past-told-listen', twin: 'cloudbridge-past-told-spot-fix' }
        ];
        twins.forEach(({ repaired, twin }) => {
            const repairedQuestion = served.find((monster) => monster.packItemId === repaired)!;
            expect(repairedQuestion).toBeTruthy();
            const candidate = selectTwinRepairCandidate({
                repairedQuestion: { ...repairedQuestion, isImmediateRepair: true, isTwinRepairCheck: false },
                sessionQuestions: served,
                candidatePool: practice
            });
            expect(candidate?.packItemId).toBe(twin);
            expect(candidate?.equivalenceGroup).toBe(repairedQuestion.equivalenceGroup);
            expect(candidate?.contextId).not.toBe(repairedQuestion.contextId);
        });
    });

    test('never offers the Time-Lens for the place-preposition items (their cue is a single landmark, not a time word), and every tool runs somewhere in the chapter', () => {
        const monsters = unitPackToMonsters(pack);
        const beside = monsters.filter((monster) => monster.skillTag === 'preposition_place:beside');
        expect(beside).toHaveLength(3);
        beside.forEach((monster) => expect(availableStrategiesForQuestion(monster).map((definition) => definition.id)).not.toContain('time-lens'));
        // No `clueIndex` on the Signpost Spot & Fix: the Time-Lens cue is never authored onto a non-time-word item (Q02's catch).
        const payload = cloudbridgeItem('cloudbridge-prep-beside-spot-fix').interactionPayload as SpotFixPayload;
        expect(payload.clueIndex).toBeUndefined();
        expect(payload.gremlinId).toBe('signpost');
        const offered = (itemId: string) => availableStrategiesForQuestion(monsters.find((monster) => monster.packItemId === itemId)!).map((definition) => definition.id);
        expect(offered('cloudbridge-past-flew-spot-fix')).toContain('time-lens');
        expect(offered('cloudbridge-present-records-spot-fix')).toEqual(expect.arrayContaining(['time-lens', 'subject-link']));
        expect(offered('cloudbridge-prep-beside-spot-fix')).toContain('eliminate-trap');
        expect(offered('cloudbridge-past-kept-listen')).toContain('echo-read');
        expect(offered('cloudbridge-past-told-spot-fix')).toContain('time-lens');
    });

    test('coaches every wrong option of every item bilingually, builders included, and keeps its six measurement items plain, reviewed, and off the Foundations\' unique echoes', () => {
        pack.items.forEach((entry) => {
            const wrong = entry.options.filter((option) => option !== entry.correctAnswer);
            expect(Object.keys(entry.distractorFeedback ?? {}).sort()).toEqual(wrong.sort());
            wrong.forEach((option) => {
                expect(lookupDistractorFeedback(entry.distractorFeedback, option, 'en')).not.toBeNull();
                expect(lookupDistractorFeedback(entry.distractorFeedback, option, 'zh')).not.toBeNull();
            });
        });
        const measurement = pack.items.filter((entry) => entry.assessmentRole !== 'practice');
        expect(measurement).toHaveLength(6);
        measurement.forEach((entry) => {
            expect(entry.interactionPayload).toBeUndefined();
            expect(entry.questionMode).toBe('choice');
            expect(entry.supportLevel).toBe(0);
            expect(entry.reviewerStatus).toBe('system-reviewed');
            expect(entry.gremlinId).toBeTruthy();
        });
        // The Bridge chapters deepen the matrix; they never stand in for a Foundations chapter's one-of-a-kind echo.
        expect(measurement.filter((entry) => entry.learningObjectiveId === 'past_tense_basic' && entry.probeStage === 'day-7')).toEqual([]);
        expect(measurement.filter((entry) => entry.learningObjectiveId === 'preposition_place_time' && entry.probeStage === 'day-7')).toEqual([]);
    });
});

describe('Chapter 6 · Archive of Forgotten Letters · authoring (Bridge Track, V4 / R05)', () => {
    const pack = FORGOTTEN_LETTERS_PACK;
    const IRREGULAR = [
        { base: 'send', past: 'sent', trap: 'sended', itemId: 'archive-past-sent-spot-fix', mechanic: 'spot-fix' },
        { base: 'bring', past: 'brought', trap: 'bringed', itemId: 'archive-past-brought-spot-fix', mechanic: 'spot-fix' }
    ] as const;

    test('teaches two shape-shifting verbs (send / bring) with their -ed traps, the Clock-Thief, and coaching for every wrong option', () => {
        const servedPast = pack.items.filter((entry) => entry.learningObjectiveId === 'past_tense_basic' && FORGOTTEN_DEFAULT_SESSION.includes(entry.id));
        expect(servedPast.map((entry) => entry.id)).toEqual(IRREGULAR.map((entry) => entry.itemId));

        IRREGULAR.forEach(({ base, past, trap, itemId, mechanic }) => {
            const item = forgottenLettersItem(itemId);
            expect(item.type).toBe('grammar');
            expect(item.gremlinId).toBe('clock-thief');
            expect(item.skillTag).toBe(`past_tense:irregular_${past}`);
            expect(item.itemFamilyId).toBe(`family_past_irregular_${past}`);
            expect(item.question).toMatch(new RegExp(`___ \\(${base}\\)`));
            expect(questionStemLeaksAnswer(item.question, past)).toBe(false);
            expect(item.options[item.correctIndex]).toBe(past);
            expect(item.options).toContain(trap);
            expect(REGULAR_ED_WORD.test(past)).toBe(false);
            expect(item.hint).toContain('-ed');
            expect(questionStemLeaksAnswer(item.hint, past)).toBe(false);
            expect(item.explanation).toMatch(/shape-shift/i);
            expect(item.explanation).toContain(`never ${trap}`);
            expect(questionStemLeaksAnswer(item.sourceContextSpan, past)).toBe(true);
            expect(Object.keys(item.distractorFeedback as object).sort()).toEqual(item.options.filter((option) => option !== past).sort());
            const coaching = lookupDistractorFeedback(item.distractorFeedback, trap, 'en');
            expect(coaching?.causeTag).toBe('distractor_trap');
            expect(coaching?.tip).toMatch(/-ed/);
            expect(coaching?.tip).toMatch(/shape-shift/i);
            expect(lookupDistractorFeedback(item.distractorFeedback, trap, 'zh')?.tip).toContain('不加 -ed');
            expect(item.interactionPayload?.kind).toBe(mechanic);
            const payload = item.interactionPayload as SpotFixPayload;
            expect(payload.tokens[payload.bugIndex]).toBe(trap);
            expect(payload.correctFix).toBe(past);
            expect(payload.clueIndex).not.toBe(payload.bugIndex);
            expect(payload.tokens.join(' ')).not.toMatch(new RegExp(`(^|[^A-Za-z])${past}([^A-Za-z]|$)`, 'i'));
            expect(payload.allowFreeInput).toBe(true);
            expect([...payload.fixOptions].sort()).toEqual([...item.options].sort());
        });

        // Every irregular option set in the chapter baits the -ed trap: as a word, or inside a builder sentence.
        const pastItems = pack.items.filter((entry) => entry.learningObjectiveId === 'past_tense_basic');
        expect(pastItems).toHaveLength(5);
        pastItems.filter((entry) => (entry.skillTag ?? '').startsWith('past_tense:irregular')).forEach((entry) => {
            const shape = IRREGULAR.find(({ past }) => entry.skillTag === `past_tense:irregular_${past}`)!;
            expect(shape).toBeTruthy();
            expect(entry.options.some((option) => new RegExp(`(^|[^A-Za-z])${shape.trap}([^A-Za-z]|$)`).test(option))).toBe(true);
            expect(entry.options[entry.correctIndex]).toBe(entry.correctAnswer);
        });

        // Exactly the two irregular Spot & Fix items and the routine Spot & Fix opt into free typing (P10), and nothing else does.
        const freeInput = pack.items.filter((entry) => (entry.interactionPayload as SpotFixPayload | undefined)?.allowFreeInput === true).map((entry) => entry.id).sort();
        expect(freeInput).toEqual(['archive-past-brought-spot-fix', 'archive-past-sent-spot-fix', 'archive-present-sorts-spot-fix']);
    });

    test('plants each Sentence Builder trap as a coached wrong option of its own Spot & Fix sibling of the same family (P10 / P11)', () => {
        const builds = pack.items.filter((entry) => entry.interactionPayload?.kind === 'sentence-build');
        expect(builds.map((entry) => entry.id)).toEqual(['archive-present-sorts-build', 'archive-prep-behind-build', 'archive-past-brought-build']);
        builds.forEach((build) => {
            const payload = build.interactionPayload as SentenceBuildPayload;
            const sibling = pack.items.find((entry) =>
                entry.id !== build.id
                && entry.itemFamilyId === build.itemFamilyId
                && entry.interactionPayload?.kind === 'spot-fix'
                && payload.correctOrder.includes((entry.interactionPayload as SpotFixPayload).correctFix)
            ) as UnitPackItem;
            expect(sibling).toBeTruthy();
            expect(sibling.equivalenceGroup).toBe(build.equivalenceGroup);
            expect(sibling.skillTag).toBe(build.skillTag);
            (payload.distractorTiles ?? []).forEach((trap) => {
                expect(sibling.options).toContain(trap);
                expect(lookupDistractorFeedback(sibling.distractorFeedback, trap, 'en')).not.toBeNull();
                expect(lookupDistractorFeedback(sibling.distractorFeedback, trap, 'zh')).not.toBeNull();
            });
        });
        expect((forgottenLettersItem('archive-present-sorts-build').interactionPayload as SentenceBuildPayload).distractorTiles).toEqual(['sort']);
        expect((forgottenLettersItem('archive-prep-behind-build').interactionPayload as SentenceBuildPayload).distractorTiles).toEqual(['between', 'on']);
        expect(forgottenLettersItem('archive-prep-behind-build').options[1]).toContain('between the heavy oak door');
        expect((forgottenLettersItem('archive-past-brought-build').interactionPayload as SentenceBuildPayload).distractorTiles).toEqual(['bringed']);
        expect(forgottenLettersItem('archive-past-brought-build').options[1]).toContain('bringed');
    });

    test('rounds out the six other objectives with the Gremlin that owns each one, on three-sentence passages, pronouns across clauses, and a pronoun to a thing', () => {
        const byObjective = (objectiveId: string) => pack.items.filter((entry) => entry.learningObjectiveId === objectiveId);
        expect(byObjective('present_simple').map((entry) => entry.gremlinId)).toEqual(['echo-skip', 'echo-skip', 'echo-skip']);
        expect(byObjective('preposition_place_time').map((entry) => entry.skillTag)).toEqual([
            'preposition_place:behind', 'preposition_place:behind', 'preposition_place:behind'
        ]);
        expect(byObjective('preposition_place_time').every((entry) => entry.gremlinId === 'signpost')).toBe(true);
        const pronouns = byObjective('pronoun_reference');
        expect(pronouns.map((entry) => entry.skillTag).sort()).toEqual(['pronoun_reference:it', 'pronoun_reference:they', 'pronoun_reference:they']);
        pronouns.forEach((entry) => expect(entry.gremlinId).toBe('mirror-trick'));
        expect(forgottenLettersItem('archive-pronoun-they-evidence').question).toMatch(/Who does They refer to\?/);
        expect(forgottenLettersItem('archive-pronoun-they-day-1').question).toMatch(/Who does They refer to\?/);
        // Bridge step: `It` points back to a thing (the wax seal), the first non-person pronoun on the ladder.
        const it = forgottenLettersItem('archive-pronoun-it-evidence');
        expect(it.question).toMatch(/What does It refer to\?/);
        expect(it.correctAnswer).toBe('the wax seal');
        expect(it.sourceContextSpan).toMatch(/had cracked\. It still held/);
        expect(byObjective('vocab_context_meaning').map((entry) => entry.skillTag)).toEqual(['vocab_context:smudged', 'vocab_context:smudged']);
        expect(byObjective('vocab_context_meaning').every((entry) => entry.gremlinId === 'word-swap' && entry.correctAnswer === 'blurred and hard to read')).toBe(true);
        expect(byObjective('reading_detail').every((entry) => entry.gremlinId === 'fog-clue' && entry.type === 'reading')).toBe(true);
        expect(byObjective('reading_inference').every((entry) => entry.gremlinId === 'fog-clue' && entry.type === 'reading')).toBe(true);
        pack.items.filter((entry) => entry.interactionPayload?.kind === 'evidence-highlight').forEach((entry) => {
            const payload = entry.interactionPayload as EvidenceHighlightPayload;
            expect(payload.passageSegments).toHaveLength(3);
            expect(payload.evidenceIndices.length).toBeGreaterThanOrEqual(1);
            expect(entry.question).toContain(payload.passageSegments.join(' '));
        });
        // The detail item's proof sits in the third sentence: the bridge-level step up from adjacent-sentence lookup.
        expect((forgottenLettersItem('archive-detail-postmark-evidence').interactionPayload as EvidenceHighlightPayload).evidenceIndices).toEqual([2]);
    });

    test('the items outside the default session are true twins of served items, ready for the Twin Verification Check', () => {
        const practice = unitPackToMonsters(pack).filter((monster) => monster.assessmentRole === 'practice');
        const served = practice.filter((monster) => FORGOTTEN_DEFAULT_SESSION.includes(monster.packItemId));
        const twins = [
            { repaired: 'archive-present-sorts-build', twin: 'archive-present-sorts-spot-fix' },
            { repaired: 'archive-prep-behind-build', twin: 'archive-prep-behind-spot-fix' },
            { repaired: 'archive-past-sent-spot-fix', twin: 'archive-past-sent-listen' },
            { repaired: 'archive-past-brought-spot-fix', twin: 'archive-past-brought-build' }
        ];
        twins.forEach(({ repaired, twin }) => {
            const repairedQuestion = served.find((monster) => monster.packItemId === repaired)!;
            expect(repairedQuestion).toBeTruthy();
            const candidate = selectTwinRepairCandidate({
                repairedQuestion: { ...repairedQuestion, isImmediateRepair: true, isTwinRepairCheck: false },
                sessionQuestions: served,
                candidatePool: practice
            });
            expect(candidate?.packItemId).toBe(twin);
            expect(candidate?.equivalenceGroup).toBe(repairedQuestion.equivalenceGroup);
            expect(candidate?.contextId).not.toBe(repairedQuestion.contextId);
        });
    });

    test('never offers the Time-Lens for the place-preposition items (their cue is a single landmark, not a time word), and every tool runs somewhere in the chapter', () => {
        const monsters = unitPackToMonsters(pack);
        const behind = monsters.filter((monster) => monster.skillTag === 'preposition_place:behind');
        expect(behind).toHaveLength(3);
        behind.forEach((monster) => expect(availableStrategiesForQuestion(monster).map((definition) => definition.id)).not.toContain('time-lens'));
        const payload = forgottenLettersItem('archive-prep-behind-spot-fix').interactionPayload as SpotFixPayload;
        expect(payload.clueIndex).toBeUndefined();
        expect(payload.gremlinId).toBe('signpost');
        const offered = (itemId: string) => availableStrategiesForQuestion(monsters.find((monster) => monster.packItemId === itemId)!).map((definition) => definition.id);
        expect(offered('archive-past-sent-spot-fix')).toContain('time-lens');
        expect(offered('archive-present-sorts-spot-fix')).toEqual(expect.arrayContaining(['time-lens', 'subject-link']));
        expect(offered('archive-prep-behind-spot-fix')).toContain('eliminate-trap');
        expect(offered('archive-past-sent-listen')).toContain('echo-read');
        expect(offered('archive-pronoun-it-evidence')).toContain('subject-link');
    });

    test('coaches every wrong option of every item bilingually, builders included, and keeps its six measurement items plain, reviewed, and off the Foundations\' unique echoes', () => {
        pack.items.forEach((entry) => {
            const wrong = entry.options.filter((option) => option !== entry.correctAnswer);
            expect(Object.keys(entry.distractorFeedback ?? {}).sort()).toEqual(wrong.sort());
            wrong.forEach((option) => {
                expect(lookupDistractorFeedback(entry.distractorFeedback, option, 'en')).not.toBeNull();
                expect(lookupDistractorFeedback(entry.distractorFeedback, option, 'zh')).not.toBeNull();
            });
        });
        const measurement = pack.items.filter((entry) => entry.assessmentRole !== 'practice');
        expect(measurement).toHaveLength(6);
        measurement.forEach((entry) => {
            expect(entry.interactionPayload).toBeUndefined();
            expect(entry.questionMode).toBe('choice');
            expect(entry.supportLevel).toBe(0);
            expect(entry.reviewerStatus).toBe('system-reviewed');
            expect(entry.gremlinId).toBeTruthy();
        });
        expect(measurement.filter((entry) => entry.learningObjectiveId === 'past_tense_basic' && entry.probeStage === 'day-7')).toEqual([]);
        expect(measurement.filter((entry) => entry.learningObjectiveId === 'preposition_place_time' && entry.probeStage === 'day-7')).toEqual([]);
        // Nor does it touch Chapter 3's one-of-a-kind 7-day pronoun echo: the Bridge pronoun echo is a 24-hour one.
        expect(measurement.filter((entry) => entry.learningObjectiveId === 'pronoun_reference').map((entry) => entry.probeStage)).toEqual(['day-1']);
    });
});

describe.each([
    ['Chapter 2', MOONLIT_OBSERVATORY_PACK, OBSERVATORY_DEFAULT_SESSION, OBSERVATORY_SHAPE],
    ['Chapter 3', WHISPERING_HARBOR_PACK, HARBOR_DEFAULT_SESSION, HARBOR_SHAPE],
    ['Chapter 4', LANTERN_MARKET_PACK, LANTERN_DEFAULT_SESSION, LANTERN_SHAPE],
    ['Chapter 5', CLOUDBRIDGE_WEATHER_PACK, CLOUDBRIDGE_DEFAULT_SESSION, CLOUDBRIDGE_SHAPE],
    ['Chapter 6', FORGOTTEN_LETTERS_PACK, FORGOTTEN_DEFAULT_SESSION, FORGOTTEN_LETTERS_SHAPE]
] as const)('%s · default ten-page session', (_label, pack, pinned, shape) => {
    test('serves exactly these ten practice items, in this order: one per family, every mechanic, every objective', () => {
        expect(defaultSession(pack)).toEqual(pinned);
        const session = selectSessionItems(practiceOf(pack), 10);
        expect(session).toHaveLength(10);
        expect(new Set(session.map((entry) => entry.itemFamilyId)).size).toBe(10);
        expect(new Set(session.slice(0, 4).map((entry) => entry.interactionPayload?.kind)).size).toBe(4);
        expect(new Set(session.map((entry) => entry.interactionPayload?.kind)).size).toBe(4);
        // The whole chapter is taught in one sitting: every objective the pack practises appears at least once.
        expect(objectivesOf(session)).toEqual(objectivesOf(practiceOf(pack)));
        // Every objective the pack can later measure was practised first in this same session.
        const measured = pack.items.filter((entry) => entry.assessmentRole !== 'practice');
        measured.forEach((entry) => expect(session.some((served) => served.learningObjectiveId === entry.learningObjectiveId)).toBe(true));
        session.forEach((entry) => {
            expect(entry.assessmentRole).toBe('practice');
            expect(entry.supportLevel).toBe(1);
            expect(entry.interactionPayload?.kind).toBeTruthy();
        });
    });

    test('keeps the other practice items out of the default session as twin siblings and extra exposures', () => {
        const rest = practiceOf(pack).filter((entry) => !pinned.includes(entry.id));
        expect(rest).toHaveLength(shape.leftovers);
        // Nothing outside the ten is ever served, and nothing inside is duplicated by family.
        expect(new Set([...pinned, ...rest.map((entry) => entry.id)]).size).toBe(shape.practice);
        // At least two leftovers are true twins (same family) of a served item, ready for the Twin Verification Check.
        const twins = rest.filter((entry) => pack.items.some((served) => pinned.includes(served.id) && served.itemFamilyId === entry.itemFamilyId));
        expect(twins.length).toBeGreaterThanOrEqual(2);
        // Every leftover re-practises an objective the session already taught, so no objective depends on a leftover.
        const servedObjectives = objectivesOf(practiceOf(pack).filter((entry) => pinned.includes(entry.id)));
        rest.forEach((entry) => expect(servedObjectives.has(entry.learningObjectiveId)).toBe(true));
    });
});

describe('starter packs through the monster pipeline', () => {
    test('every monster in the five later chapters keeps its pack id, item id, and reviewed status', () => {
        NEW_CHAPTERS.forEach(({ pack, monsters }) => {
            const list = monsters();
            expect(list).toHaveLength(pack.items.length);
            list.forEach((monster) => {
                expect(monster.contentPackId).toBe(pack.packId);
                expect(pack.items.some((entry) => entry.id === monster.packItemId)).toBe(true);
                expect(['system-reviewed', 'educator-approved', 'educator-edited']).toContain(monster.reviewerStatus);
                expect(monster.learningObjectiveId).toBeTruthy();
            });
        });
    });
});

describe('unified Gremlin cause-tag taxonomy across the built-in curriculum (Red-Team P1-5)', () => {
    /** Every `(pack, item, option, entry)` coaching tuple the six chapters author. */
    const coachingEntries = ALL_PACKS.flatMap((pack) => pack.items.flatMap((item) =>
        Object.entries(item.distractorFeedback ?? {}).map(([option, entry]) => ({ pack, item, option, entry }))
    ));

    test('every authored coaching entry carries a cause tag that resolves to exactly one Gremlin, so no heatmap row is ever dropped', () => {
        expect(coachingEntries.length).toBeGreaterThanOrEqual(372);
        const unresolved = coachingEntries
            .filter(({ entry }) => !entry.causeTag || !gremlinForCauseTag(entry.causeTag))
            .map(({ pack, item, option }) => `${pack.packId}:${item.id}:${option}`);
        expect(unresolved).toEqual([]);
        coachingEntries.forEach(({ entry }) => {
            const owners = GREMLINS.filter((gremlin) => gremlin.causeTags.includes(entry.causeTag as string));
            expect(owners.length).toBe(1);
        });
    });

    test('preposition coaching uses the single canonical `preposition_place_time` tag; the legacy `preposition` spelling no longer splits the Signpost', () => {
        const legacy = coachingEntries.filter(({ entry }) => entry.causeTag === 'preposition');
        expect(legacy).toEqual([]);
        const canonical = coachingEntries.filter(({ entry }) => entry.causeTag === 'preposition_place_time');
        expect(canonical.length).toBe(57);
        canonical.forEach(({ item }) => {
            expect(gremlinForCauseTag('preposition_place_time')?.id).toBe('signpost');
            expect(gremlinForObjective(item.learningObjectiveId)?.id).toBe('signpost');
        });
    });

    test('the 27 authored `distractor_trap` entries are all the -ed-on-a-shape-shifter trap, which the Clock-Thief owns', () => {
        const traps = coachingEntries.filter(({ entry }) => entry.causeTag === 'distractor_trap');
        expect(traps).toHaveLength(27);
        traps.forEach(({ entry }) => {
            expect(entry.tip).toMatch(/shape-shift/i);
            expect(gremlinForCauseTag(entry.causeTag)?.id).toBe('clock-thief');
        });
        // 26 sit on past-tense items the Clock-Thief already owns; the one exception (`readed` on the Golden
        // present-routine Spot & Fix) is still the same overgeneralized -ed trap, so the tag stays coherent.
        const byObjective = traps.map(({ item }) => item.learningObjectiveId).reduce((counts, objectiveId) => ({ ...counts, [objectiveId]: (counts[objectiveId] ?? 0) + 1 }), {} as Record<string, number>);
        expect(byObjective).toEqual({ past_tense_basic: 26, present_simple: 1 });
        const presentTenseTrap = traps.filter(({ item }) => item.learningObjectiveId === 'present_simple');
        expect(presentTenseTrap.map(({ item, option }) => `${item.id}:${option}`)).toEqual(['present-reads-spot-fix:readed']);
        traps.filter(({ item }) => item.learningObjectiveId === 'past_tense_basic').forEach(({ item }) => {
            expect(item.gremlinId ?? gremlinForObjective(item.learningObjectiveId)?.id).toBe('clock-thief');
        });
    });
});

describe('built-in curriculum linguistic & answer-key polish (Red-Team P2-1)', () => {
    const EMAIL_LIKE = /@/;

    test('archive-prep-behind-transfer is a stem only `behind` can complete, with a leak-free span, explanation, and coaching that all agree', () => {
        const item = forgottenLettersItem('archive-prep-behind-transfer');
        // ids, roles, and invariants untouched.
        expect(item).toEqual(expect.objectContaining({
            id: 'archive-prep-behind-transfer',
            contextId: 'archive_prep_behind_context_3',
            itemFamilyId: 'family_preposition_place_behind',
            equivalenceGroup: 'equiv_behind_place',
            skillTag: 'preposition_place:behind',
            learningObjectiveId: 'preposition_place_time',
            assessmentRole: 'transfer',
            transferDistance: 'near',
            supportLevel: 0,
            reviewerStatus: 'system-reviewed',
            gremlinId: 'signpost',
            options: ['behind', 'between', 'on', 'in'],
            correctAnswer: 'behind'
        }));
        // The ambiguous coat-on-a-hook stem (where `on` is also grammatical) is gone: an umbrella stand cannot stand on or in a door.
        expect(item.question).toBe('Old Marlow\'s spare umbrella stood ___ the archive door. Choose the preposition for the place.');
        expect(item.question).not.toMatch(/hung his coat|hook/);
        expect(questionStemLeaksAnswer(item.question, 'behind')).toBe(false);
        expect(questionStemLeaksAnswer(item.hint ?? '', 'behind')).toBe(false);
        // Span = the completed stem; the explanation and every coaching entry describe the same umbrella scene.
        expect(item.sourceContextSpan).toBe('Old Marlow\'s spare umbrella stood behind the archive door.');
        expect(questionStemLeaksAnswer(item.sourceContextSpan, 'behind')).toBe(true);
        expect(item.explanation).toMatch(/umbrella/i);
        expect(item.explanation).not.toMatch(/coat/i);
        Object.values(item.distractorFeedback as Record<string, { tip: string; tipZh: string }>).forEach((entry) => {
            expect(entry.tip).toMatch(/umbrella/i);
            expect(entry.tip).not.toMatch(/\bcoat\b|hook/i);
            expect(entry.tipZh).toMatch(/雨伞/);
            expect(entry.tipZh).not.toMatch(/外套/);
            expect(entry.tip.length).toBeLessThanOrEqual(MAX_DISTRACTOR_TIP_CHARS);
            expect(`${entry.tip}${entry.tipZh}`).not.toMatch(EMAIL_LIKE);
        });
        // `on` is coached as wrong outright; nothing concedes that `on` could also be right.
        expect(item.distractorFeedback?.on?.tip).toMatch(/not on a door/);
    });

    test('archive-infer-missedtrain-evidence ends on a sentence consistent with locking up and leaving, mirrored by stem and passage segments', () => {
        const item = forgottenLettersItem('archive-infer-missedtrain-evidence');
        const payload = item.interactionPayload as EvidenceHighlightPayload;
        expect(payload.passageSegments).toHaveLength(3);
        expect(payload.passageSegments[2]).toBe('Taro locked the archive door and stepped out into the dusk.');
        expect(item.question).toContain(payload.passageSegments.join(' '));
        expect(item.question).not.toContain('lamp was still burning');
        expect(payload.passageSegments.join(' ')).not.toMatch(/lamp/);
        // The inference still rests on the first two sentences only.
        expect(payload.evidenceIndices).toEqual([0, 1]);
        expect(payload.scaffoldCandidateIndices).toEqual([0, 1, 2]);
        expect(item.sourceContextSpan).toBe(payload.passageSegments.slice(0, 2).join(' '));
        // The hint names what the passage says stood empty: the taxi rank, not the station.
        expect(item.hint).toBe('Connect the empty taxi rank and the walking boots.');
    });

    test('the Chapter 6 hints name what their passages actually say (address, stopped ferry)', () => {
        const smudged = forgottenLettersItem('archive-vocab-smudged-listen');
        expect(smudged.hint).toBe('Why would Clara need the lamp to read the address?');
        expect(smudged.sourceContextSpan).toContain('The address had smudged');
        expect(smudged.hint).not.toMatch(/town/);
        expect(questionStemLeaksAnswer(smudged.hint ?? '', smudged.correctAnswer)).toBe(false);

        const transfer = forgottenLettersItem('archive-infer-missedtrain-transfer');
        expect(transfer.hint).toBe('Connect the stopped ferry, the full bus, and the raincoat.');
        expect(transfer.sourceContextSpan).toContain('The ferry had stopped running for the night');
        expect(transfer.hint).not.toMatch(/empty ferry/);
    });

    test('archive-detail-postmark-evidence coaches the postmark (邮戳), never a postage stamp (邮票)', () => {
        const item = forgottenLettersItem('archive-detail-postmark-evidence');
        const tipsZh = Object.values(item.distractorFeedback as Record<string, { tipZh: string }>).map((entry) => entry.tipZh).join('\n');
        expect(tipsZh).toContain('邮戳');
        expect(tipsZh).not.toContain('邮票');
    });

    test('cloudbridge-past-kept-listen no longer stacks a finished adverb on a habitual one, and stem, span, audio, transcript, and coaching agree', () => {
        const item = cloudbridgeItem('cloudbridge-past-kept-listen');
        const payload = item.interactionPayload as ListenFirstPayload;
        expect(item.question).toBe('Last week, Rowan ___ (keep) the wind vane log up to date. Which verb completes the sentence?');
        expect(item.sourceContextSpan).toBe('Last week, Rowan kept the wind vane log up to date.');
        expect(payload.spokenText).toBe(item.sourceContextSpan);
        expect(payload.transcriptHint).toBe('Last week, Rowan ___ (keep) the wind vane log up to date.');
        expect(payload.transcriptHint).not.toContain('kept');
        const everything = [item.question, item.sourceContextSpan, item.explanation, item.hint ?? '', payload.spokenText, payload.transcriptHint,
            ...Object.values(item.distractorFeedback as Record<string, { tip: string; tipZh: string }>).flatMap((entry) => [entry.tip, entry.tipZh])].join('\n');
        expect(everything).not.toMatch(/every morning/);
        expect(everything).not.toMatch(/每天早晨/);
        expect(questionStemLeaksAnswer(item.question, 'kept')).toBe(false);
        expect(questionStemLeaksAnswer(item.sourceContextSpan, 'kept')).toBe(true);
        expect(item.distractorFeedback?.keeps?.tipZh).toContain('Last week 指向已经结束的那一周');
    });

    test('no Chinese coaching transliterates a character name anymore: Kai and Hana are spelled as in every other item', () => {
        const tipsZh = ALL_ITEMS.flatMap((item) => Object.values(item.distractorFeedback ?? {}).map((entry) => entry.tipZh ?? ''));
        expect(tipsZh.length).toBeGreaterThanOrEqual(372);
        expect(tipsZh.join('\n')).not.toMatch(/凯|哈娜|琳|诺拉|山姆|米娅|利奥|艾娃|塔罗|克拉拉|罗温/);
        const bell = lanternItem('lantern-detail-bell-evidence');
        expect(bell.distractorFeedback?.['a green paper lantern']?.tipZh).toContain('Kai 在墨水摊');
        expect(bell.distractorFeedback?.['a red ribbon']?.tipZh).toContain('Hana 的心愿丝带');
    });
});
