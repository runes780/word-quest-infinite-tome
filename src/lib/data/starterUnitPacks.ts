import { buildReviewedUnitPack, serializeUnitPack, unitPackToMonsters, type BuildReviewedUnitPackInput, type ReviewedUnitPack, type UnitPackMonster } from './unitPack';
import { GOLDEN_UNIT_PACK } from './goldenUnitPack';
import { BUILD_INSTRUCTION, CREATED_AT, IRREGULAR_PAST_HINT, type StarterItem } from './starterPackAuthoring';
import { LANTERN_MARKET_PACK } from './lanternMarketPack';
import { CLOUDBRIDGE_WEATHER_PACK } from './cloudbridgeWeatherPack';
import { FORGOTTEN_LETTERS_PACK } from './forgottenLettersPack';

/**
 * Starter Curriculum Storybook Packs · Pedagogy V2 / P11, V3 / Q02, Classroom Ecosystem V4 / R05.
 *
 * Chapter 1 is the Golden Pack (`goldenUnitPack.ts`). This file authors Chapters 2 and 3, re-exports
 * Chapters 4–6 from their own modules, and catalogues the whole ladder so a learner or teacher with no
 * API key has a six-chapter, 124-item library on two tracks:
 *
 *   Foundations Track (`track: 'foundations'`, `gradeBand: 'upper-primary'`):
 *   2. Moonlit Botanical Observatory — routines (third-person -s), place/time prepositions,
 *      vocabulary in context, reading for detail, with pronoun / inference / past-tense coverage.
 *   3. Harbor of Whispering Maps — pronoun reference, reading inference, and irregular past verbs
 *      (`found`, `took`, `gave`) with the overgeneralized forms (`finded`, `taked`, `gaved`) planted
 *      as traps beside one regular `-ed` verb, so both moves are taught together (P02).
 *   4. Lantern Market of Irregular Verbs — four more shape-shifters (`made`, `wrote`, `bought`,
 *      `came`) with their `-ed` traps, plus the reviewed `day-1` / `day-7` / `transfer` items that
 *      complete the offline Gold-Seal matrix for all seven objectives (V3 / Q02). Authored in
 *      `lanternMarketPack.ts` and re-exported here; the shared authoring primitives live in
 *      `starterPackAuthoring.ts`.
 *
 *   Bridge Track (`track: 'bridge'`, `gradeBand: 'bridge'`, lower-secondary / CEFR A2 → B1; V4 / R05):
 *   5. Cloudbridge Weather Station — four shape-shifters (`flew`, `knew`, `kept`, `told`) with their
 *      `-ed` traps, a routine, the place preposition `beside`, and pronouns that sit across a clause.
 *   6. Archive of Forgotten Letters — two shape-shifters (`sent`, `brought`) with their `-ed` traps, a
 *      routine, the place preposition `behind`, pronouns across clauses and to a thing, and three-sentence
 *      detail / inference passages.
 *
 *   Both Bridge chapters are authored in `cloudbridgeWeatherPack.ts` and `forgottenLettersPack.ts` and
 *   re-exported here. Their measurement items widen the Gold-Seal matrix with a second family per slot;
 *   the four Foundations chapters alone already complete it, so no slot depends on a Bridge chapter.
 *
 * Every item is synthetic and original; nothing resembles a real student, class, or textbook
 * passage. Every pack is built through `buildReviewedUnitPack` with
 * `reviewerStatus: 'system-reviewed'`, so `validateUnitPack` runs on load: an answer-leaking
 * grammar stem, a broken key, a malformed mechanic payload, or an unreviewed measurement item
 * throws here instead of ever reaching a learner.
 *
 * Authoring rules mirrored from the Golden Pack:
 *  - A grammar-form stem never prints its answer (base form in parentheses, or a cue only).
 *  - Every hint avoids the answer; every explanation names the clue; every `sourceContextSpan`
 *    is the grounding sentence with the real answer for review and repair clozes.
 *  - Mechanic items keep a self-contained standard stem: the interaction component is an alternate
 *    renderer, and the stem is what the text-only SRS re-serve shows.
 *  - Trap tiles in a Sentence Builder (`distractorTiles`, P10) are always a coached wrong option of
 *    a sibling Spot & Fix item of the same construct, so a trap is a real misconception, never a
 *    random word. `tiles` stays an exact permutation of `correctOrder`.
 *  - Irregular Spot & Fix items opt into `allowFreeInput` (P10): at support level 0 the learner types
 *    the fix from memory; a typed trap (`finded`) still meets its authored coaching.
 *
 * Author order matters: a free-play session is `selectSessionItems(practice, 10)`, which takes one
 * item per content family, always the scarcest mechanic first and author order as the tie-break.
 * The practice items are therefore interleaved so the default ten-page session covers every
 * objective in the pack (the exact session is pinned in `starterUnitPacks.test.ts`); the remaining
 * items stay available as Twin Verification Check siblings and as Evidence Expedition node items.
 */

export {
    LANTERN_MARKET_PACK,
    LANTERN_MARKET_PACK_ID,
    LANTERN_MARKET_PACK_ITEM_COUNT,
    LANTERN_MARKET_PACK_JSON,
    lanternMarketMonsters
} from './lanternMarketPack';

// Chapters 5 and 6 · Bridge Track (Classroom Ecosystem V4 / R05), authored in their own modules.
export {
    CLOUDBRIDGE_WEATHER_PACK,
    CLOUDBRIDGE_WEATHER_PACK_ID,
    CLOUDBRIDGE_WEATHER_PACK_ITEM_COUNT,
    CLOUDBRIDGE_WEATHER_PACK_JSON,
    cloudbridgeWeatherMonsters
} from './cloudbridgeWeatherPack';
export {
    FORGOTTEN_LETTERS_PACK,
    FORGOTTEN_LETTERS_PACK_ID,
    FORGOTTEN_LETTERS_PACK_ITEM_COUNT,
    FORGOTTEN_LETTERS_PACK_JSON,
    forgottenLettersMonsters
} from './forgottenLettersPack';

// ---------------------------------------------------------------------------
// Chapter 2 · Moonlit Botanical Observatory
// ---------------------------------------------------------------------------

export const MOONLIT_OBSERVATORY_PACK_ID = 'starter-moonlit-observatory';

const OBSERVATORY_ITEMS: StarterItem[] = [
    // --- Default-session order (0–9): one item per family, scarcest mechanic first --------------
    {
        // Present routine #1 (Echo-Skip skips the -s). P10 free-production ladder at support level 0.
        id: 'observatory-waters-spot-fix',
        type: 'grammar',
        question: 'Every evening, Nora ___ (water) the moon-blooms. Choose the correct verb form.',
        options: ['waters', 'water', 'watered', 'watering'],
        correctAnswer: 'waters',
        explanation: 'Nora is one person in a daily routine, so the verb needs an -s: waters.',
        hint: 'Check who does the action.',
        skillTag: 'present_simple:daily_watering',
        questionMode: 'typing',
        learningObjectiveId: 'present_simple',
        assessmentRole: 'practice',
        sourceContextSpan: 'Every evening, Nora waters the moon-blooms.',
        itemFamilyId: 'family_present_routine_waters',
        contextId: 'observatory_present_waters_context_1',
        equivalenceGroup: 'equiv_present_routine_waters_s',
        gremlinId: 'echo-skip',
        interactionPayload: { kind: 'spot-fix', tokens: ['Every', 'evening', 'Nora', 'water', 'the', 'moon-blooms', '.'], bugIndex: 3, correctFix: 'waters', fixOptions: ['waters', 'water', 'watered', 'watering'], clueIndex: 1, gremlinId: 'echo-skip', allowFreeInput: true },
        distractorFeedback: {
            water: { causeTag: 'spelling_or_form', tip: 'Water is the base form, used with I/you/we/they. Nora is one person and this is her routine, so the verb needs an -s.', tipZh: 'water 是动词原形，和 I/you/we/they 搭配。Nora 是一个人，这是她的日常习惯，所以动词要加 -s。' },
            watered: { causeTag: 'tense_confusion', tip: 'Watered is the past form. Every evening describes a habit that repeats, so it lives in the present.', tipZh: 'watered 是过去式。Every evening 描述反复发生的习惯，所以用现在时。' },
            watering: { causeTag: 'spelling_or_form', tip: 'Watering needs a helper verb: is watering. The sentence has no is, so the simple present form fits best.', tipZh: 'watering 需要帮手：is watering。句子里没有 is，所以用一般现在时最合适。' }
        }
    },
    {
        // Reading inference: a dark path and two lanterns with checked oil.
        id: 'observatory-infer-lantern-evidence',
        type: 'reading',
        question: 'Read: "The path to the glasshouse turns dark at five. Nora packed two lanterns and checked their oil before leaving." What can you infer?',
        options: ['Nora expects to walk back in the dark.', 'Nora is afraid of the moon-blooms.', 'The glasshouse is closed today.', 'Nora lost her lanterns.'],
        correctAnswer: 'Nora expects to walk back in the dark.',
        explanation: 'A dark path plus two lanterns with checked oil are clues that Nora expects to walk back in the dark.',
        hint: 'Connect the dark path and the lanterns.',
        skillTag: 'reading_inference:lanterns',
        questionMode: 'choice',
        learningObjectiveId: 'reading_inference',
        assessmentRole: 'practice',
        sourceContextSpan: 'The path to the glasshouse turns dark at five. Nora packed two lanterns and checked their oil before leaving.',
        itemFamilyId: 'family_inference_dark_path',
        contextId: 'observatory_infer_lantern_context_1',
        equivalenceGroup: 'equiv_dark_path_lanterns',
        gremlinId: 'fog-clue',
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['The path to the glasshouse turns dark at five.', 'Nora packed two lanterns and checked their oil before leaving.', 'She hummed as she closed the gate.'], evidenceIndices: [0, 1], scaffoldCandidateIndices: [0, 1, 2] },
        distractorFeedback: {
            'Nora is afraid of the moon-blooms.': { causeTag: 'inference_gap', tip: 'Nothing in the story says Nora is afraid of the flowers. She packed lanterns for light, not to keep the blooms away.', tipZh: '故事里没有说 Nora 害怕花。她带灯笼是为了照明，不是为了赶走花。' },
            'The glasshouse is closed today.': { causeTag: 'inference_gap', tip: 'The story never says the glasshouse is closed. Nora is on her way there with lanterns, so she expects it to be open.', tipZh: '故事里没有说温室关门了。Nora 正带着灯笼去那里，说明她预期它是开着的。' },
            'Nora lost her lanterns.': { causeTag: 'inference_gap', tip: 'Nora packed her lanterns and checked their oil, so she has them. The clues point to a dark walk, not a lost lantern.', tipZh: 'Nora 装好了灯笼还检查了灯油，所以灯笼在她手里。线索指向走夜路，而不是丢了灯笼。' }
        }
    },
    {
        // Present routine #2 as a Listen First retrieval: hear who does the action before reading it.
        id: 'observatory-opens-listen',
        type: 'grammar',
        question: 'At dawn, the glasshouse ___ (open) its silver doors. Which verb completes the sentence?',
        options: ['opens', 'open', 'opened', 'opening'],
        correctAnswer: 'opens',
        explanation: 'The glasshouse is one thing in a daily routine, so the verb needs an -s: opens.',
        hint: 'Check who or what does the action.',
        skillTag: 'present_simple:daily_opening',
        questionMode: 'choice',
        learningObjectiveId: 'present_simple',
        assessmentRole: 'practice',
        sourceContextSpan: 'At dawn, the glasshouse opens its silver doors.',
        itemFamilyId: 'family_present_routine_opens',
        contextId: 'observatory_present_opens_context_1',
        equivalenceGroup: 'equiv_present_routine_opens_s',
        gremlinId: 'echo-skip',
        interactionPayload: { kind: 'listen-first', spokenText: 'At dawn, the glasshouse opens its silver doors.', transcriptHint: 'At dawn, the glasshouse ___ (open) its silver doors.', hideTextByDefault: true },
        distractorFeedback: {
            open: { causeTag: 'spelling_or_form', tip: 'Open is the base form for I/you/we/they. The glasshouse is one thing in a daily routine, so the verb needs an -s.', tipZh: 'open 是搭配 I/you/we/they 的原形。The glasshouse 是单数且每天如此，动词要加 -s。' },
            opened: { causeTag: 'tense_confusion', tip: 'Opened is the past tense. At dawn describes a routine that repeats every morning, so it stays in the present.', tipZh: 'opened 是过去式。At dawn 描述每天清晨重复的习惯，所以用一般现在时。' },
            opening: { causeTag: 'spelling_or_form', tip: 'Opening needs a helper verb like is opening. Without is, use the simple present third-person form.', tipZh: 'opening 需要帮手动词（如 is opening）。句中没有 is，要用一般现在时第三人称单数形式。' }
        }
    },
    {
        // Sentence Builder with the Signpost's two traps (`in`, `on`) mixed into the clock-time pool.
        id: 'observatory-prep-at-build',
        type: 'grammar',
        question: `${BUILD_INSTRUCTION} Think about clock times.`,
        options: ['The glasshouse opens at six o’clock.', 'The glasshouse opens in six o’clock.', 'The glasshouse opens on six o’clock.', 'The glasshouse open at six o’clock.'],
        correctAnswer: 'The glasshouse opens at six o’clock.',
        explanation: 'Use at before a clock time such as six o’clock, and opens for one thing in a routine.',
        hint: 'Think about clock times.',
        skillTag: 'preposition_time:at',
        questionMode: 'typing',
        learningObjectiveId: 'preposition_place_time',
        assessmentRole: 'practice',
        sourceContextSpan: 'The glasshouse opens at six o’clock.',
        itemFamilyId: 'family_preposition_clock_at',
        contextId: 'observatory_prep_at_context_1',
        equivalenceGroup: 'equiv_at_clock_time',
        gremlinId: 'signpost',
        interactionPayload: { kind: 'sentence-build', tiles: ['o’clock', 'opens', 'The', 'at', 'glasshouse', 'six', '.'], correctOrder: ['The', 'glasshouse', 'opens', 'at', 'six', 'o’clock', '.'], distractorTiles: ['in', 'on'] },
        distractorFeedback: {
            'The glasshouse opens in six o’clock.': { causeTag: 'preposition_place_time', tip: 'In is for longer periods such as months or seasons. An exact clock time uses at.', tipZh: 'in 用于月份或季节等较长时间段。具体的钟点前面要用 at。' },
            'The glasshouse opens on six o’clock.': { causeTag: 'preposition_place_time', tip: 'On is for days and dates (on Friday). Exact clock times take at instead of on.', tipZh: 'on 用于星期和日期（on Friday）。具体钟点要用 at，不用 on。' },
            'The glasshouse open at six o’clock.': { causeTag: 'spelling_or_form', tip: 'The glasshouse is one thing in a daily routine, so the verb open is missing its third-person -s.', tipZh: 'The glasshouse 是单数且每天如此，动词 open 少了第三人称单数 -s。' }
        }
    },
    {
        // Regular past tense coverage: the Clock-Thief steals the -ed from plant.
        id: 'observatory-past-planted-listen',
        type: 'grammar',
        question: 'Last week, Sam ___ (plant) a silver fern beside the dome. Choose the correct past-tense verb.',
        options: ['planted', 'plant', 'plants', 'planting'],
        correctAnswer: 'planted',
        explanation: 'Last week signals the past, so planted is the past form of plant.',
        hint: 'Find the past-time word first.',
        skillTag: 'past_tense:regular_planted',
        questionMode: 'choice',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Last week, Sam planted a silver fern beside the dome.',
        itemFamilyId: 'family_past_regular_planted',
        contextId: 'observatory_past_planted_context_1',
        equivalenceGroup: 'equiv_past_regular_planted_ed',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'listen-first', spokenText: 'Last week, Sam planted a silver fern beside the dome.', transcriptHint: 'Last week, Sam ___ (plant) a silver fern beside the dome.', hideTextByDefault: true },
        distractorFeedback: {
            plant: { causeTag: 'tense_confusion', tip: 'Plant is the base form. Last week is a past-time clue, so this regular verb needs its -ed back.', tipZh: 'plant 是动词原形。Last week 是过去时间线索，这个规则动词要把 -ed 加回去。' },
            plants: { causeTag: 'tense_confusion', tip: 'Plants is the present habit form (Sam plants every week). Last week points to a finished action, so plants cannot fit.', tipZh: 'plants 是现在习惯形式（Sam plants every week）。Last week 指向已经结束的动作，所以 plants 不合适。' },
            planting: { causeTag: 'tense_confusion', tip: 'Planting needs a helper verb: was planting. Last week means the action is finished, so use the past form.', tipZh: 'planting 需要帮手：was planting。Last week 说明动作已经完成，所以用过去式。' }
        }
    },
    {
        // Reading for detail: the Fog-Clue hides the proof sentence that states the place.
        id: 'observatory-detail-fern-evidence',
        type: 'reading',
        question: 'Read: "Nora lifted the fern leaves one by one. Under the fern lay a small glass key. It gleamed in the moonlight." Where was the glass key?',
        options: ['under the fern', 'in the watering can', 'on the star chart', 'beside the lantern'],
        correctAnswer: 'under the fern',
        explanation: 'The second sentence directly states that the glass key lay under the fern.',
        hint: 'Find the sentence about the glass key.',
        skillTag: 'reading_detail:location',
        questionMode: 'choice',
        learningObjectiveId: 'reading_detail',
        assessmentRole: 'practice',
        sourceContextSpan: 'Under the fern lay a small glass key.',
        itemFamilyId: 'family_reading_place_fern',
        contextId: 'observatory_detail_fern_context_1',
        equivalenceGroup: 'equiv_find_stated_place',
        gremlinId: 'fog-clue',
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['Nora lifted the fern leaves one by one.', 'Under the fern lay a small glass key.', 'It gleamed in the moonlight.'], evidenceIndices: [1], scaffoldCandidateIndices: [0, 1, 2] },
        distractorFeedback: {
            'in the watering can': { causeTag: 'reading_detail', tip: 'A watering can fits a garden, but this passage never mentions one. Check the opening words of sentence two.', tipZh: '洒水壶听起来像花园里的物品，但短文里并没有提到它。看第二句开头的位置词。' },
            'on the star chart': { causeTag: 'reading_detail', tip: 'No star chart appears in these three sentences. Re-read sentence two where the glass key is named.', tipZh: '这三句话里没有提到星图。重读提到玻璃钥匙的第二句。' },
            'beside the lantern': { causeTag: 'reading_detail', tip: 'The lantern is not in this passage; only moonlight is mentioned. Check sentence two for the exact hiding place.', tipZh: '这段短文没有提到灯笼，只提到了月光。看第二句写出的确切位置。' }
        }
    },
    {
        // Vocabulary in context: the Word-Swap muddles `dew`; the wet paths are the clue.
        id: 'observatory-vocab-dew-listen',
        type: 'vocab',
        question: 'Read: "Cold dew covered every leaf at dawn, and the paths were wet." What does dew mean here?',
        options: ['tiny drops of water', 'a kind of flower', 'a warm light', 'a strong wind'],
        correctAnswer: 'tiny drops of water',
        explanation: 'The leaves were covered and the paths were wet, so dew means tiny drops of water.',
        hint: 'What makes leaves and paths wet in the morning?',
        skillTag: 'vocab_context:dew',
        questionMode: 'choice',
        learningObjectiveId: 'vocab_context_meaning',
        assessmentRole: 'practice',
        sourceContextSpan: 'Cold dew covered every leaf at dawn, and the paths were wet.',
        itemFamilyId: 'family_vocab_dew_context',
        contextId: 'observatory_vocab_dew_context_1',
        equivalenceGroup: 'equiv_dew_water_drops',
        gremlinId: 'word-swap',
        interactionPayload: { kind: 'listen-first', spokenText: 'Cold dew covered every leaf at dawn, and the paths were wet.', transcriptHint: 'Cold dew covered every leaf at dawn, and the paths were wet. Here dew means ___.', hideTextByDefault: true },
        distractorFeedback: {
            'a kind of flower': { causeTag: 'vocab_meaning', tip: 'A flower would not make the paths wet. Notice the two clues: "cold" and "the paths were wet".', tipZh: '花不会把小路弄湿。注意两条线索：“cold”和“the paths were wet”。' },
            'a warm light': { causeTag: 'vocab_meaning', tip: 'The sentence says the dew was cold and left the paths wet, so it cannot be warm light.', tipZh: '句子说它是冰凉的，还把小路弄湿了，所以不可能是温暖的光。' },
            'a strong wind': { causeTag: 'vocab_meaning', tip: 'Wind blows leaves around; it does not cover every leaf and make paths wet at dawn.', tipZh: '风会吹动树叶，而不会覆盖每片叶子并把清晨的小路弄湿。' }
        }
    },
    {
        // Sentence Builder for `in` + month: the day and clock-time prepositions are the traps.
        id: 'observatory-prep-in-build',
        type: 'grammar',
        question: `${BUILD_INSTRUCTION} Think about months.`,
        options: ['The moon-blooms open in June.', 'The moon-blooms open on June.', 'The moon-blooms open at June.', 'The moon-blooms in June open.'],
        correctAnswer: 'The moon-blooms open in June.',
        explanation: 'Months take the preposition in, so the sentence is The moon-blooms open in June.',
        hint: 'Think about months.',
        skillTag: 'preposition_time:in_month',
        questionMode: 'typing',
        learningObjectiveId: 'preposition_place_time',
        assessmentRole: 'practice',
        sourceContextSpan: 'The moon-blooms open in June.',
        itemFamilyId: 'family_preposition_month_in',
        contextId: 'observatory_prep_in_context_1',
        equivalenceGroup: 'equiv_in_month',
        gremlinId: 'signpost',
        interactionPayload: { kind: 'sentence-build', tiles: ['June', 'open', 'The', 'in', 'moon-blooms', '.'], correctOrder: ['The', 'moon-blooms', 'open', 'in', 'June', '.'], distractorTiles: ['on', 'at'] },
        distractorFeedback: {
            'The moon-blooms open on June.': { causeTag: 'preposition_place_time', tip: 'On is for single days and dates (on June 5th). A whole month takes in.', tipZh: 'on 用于具体的某一天或日期（on June 5th）。整月前面要用 in。' },
            'The moon-blooms open at June.': { causeTag: 'preposition_place_time', tip: 'At is for exact clock times (at six o’clock). A month is a longer period, so it takes in.', tipZh: 'at 用于具体钟点（at six o’clock）。月份是较长的时间段，要用 in。' },
            'The moon-blooms in June open.': { causeTag: 'spelling_or_form', tip: 'Keep the subject and verb together first, then place the month phrase (in June) at the end.', tipZh: '先让主语和动词连在一起，再把月份短语（in June）放在句尾。' }
        }
    },
    {
        // Place preposition `under`: the only place preposition in the pack, beside three time ones.
        id: 'observatory-prep-under-spot-fix',
        type: 'grammar',
        question: 'Nora found a glass key ___ the fern. Choose the preposition for the place.',
        options: ['under', 'in', 'on', 'at'],
        correctAnswer: 'under',
        explanation: 'Under tells where something is: the key was beneath the fern leaves.',
        hint: 'Think about where something is.',
        skillTag: 'preposition_place:under',
        questionMode: 'typing',
        learningObjectiveId: 'preposition_place_time',
        assessmentRole: 'practice',
        sourceContextSpan: 'Nora found a glass key under the fern.',
        itemFamilyId: 'family_preposition_place_under',
        contextId: 'observatory_prep_under_context_1',
        equivalenceGroup: 'equiv_under_place',
        gremlinId: 'signpost',
        interactionPayload: { kind: 'spot-fix', tokens: ['Nora', 'found', 'a', 'glass', 'key', 'on', 'the', 'fern', '.'], bugIndex: 5, correctFix: 'under', fixOptions: ['under', 'in', 'on', 'at'], clueIndex: 7, gremlinId: 'signpost' },
        distractorFeedback: {
            in: { causeTag: 'preposition_place_time', tip: 'In is for being inside something (in the jar). The key was beneath the fern leaves, not inside it, so under fits.', tipZh: 'in 表示在……里面（in the jar）。钥匙在蕨叶下面，不是里面，所以用 under。' },
            on: { causeTag: 'preposition_place_time', tip: 'On is for resting on a surface (on the table). The key was below the leaves, not on top, so under fits.', tipZh: 'on 表示在……上面（on the table）。钥匙在叶子下面，不是上面，所以用 under。' },
            at: { causeTag: 'preposition_place_time', tip: 'At is for a point or a place in general (at the door). Here the sentence says exactly where: beneath the fern, so under fits.', tipZh: 'at 表示大致的地点（at the door）。这里要说清楚具体位置：在蕨叶下面，所以用 under。' }
        }
    },
    {
        // Pronoun reference: the Mirror-Trick jingles Nora and Sam around the word He.
        id: 'observatory-pronoun-he-evidence',
        type: 'reading',
        question: 'Read: "Nora held the lantern while Sam polished the glass key. He tucked it into his pocket and smiled." Who does He refer to?',
        options: ['Sam', 'Nora', 'the glass key', 'the lantern'],
        correctAnswer: 'Sam',
        explanation: 'He points back to Sam, the person who polished the key and tucked it away.',
        hint: 'Look for the person who polished the key.',
        skillTag: 'pronoun_reference:he',
        questionMode: 'choice',
        learningObjectiveId: 'pronoun_reference',
        assessmentRole: 'practice',
        sourceContextSpan: 'Nora held the lantern while Sam polished the glass key. He tucked it into his pocket and smiled.',
        itemFamilyId: 'family_pronoun_subject_he',
        contextId: 'observatory_pronoun_he_context_1',
        equivalenceGroup: 'equiv_he_named_person',
        gremlinId: 'mirror-trick',
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['Nora held the lantern while Sam polished the glass key.', 'He tucked it into his pocket and smiled.', 'Then the key began to glow.'], evidenceIndices: [0, 1], scaffoldCandidateIndices: [0, 1, 2] },
        distractorFeedback: {
            Nora: { causeTag: 'pronoun_reference', tip: 'Nora is holding the lantern, not polishing. He points to the person who did the polishing and tucked the key away: Sam.', tipZh: 'Nora 提着灯笼，没有擦钥匙。He 指向擦钥匙并把钥匙收好的那个人：Sam。' },
            'the glass key': { causeTag: 'pronoun_reference', tip: 'The glass key cannot tuck anything into a pocket. He is a person, so look for the person who polished the key.', tipZh: '玻璃钥匙不可能把东西放进口袋。He 指人，所以找擦钥匙的那个人。' },
            'the lantern': { causeTag: 'pronoun_reference', tip: 'The lantern is a thing Nora holds. He replaces the name of a person, and that person is Sam.', tipZh: '灯笼是 Nora 拿着的东西。He 代替的是人名，这个人就是 Sam。' }
        }
    },

    // --- Twin siblings and expedition items (10–13) ------------------------------------------
    {
        // Preposition `on` for a day: the Signpost spun every day-marker the same way.
        id: 'observatory-prep-on-evidence',
        type: 'grammar',
        question: 'Choose the preposition for a day such as Friday.',
        options: ['on', 'in', 'at', 'under'],
        correctAnswer: 'on',
        explanation: 'Days such as Friday take the preposition on.',
        hint: 'Think about days and dates.',
        skillTag: 'preposition_time:on_day',
        questionMode: 'choice',
        learningObjectiveId: 'preposition_place_time',
        assessmentRole: 'practice',
        sourceContextSpan: 'Sam checks the star charts on Friday.',
        itemFamilyId: 'family_preposition_day_on',
        contextId: 'observatory_prep_on_context_1',
        equivalenceGroup: 'equiv_on_day',
        gremlinId: 'signpost',
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['Sam checks the star charts on Friday.', 'Nora waters the seedlings on Monday.', 'The glasshouse is closed on Sunday.'], evidenceIndices: [0, 1, 2], scaffoldCandidateIndices: [0, 1, 2], followUpPrompt: 'Which preposition goes before a day?' },
        distractorFeedback: {
            in: { causeTag: 'preposition_place_time', tip: 'In is for longer periods: in June, in summer, in the morning. Friday is a single day, and days take on.', tipZh: 'in 用于较长的时间段：in June、in summer、in the morning。Friday 是具体的一天，星期用 on。' },
            at: { causeTag: 'preposition_place_time', tip: 'At is for exact clock times: at six o’clock. Friday is a day, not a clock time, so it takes on.', tipZh: 'at 用于具体的钟点：at six o’clock。Friday 是星期，不是钟点，所以用 on。' },
            under: { causeTag: 'preposition_place_time', tip: 'Under tells where something is (under the desk), not when. This sentence is about time, and days take on.', tipZh: 'under 表示位置（under the desk），不表示时间。这句话说的是时间，星期用 on。' }
        }
    },
    {
        // Present routine #3: a weekly routine with its own clue word (Every Friday).
        id: 'observatory-checks-spot-fix',
        type: 'grammar',
        question: 'Every Friday, Sam ___ (check) the star charts. Choose the correct verb form.',
        options: ['checks', 'check', 'checked', 'checking'],
        correctAnswer: 'checks',
        explanation: 'Sam is one person and this is a weekly routine, so the verb needs an -s: checks.',
        hint: 'Check who does the action.',
        skillTag: 'present_simple:daily_star_charts',
        questionMode: 'typing',
        learningObjectiveId: 'present_simple',
        assessmentRole: 'practice',
        sourceContextSpan: 'Every Friday, Sam checks the star charts.',
        itemFamilyId: 'family_present_routine_checks',
        contextId: 'observatory_present_checks_context_1',
        equivalenceGroup: 'equiv_present_routine_checks_s',
        gremlinId: 'echo-skip',
        interactionPayload: { kind: 'spot-fix', tokens: ['Every', 'Friday', 'Sam', 'check', 'the', 'star', 'charts', '.'], bugIndex: 3, correctFix: 'checks', fixOptions: ['checks', 'check', 'checked', 'checking'], clueIndex: 1, gremlinId: 'echo-skip' },
        distractorFeedback: {
            check: { causeTag: 'spelling_or_form', tip: 'Check is the base form, used with I/you/we/they. Sam is one person in a weekly routine, so the verb needs an -s.', tipZh: 'check 是动词原形，和 I/you/we/they 搭配。Sam 是一个人，这是每周的习惯，所以动词要加 -s。' },
            checked: { causeTag: 'tense_confusion', tip: 'Checked is the past form. Every Friday describes a habit that repeats, so it lives in the present.', tipZh: 'checked 是过去式。Every Friday 描述反复发生的习惯，所以用现在时。' },
            checking: { causeTag: 'spelling_or_form', tip: 'Checking needs a helper verb: is checking. The sentence has no is, so the simple present form fits best.', tipZh: 'checking 需要帮手：is checking。句子里没有 is，所以用一般现在时最合适。' }
        }
    },
    {
        // Spot & Fix sibling of the clock-time Sentence Builder: same construct, different sentence shape.
        id: 'observatory-prep-at-spot-fix',
        type: 'grammar',
        question: 'The glasshouse opens ___ six o’clock. Choose the preposition for the clock time.',
        options: ['at', 'in', 'on', 'under'],
        correctAnswer: 'at',
        explanation: 'Use at before a clock time such as six o’clock.',
        hint: 'Think about clock times.',
        skillTag: 'preposition_time:at',
        questionMode: 'typing',
        learningObjectiveId: 'preposition_place_time',
        assessmentRole: 'practice',
        sourceContextSpan: 'The glasshouse opens at six o’clock.',
        itemFamilyId: 'family_preposition_clock_at',
        contextId: 'observatory_prep_at_context_2',
        equivalenceGroup: 'equiv_at_clock_time',
        gremlinId: 'signpost',
        interactionPayload: { kind: 'spot-fix', tokens: ['The', 'glasshouse', 'opens', 'in', 'six', 'o’clock', '.'], bugIndex: 3, correctFix: 'at', fixOptions: ['at', 'in', 'on', 'under'], clueIndex: 5, gremlinId: 'signpost' },
        distractorFeedback: {
            in: { causeTag: 'preposition_place_time', tip: 'In is for longer periods: in June, in summer, in the morning. Six o’clock is an exact clock time, and clock times take at.', tipZh: 'in 用于较长的时间段：in June、in summer、in the morning。six o’clock 是具体的钟点，钟点用 at。' },
            on: { causeTag: 'preposition_place_time', tip: 'On is for days and dates: on Friday, on June 5th. Six o’clock is a clock time, not a day, so it takes at.', tipZh: 'on 用于星期和日期：on Friday、on June 5th。six o’clock 是钟点，不是日期，所以用 at。' },
            under: { causeTag: 'preposition_place_time', tip: 'Under tells where something is (under the desk), not when. This sentence is about time, and clock times take at.', tipZh: 'under 表示位置（under the desk），不表示时间。这句话说的是时间，钟点用 at。' }
        }
    },
    {
        // Sentence Builder sibling of the watering Spot & Fix: the Echo-Skip's bare `water` is the trap.
        id: 'observatory-waters-build',
        type: 'grammar',
        question: `${BUILD_INSTRUCTION} Start with the time phrase.`,
        options: ['Every evening Nora waters the moon-blooms.', 'Nora every evening waters the moon-blooms.', 'Every evening waters Nora the moon-blooms.', 'Every evening Nora water the moon-blooms.'],
        correctAnswer: 'Every evening Nora waters the moon-blooms.',
        explanation: 'The time phrase comes first, then Nora, then the routine verb waters.',
        hint: 'Begin with the time phrase, then the subject.',
        skillTag: 'present_simple:daily_watering',
        questionMode: 'typing',
        learningObjectiveId: 'present_simple',
        assessmentRole: 'practice',
        sourceContextSpan: 'Every evening, Nora waters the moon-blooms.',
        itemFamilyId: 'family_present_routine_waters',
        contextId: 'observatory_present_waters_context_2',
        equivalenceGroup: 'equiv_present_routine_waters_s',
        gremlinId: 'echo-skip',
        interactionPayload: { kind: 'sentence-build', tiles: ['moon-blooms', 'Nora', 'waters', 'the', 'Every', 'evening', '.'], correctOrder: ['Every', 'evening', 'Nora', 'waters', 'the', 'moon-blooms', '.'], distractorTiles: ['water'] },
        distractorFeedback: {
            'Nora every evening waters the moon-blooms.': { causeTag: 'spelling_or_form', tip: 'Put Every evening at the start, then keep Nora and the verb right next to each other.', tipZh: '把 Every evening 放在句首，让 Nora 和动词紧挨着。' },
            'Every evening waters Nora the moon-blooms.': { causeTag: 'spelling_or_form', tip: 'After the time phrase, put the subject (Nora) before the verb in an English statement.', tipZh: '英文陈述句里，时间短语后面要先写主语（Nora），再写动词。' },
            'Every evening Nora water the moon-blooms.': { causeTag: 'spelling_or_form', tip: 'Nora is one person in a daily routine, so the bare verb water is missing its third-person -s.', tipZh: 'Nora 是一个人且每天如此，原形 water 少了第三人称单数 -s。' }
        }
    },

    // --- Reviewed probes and transfer (4) -----------------------------------------------------
    {
        id: 'observatory-waters-day-1',
        type: 'grammar',
        question: 'Every morning, Sam ___ (water) the seedlings. Choose the correct verb form.',
        options: ['waters', 'water', 'watered', 'watering'],
        correctAnswer: 'waters',
        explanation: 'Sam is one person in a daily routine, so waters completes the sentence.',
        hint: 'Check who does the action.',
        skillTag: 'present_simple:daily_watering',
        questionMode: 'choice',
        learningObjectiveId: 'present_simple',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-1',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'Every morning, Sam waters the seedlings.',
        itemFamilyId: 'family_present_routine_waters',
        contextId: 'observatory_present_waters_context_3',
        equivalenceGroup: 'equiv_present_routine_waters_s',
        gremlinId: 'echo-skip',
        distractorFeedback: {
            water: { causeTag: 'spelling_or_form', tip: 'Water is the base form. Sam is one person in a routine, so the verb needs an -s.', tipZh: 'water 是动词原形。Sam 是一个人，日常习惯，动词要加 -s。' },
            watered: { causeTag: 'tense_confusion', tip: 'Watered is the past form. Every morning is a habit, so it lives in the present.', tipZh: 'watered 是过去式。Every morning 是习惯，所以用现在时。' },
            watering: { causeTag: 'spelling_or_form', tip: 'Watering needs a helper verb: is watering. There is no is here, so the simple present form fits.', tipZh: 'watering 需要帮手：is watering。这里没有 is，所以用一般现在时。' }
        }
    },
    {
        id: 'observatory-prep-in-day-7',
        type: 'grammar',
        question: 'The star show begins ___ July. Choose the preposition for the month.',
        options: ['in', 'on', 'at', 'under'],
        correctAnswer: 'in',
        explanation: 'July is a month, and months take the preposition in.',
        hint: 'Think about months.',
        skillTag: 'preposition_time:in_month',
        questionMode: 'choice',
        learningObjectiveId: 'preposition_place_time',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-7',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'The star show begins in July.',
        itemFamilyId: 'family_preposition_month_in',
        contextId: 'observatory_prep_in_context_2',
        equivalenceGroup: 'equiv_in_month',
        gremlinId: 'signpost',
        distractorFeedback: {
            on: { causeTag: 'preposition_place_time', tip: 'On is for single days and dates: on Friday, on July 5th. A whole month is a longer period, and months take in.', tipZh: 'on 用于具体的某一天或日期：on Friday、on July 5th。整个月是更长的时间段，月份用 in。' },
            at: { causeTag: 'preposition_place_time', tip: 'At is for exact clock times: at six o’clock. A month is a wide stretch of time, and wide stretches take in.', tipZh: 'at 用于具体的钟点：at six o’clock。月份是一段较长的时间，较长的时间段用 in。' },
            under: { causeTag: 'preposition_place_time', tip: 'Under tells where something is, not when. The story says in June and in July: months take in.', tipZh: 'under 表示位置，不表示时间。故事里说 in June 和 in July：月份用 in。' }
        }
    },
    {
        // Reading-detail transfer: a stated label in a fresh context (dawn labels, silver ink).
        id: 'observatory-detail-label-transfer',
        type: 'reading',
        question: 'Read: "At dawn Nora read the plant labels. One white label said GLASS FERN in silver ink." What did the white label say?',
        options: ['GLASS FERN', 'MOON BLOOM', 'STAR CHART', 'SILVER DEW'],
        correctAnswer: 'GLASS FERN',
        explanation: 'The second sentence directly states that the label said GLASS FERN.',
        hint: 'Find the sentence about the white label.',
        skillTag: 'reading_detail:label',
        questionMode: 'choice',
        learningObjectiveId: 'reading_detail',
        assessmentRole: 'transfer',
        transferDistance: 'near',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'One white label said GLASS FERN in silver ink.',
        itemFamilyId: 'family_reading_detail_label',
        contextId: 'observatory_detail_label_context_1',
        equivalenceGroup: 'equiv_find_stated_detail',
        gremlinId: 'fog-clue',
        distractorFeedback: {
            'MOON BLOOM': { causeTag: 'reading_detail', tip: 'Moon-blooms appear elsewhere in the chapter, but check the exact capital letters printed on the white label here.', tipZh: '月光花在本章其他地方出现过，但要看这里白色标签上实际写的大写字样。' },
            'STAR CHART': { causeTag: 'reading_detail', tip: 'Star charts are not mentioned in these two sentences. Look right after "One white label said".', tipZh: '这两句话里没有提到星图。看清“One white label said”后面的原词。' },
            'SILVER DEW': { causeTag: 'reading_detail', tip: 'Silver is the colour of the ink, not the first word on the label. Re-read sentence two carefully.', tipZh: 'silver 是墨水的颜色，不是标签上的文字。仔细重读第二句。' }
        }
    },
    {
        // Inference transfer: thick mist and a packed lantern for the walk home.
        id: 'observatory-infer-mist-transfer',
        type: 'reading',
        question: 'Read: "Thick mist rolled in from the hills. Sam packed a lantern for the walk home and put on his boots." What can you infer?',
        options: ['Sam expects the walk home to be hard to see.', 'Sam is afraid of the glasshouse.', 'Sam lost his boots.', 'The mist only comes at noon.'],
        correctAnswer: 'Sam expects the walk home to be hard to see.',
        explanation: 'Thick mist and a packed lantern are clues that Sam expects the walk home to be hard to see.',
        hint: 'Connect the mist and the lantern.',
        skillTag: 'reading_inference:mist',
        questionMode: 'choice',
        learningObjectiveId: 'reading_inference',
        assessmentRole: 'transfer',
        transferDistance: 'near',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'Thick mist rolled in from the hills. Sam packed a lantern for the walk home and put on his boots.',
        itemFamilyId: 'family_inference_mist_lantern',
        contextId: 'observatory_infer_mist_context_1',
        equivalenceGroup: 'equiv_mist_lantern_walk',
        gremlinId: 'fog-clue',
        distractorFeedback: {
            'Sam is afraid of the glasshouse.': { causeTag: 'inference_gap', tip: 'Nothing mentions fear of the glasshouse. Connect the thick mist and the lantern Sam packed for the walk home.', tipZh: '短文没有提到害怕温室。把浓雾和 Sam 为回家路上准备的灯笼连起来想。' },
            'Sam lost his boots.': { causeTag: 'inference_gap', tip: 'Sam just put on his boots, so he certainly has them. Look at why he packed a lantern in thick mist.', tipZh: 'Sam 刚刚穿上了靴子，并没有弄丢。想想他在浓雾里为什么要带灯笼。' },
            'The mist only comes at noon.': { causeTag: 'inference_gap', tip: 'The passage never says what time the mist arrives. Focus on the clue of thick mist plus a lantern.', tipZh: '短文没有说雾是什么时候来的。关注浓雾和灯笼这两条线索。' }
        }
    }
];

const observatoryInput: BuildReviewedUnitPackInput = {
    packId: MOONLIT_OBSERVATORY_PACK_ID,
    title: 'Moonlit Botanical Observatory: Routines, Prepositions & Clues',
    titleZh: '月光植物天文台：日常习惯、介词与细节线索',
    description: 'A synthetic upper-primary unit: water the moon-blooms with Nora and Sam, sort the Signpost Gremlin’s prepositions, catch the Echo-Skip Gremlin skipping its -s, read labels at dawn, and earn delayed and transfer stamps.',
    gradeBand: 'upper-primary',
    reviewerStatus: 'system-reviewed',
    createdAt: CREATED_AT,
    items: OBSERVATORY_ITEMS.map((entry) => ({ ...entry, difficulty: entry.difficulty ?? 'medium' }))
};

export const MOONLIT_OBSERVATORY_PACK: ReviewedUnitPack = buildReviewedUnitPack(observatoryInput);
export const MOONLIT_OBSERVATORY_PACK_JSON: string = serializeUnitPack(MOONLIT_OBSERVATORY_PACK);
export const MOONLIT_OBSERVATORY_PACK_ITEM_COUNT = OBSERVATORY_ITEMS.length;

export function moonlitObservatoryMonsters(): UnitPackMonster[] {
    return unitPackToMonsters(MOONLIT_OBSERVATORY_PACK);
}

// ---------------------------------------------------------------------------
// Chapter 3 · Harbor of Whispering Maps
// ---------------------------------------------------------------------------

export const WHISPERING_HARBOR_PACK_ID = 'starter-whispering-harbor';

const HARBOR_ITEMS: StarterItem[] = [
    // --- Default-session order (0–9): one item per family, scarcest mechanic first --------------
    {
        // Irregular past #1: the Clock-Thief disguises `find` as `finded` instead of stealing an -ed.
        id: 'harbor-past-found-spot-fix',
        type: 'grammar',
        question: 'Yesterday, Kai ___ (find) a brass compass under the dock. Choose the correct past-tense verb.',
        options: ['found', 'find', 'finds', 'finded'],
        correctAnswer: 'found',
        explanation: 'Yesterday signals the past. Find is a shape-shifting irregular verb, so its past form is found, never finded.',
        hint: IRREGULAR_PAST_HINT,
        skillTag: 'past_tense:irregular_found',
        questionMode: 'typing',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Yesterday, Kai found a brass compass under the dock.',
        itemFamilyId: 'family_past_irregular_found',
        contextId: 'harbor_past_found_context_1',
        equivalenceGroup: 'equiv_past_irregular_find_found',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'spot-fix', tokens: ['Yesterday', 'Kai', 'finded', 'a', 'brass', 'compass', 'under', 'the', 'dock', '.'], bugIndex: 2, correctFix: 'found', fixOptions: ['found', 'finded', 'find', 'finds'], clueIndex: 0, gremlinId: 'clock-thief', allowFreeInput: true },
        distractorFeedback: {
            // The overgeneralization trap itself: -ed slapped onto a verb that shape-shifts instead.
            finded: { causeTag: 'distractor_trap', tip: 'Finded looks logical — you used the -ed rule! But find is a shape-shifter and never takes -ed. Its past form is a whole new word. Whisper it: find, found.', tipZh: 'finded 看起来很合理——你用上了 -ed 规则！但 find 是会变形的动词，从不加 -ed。它的过去式是一个全新的词。轻声读一读：find, found。' },
            find: { causeTag: 'tense_confusion', tip: 'Find is the base form. Yesterday is a past-time clue, so the verb must change — and find changes shape instead of adding -ed.', tipZh: 'find 是动词原形。Yesterday 是过去时间线索，动词必须变化——find 是变形，而不是加 -ed。' },
            finds: { causeTag: 'tense_confusion', tip: 'Finds is the present habit form for one person (Kai finds shells every day). Yesterday points to a finished action, so finds cannot fit.', tipZh: 'finds 是第三人称单数的现在习惯形式（Kai finds shells every day）。Yesterday 指向已经结束的动作，所以 finds 不合适。' }
        }
    },
    {
        // Pronoun reference #1: She comes right after the sentence about Lin.
        id: 'harbor-pronoun-she-evidence',
        type: 'reading',
        question: 'Read: "Kai spread the harbor map on the table. Lin traced the route with her finger. She marked the lighthouse with a red pin." Who does She refer to?',
        options: ['Lin', 'Kai', 'the harbor map', 'the lighthouse'],
        correctAnswer: 'Lin',
        explanation: 'She points back to Lin, the person who traced the route with her finger.',
        hint: 'Look for the person who traced the route.',
        skillTag: 'pronoun_reference:she',
        questionMode: 'choice',
        learningObjectiveId: 'pronoun_reference',
        assessmentRole: 'practice',
        sourceContextSpan: 'Kai spread the harbor map on the table. Lin traced the route with her finger. She marked the lighthouse with a red pin.',
        itemFamilyId: 'family_pronoun_subject_she',
        contextId: 'harbor_pronoun_she_context_1',
        equivalenceGroup: 'equiv_she_named_person',
        gremlinId: 'mirror-trick',
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['Kai spread the harbor map on the table.', 'Lin traced the route with her finger.', 'She marked the lighthouse with a red pin.'], evidenceIndices: [1, 2], scaffoldCandidateIndices: [0, 1, 2] },
        distractorFeedback: {
            Kai: { causeTag: 'pronoun_reference', tip: 'Kai spread the map, but She comes right after the sentence about Lin, who traced the route with her finger.', tipZh: 'Kai 摊开了地图，但 She 紧跟在写 Lin 的句子后面，是 Lin 用手指描出了路线。' },
            'the harbor map': { causeTag: 'pronoun_reference', tip: 'The harbor map cannot mark anything with a pin. She replaces the name of a person, and that person is Lin.', tipZh: '海港地图不可能用图钉做标记。She 代替的是人名，这个人就是 Lin。' },
            'the lighthouse': { causeTag: 'pronoun_reference', tip: 'The lighthouse is the place that was marked. She is the person who did the marking: Lin.', tipZh: '灯塔是被标记的地方。She 是做标记的那个人：Lin。' }
        }
    },
    {
        // Vocabulary in context: a faded map needs the lamp to be read.
        id: 'harbor-vocab-faded-listen',
        type: 'vocab',
        question: 'Read: "The old map was faded, so Kai held it close to the lamp to read the lines." What does faded mean here?',
        options: ['worn and hard to see', 'folded into a small square', 'covered in sand', 'drawn in red ink'],
        correctAnswer: 'worn and hard to see',
        explanation: 'Kai held the map close to the lamp to read it, so faded means worn and hard to see.',
        hint: 'Why would Kai need the lamp to read the map?',
        skillTag: 'vocab_context:faded',
        questionMode: 'choice',
        learningObjectiveId: 'vocab_context_meaning',
        assessmentRole: 'practice',
        sourceContextSpan: 'The old map was faded, so Kai held it close to the lamp to read the lines.',
        itemFamilyId: 'family_vocab_faded_context',
        contextId: 'harbor_vocab_faded_context_1',
        equivalenceGroup: 'equiv_faded_hard_to_see',
        gremlinId: 'word-swap',
        interactionPayload: { kind: 'listen-first', spokenText: 'The old map was faded, so Kai held it close to the lamp to read the lines.', transcriptHint: 'The old map was faded, so Kai held it close to the lamp to read the lines. Here faded means ___.', hideTextByDefault: true },
        distractorFeedback: {
            'folded into a small square': { causeTag: 'vocab_meaning', tip: 'If a map is folded up, you unfold it — holding it near a lamp would not help. The lamp clue points to faint lines.', tipZh: '如果地图叠起来了，应该展开而不是凑近灯。凑近灯的线索说明线条发淡、看不清。' },
            'covered in sand': { causeTag: 'vocab_meaning', tip: 'Sand would be brushed off, not solved by holding the map near a lamp. Follow the lamp clue.', tipZh: '沾了沙子应该抖掉，而不是凑近灯光。跟着“凑近灯”这条线索判断词义。' },
            'drawn in red ink': { causeTag: 'vocab_meaning', tip: 'Bright red ink is easy to spot, whereas Kai needed the lamp close by just to read the lines.', tipZh: '鲜红的墨水很容易看清，而 Kai 必须把地图凑近灯才能看清线条。' }
        }
    },
    {
        // Irregular past #2 as a Sentence Builder: the overgeneralized `taked` sits in the pool as a trap.
        id: 'harbor-past-took-build',
        type: 'grammar',
        question: `${BUILD_INSTRUCTION} Start with the time word.`,
        options: ['Last night Lin took the ferry to the lighthouse.', 'Lin last night took the ferry to the lighthouse.', 'Last night took Lin the ferry to the lighthouse.', 'Last night Lin taked the ferry to the lighthouse.'],
        correctAnswer: 'Last night Lin took the ferry to the lighthouse.',
        explanation: 'Last night comes first, then Lin, then the irregular past verb took, which never takes -ed.',
        hint: 'Begin with the time word. This verb does not take -ed.',
        skillTag: 'past_tense:irregular_took',
        questionMode: 'typing',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Last night, Lin took the ferry to the lighthouse.',
        itemFamilyId: 'family_past_irregular_took',
        contextId: 'harbor_past_took_context_1',
        equivalenceGroup: 'equiv_past_irregular_take_took',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'sentence-build', tiles: ['lighthouse', 'Lin', 'took', 'the', 'Last', 'night', 'to', 'the', 'ferry', '.'], correctOrder: ['Last', 'night', 'Lin', 'took', 'the', 'ferry', 'to', 'the', 'lighthouse', '.'], distractorTiles: ['taked'] },
        distractorFeedback: {
            'Lin last night took the ferry to the lighthouse.': { causeTag: 'spelling_or_form', tip: 'Put Last night at the very start so the subject (Lin) and verb stay right together.', tipZh: '把 Last night 放在句首，让主语（Lin）和动词紧挨在一起。' },
            'Last night took Lin the ferry to the lighthouse.': { causeTag: 'spelling_or_form', tip: 'After the time phrase, English puts the subject (Lin) before the verb in a statement.', tipZh: '英文陈述句里，时间短语后面要先放主语（Lin），再放动词。' },
            'Last night Lin taked the ferry to the lighthouse.': { causeTag: 'distractor_trap', tip: 'Taked slaps -ed onto a shape-shifter! Take never takes -ed; use its irregular past form instead.', tipZh: 'taked 把 -ed 套在了会变形的动词上！take 从不加 -ed，要用不规则过去式。' }
        }
    },
    {
        // Preposition coverage: clock time `at`, with the Signpost's `on` as the bug.
        id: 'harbor-prep-at-spot-fix',
        type: 'grammar',
        question: 'The ferry leaves ___ seven o’clock. Choose the preposition for the clock time.',
        options: ['at', 'in', 'on', 'under'],
        correctAnswer: 'at',
        explanation: 'Use at before a clock time such as seven o’clock.',
        hint: 'Think about clock times.',
        skillTag: 'preposition_time:at',
        questionMode: 'typing',
        learningObjectiveId: 'preposition_place_time',
        assessmentRole: 'practice',
        sourceContextSpan: 'The ferry leaves at seven o’clock.',
        itemFamilyId: 'family_preposition_clock_at',
        contextId: 'harbor_prep_at_context_1',
        equivalenceGroup: 'equiv_at_clock_time',
        gremlinId: 'signpost',
        interactionPayload: { kind: 'spot-fix', tokens: ['The', 'ferry', 'leaves', 'on', 'seven', 'o’clock', '.'], bugIndex: 3, correctFix: 'at', fixOptions: ['at', 'in', 'on', 'under'], clueIndex: 5, gremlinId: 'signpost' },
        distractorFeedback: {
            in: { causeTag: 'preposition_place_time', tip: 'In is for longer periods: in July, in summer, in the morning. Seven o’clock is an exact clock time, and clock times take at.', tipZh: 'in 用于较长的时间段：in July、in summer、in the morning。seven o’clock 是具体的钟点，钟点用 at。' },
            on: { causeTag: 'preposition_place_time', tip: 'On is for days and dates: on Monday, on June 5th. Seven o’clock is a clock time, not a day, so it takes at.', tipZh: 'on 用于星期和日期：on Monday、on June 5th。seven o’clock 是钟点，不是日期，所以用 at。' },
            under: { causeTag: 'preposition_place_time', tip: 'Under tells where something is (under the dock), not when. This sentence is about time, and clock times take at.', tipZh: 'under 表示位置（under the dock），不表示时间。这句话说的是时间，钟点用 at。' }
        }
    },
    {
        // Reading-detail coverage: the proof sentence states where the compass lay.
        id: 'harbor-detail-compass-evidence',
        type: 'reading',
        question: 'Read: "Kai lifted the old tin. Inside it lay the brass compass. Its needle pointed toward the lighthouse." Where was the brass compass?',
        options: ['inside the old tin', 'beside the lamp', 'on the ferry', 'in the lighthouse'],
        correctAnswer: 'inside the old tin',
        explanation: 'The second sentence directly states that the brass compass lay inside the old tin.',
        hint: 'Find the sentence about the brass compass.',
        skillTag: 'reading_detail:location',
        questionMode: 'choice',
        learningObjectiveId: 'reading_detail',
        assessmentRole: 'practice',
        sourceContextSpan: 'Inside it lay the brass compass.',
        itemFamilyId: 'family_reading_place_tin',
        contextId: 'harbor_detail_compass_context_1',
        equivalenceGroup: 'equiv_find_stated_place',
        gremlinId: 'fog-clue',
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['Kai lifted the old tin.', 'Inside it lay the brass compass.', 'Its needle pointed toward the lighthouse.'], evidenceIndices: [1], scaffoldCandidateIndices: [0, 1, 2] },
        distractorFeedback: {
            'beside the lamp': { causeTag: 'reading_detail', tip: 'No lamp appears in these three sentences. Check what "it" refers to in sentence two.', tipZh: '这三句话里没有提到灯。看看第二句里的 it 指代什么。' },
            'on the ferry': { causeTag: 'reading_detail', tip: 'The ferry is not mentioned here. Re-read sentences one and two together.', tipZh: '这段话里没有提到渡船。把第一句和第二句连起来读。' },
            'in the lighthouse': { causeTag: 'reading_detail', tip: 'The compass needle pointed toward the lighthouse, but the compass itself was not inside it. Check sentence two.', tipZh: '指针指向灯塔，但指南针本身并不在灯塔里。看第二句。' }
        }
    },
    {
        // Present-simple coverage: a harbor routine, heard before it is read.
        id: 'harbor-present-checks-listen',
        type: 'grammar',
        question: 'Every morning, Lin ___ (check) the tide table. Which verb completes the routine?',
        options: ['checks', 'check', 'checked', 'checking'],
        correctAnswer: 'checks',
        explanation: 'Lin is one person in a daily routine, so checks completes the sentence.',
        hint: 'Listen for who does the action.',
        skillTag: 'present_simple:daily_tide_table',
        questionMode: 'choice',
        learningObjectiveId: 'present_simple',
        assessmentRole: 'practice',
        sourceContextSpan: 'Every morning, Lin checks the tide table.',
        itemFamilyId: 'family_present_routine_checks',
        contextId: 'harbor_present_checks_context_1',
        equivalenceGroup: 'equiv_present_routine_checks_s',
        gremlinId: 'echo-skip',
        interactionPayload: { kind: 'listen-first', spokenText: 'Every morning, Lin checks the tide table.', transcriptHint: 'Every morning, Lin ___ (check) the tide table.', hideTextByDefault: true },
        distractorFeedback: {
            check: { causeTag: 'spelling_or_form', tip: 'Check is the base form for I/you/we/they. Lin is one person in a daily routine, so the verb needs an -s.', tipZh: 'check 用于 I/you/we/they。Lin 是一个人且每天如此，动词要加 -s。' },
            checked: { causeTag: 'tense_confusion', tip: 'Checked is the past tense. Every morning marks a repeating daily habit, which stays in the present.', tipZh: 'checked 是过去式。Every morning 标明每天重复的习惯，应该用一般现在时。' },
            checking: { causeTag: 'spelling_or_form', tip: 'Checking needs a helper verb like is checking. Without is, use the simple present third-person form.', tipZh: 'checking 需要帮手动词（如 is checking）。句中没有 is，要用一般现在时第三人称单数形式。' }
        }
    },
    {
        // Irregular past #3 as a Sentence Builder: `gaved` is the trap beside the real `gave`.
        id: 'harbor-past-gave-build',
        type: 'grammar',
        question: `${BUILD_INSTRUCTION} Think about shape-shifting verbs.`,
        options: ['The old sailor gave Kai a brass compass.', 'The old sailor gaved Kai a brass compass.', 'The old sailor give Kai a brass compass.', 'Gave the old sailor Kai a brass compass.'],
        correctAnswer: 'The old sailor gave Kai a brass compass.',
        explanation: 'The subject comes first, then the irregular past verb gave, which never takes -ed.',
        hint: 'Begin with the subject. This verb does not take -ed.',
        skillTag: 'past_tense:irregular_gave',
        questionMode: 'typing',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'The old sailor gave Kai a brass compass.',
        itemFamilyId: 'family_past_irregular_gave',
        contextId: 'harbor_past_gave_context_1',
        equivalenceGroup: 'equiv_past_irregular_give_gave',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'sentence-build', tiles: ['compass', 'a', 'Kai', 'gave', 'sailor', 'brass', 'The', 'old', '.'], correctOrder: ['The', 'old', 'sailor', 'gave', 'Kai', 'a', 'brass', 'compass', '.'], distractorTiles: ['gaved'] },
        distractorFeedback: {
            'The old sailor gaved Kai a brass compass.': { causeTag: 'distractor_trap', tip: 'Gaved adds -ed to a shape-shifter! Give never takes -ed; use its irregular past form instead.', tipZh: 'gaved 给变形动词加了 -ed！give 从不加 -ed，要用不规则过去式。' },
            'The old sailor give Kai a brass compass.': { causeTag: 'tense_confusion', tip: 'Give is the bare base form and does not agree with a singular past event. Use the irregular past form.', tipZh: 'give 是动词原形，不符合过去发生的事情。请用不规则过去式。' },
            'Gave the old sailor Kai a brass compass.': { causeTag: 'spelling_or_form', tip: 'In an English statement, put the subject (The old sailor) before the verb.', tipZh: '英文陈述句里，要把主语（The old sailor）放在动词前面。' }
        }
    },
    {
        // Irregular past #3 as a Spot & Fix: the Clock-Thief's `gaved` is the disguised token.
        id: 'harbor-past-gave-spot-fix',
        type: 'grammar',
        question: 'Last night, the old sailor ___ (give) the brass compass to Kai. Choose the correct past-tense verb.',
        options: ['gave', 'gaved', 'give', 'gives'],
        correctAnswer: 'gave',
        explanation: 'Last night signals the past. Give is a shape-shifting irregular verb, so its past form is gave, never gaved.',
        hint: IRREGULAR_PAST_HINT,
        skillTag: 'past_tense:irregular_gave',
        questionMode: 'typing',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Last night, the old sailor gave the brass compass to Kai.',
        itemFamilyId: 'family_past_irregular_gave',
        contextId: 'harbor_past_gave_context_2',
        equivalenceGroup: 'equiv_past_irregular_give_gave',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'spot-fix', tokens: ['Last', 'night', 'the', 'old', 'sailor', 'gaved', 'the', 'brass', 'compass', 'to', 'Kai', '.'], bugIndex: 5, correctFix: 'gave', fixOptions: ['gave', 'gaved', 'give', 'gives'], clueIndex: 1, gremlinId: 'clock-thief', allowFreeInput: true },
        distractorFeedback: {
            gaved: { causeTag: 'distractor_trap', tip: 'Gaved looks logical — you used the -ed rule! But give is a shape-shifter and never takes -ed. Its past form is a whole new word. Whisper it: give, gave.', tipZh: 'gaved 看起来很合理——你用上了 -ed 规则！但 give 是会变形的动词，从不加 -ed。它的过去式是一个全新的词。轻声读一读：give, gave。' },
            give: { causeTag: 'tense_confusion', tip: 'Give is the base form. Last night is a past-time clue, so the verb must change — and give changes shape instead of adding -ed.', tipZh: 'give 是动词原形。Last night 是过去时间线索，动词必须变化——give 是变形，而不是加 -ed。' },
            gives: { causeTag: 'tense_confusion', tip: 'Gives is the present habit form for one person (she gives every week). Last night points to a finished action, so gives cannot fit.', tipZh: 'gives 是第三人称单数的现在习惯形式（she gives every week）。Last night 指向已经结束的动作，所以 gives 不合适。' }
        }
    },
    {
        // Reading inference: horn, creeping mist, running with bags.
        id: 'harbor-infer-ferry-evidence',
        type: 'reading',
        question: 'Read: "The ferry horn sounded twice. Mist crept over the water toward the dock. Kai and Lin picked up their bags and started to run." Why did Kai and Lin run?',
        options: ['They wanted to catch the ferry before the mist came.', 'They forgot their maps at home.', 'They were afraid of the horn.', 'They wanted to swim to the ferry.'],
        correctAnswer: 'They wanted to catch the ferry before the mist came.',
        explanation: 'The horn, the creeping mist, and running with bags are clues that they wanted to catch the ferry before the mist came.',
        hint: 'Connect the horn, the mist, and the running.',
        skillTag: 'reading_inference:ferry',
        questionMode: 'choice',
        learningObjectiveId: 'reading_inference',
        assessmentRole: 'practice',
        sourceContextSpan: 'The ferry horn sounded twice. Mist crept over the water toward the dock. Kai and Lin picked up their bags and started to run.',
        itemFamilyId: 'family_inference_ferry_mist',
        contextId: 'harbor_infer_ferry_context_1',
        equivalenceGroup: 'equiv_horn_mist_run_ferry',
        gremlinId: 'fog-clue',
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['The ferry horn sounded twice.', 'Mist crept over the water toward the dock.', 'Kai and Lin picked up their bags and started to run.', 'The gangplank was still down.'], evidenceIndices: [0, 1, 2], scaffoldCandidateIndices: [0, 1, 2, 3] },
        distractorFeedback: {
            'They forgot their maps at home.': { causeTag: 'inference_gap', tip: 'Nothing in the story says the maps were forgotten. Kai and Lin ran because the ferry was about to leave in the mist.', tipZh: '故事里没有说地图忘在了家里。Kai 和 Lin 跑起来，是因为渡船马上要在雾里离开了。' },
            'They were afraid of the horn.': { causeTag: 'inference_gap', tip: 'A ferry horn is a signal, not something scary here. The clues are the horn, the mist, and the gangplank: they hurried to board.', tipZh: '渡船的汽笛是信号，在这里并不可怕。线索是汽笛、雾和跳板：他们赶着上船。' },
            'They wanted to swim to the ferry.': { causeTag: 'inference_gap', tip: 'They picked up their bags and ran toward the dock, not into the water. The clues point to boarding the ferry.', tipZh: '他们背起书包朝码头跑去，而不是跳进水里。线索指向登上渡船。' }
        }
    },

    // --- Twin siblings and expedition items (10–13) -----------------------------------------
    {
        // Pronoun reference #2: They for two named people, beside two things that could tempt.
        id: 'harbor-pronoun-they-evidence',
        type: 'reading',
        question: 'Read: "Kai and Lin studied the whispering map. They turned it toward the lamp. The route glowed faintly." Who does They refer to?',
        options: ['Kai and Lin', 'the whispering map', 'the lamp', 'the route'],
        correctAnswer: 'Kai and Lin',
        explanation: 'They points back to Kai and Lin, the two people who studied the map.',
        hint: 'Look for the people who studied the map.',
        skillTag: 'pronoun_reference:they',
        questionMode: 'choice',
        learningObjectiveId: 'pronoun_reference',
        assessmentRole: 'practice',
        sourceContextSpan: 'Kai and Lin studied the whispering map. They turned it toward the lamp. The route glowed faintly.',
        itemFamilyId: 'family_pronoun_subject_they',
        contextId: 'harbor_pronoun_they_context_1',
        equivalenceGroup: 'equiv_they_named_people',
        gremlinId: 'mirror-trick',
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['Kai and Lin studied the whispering map.', 'They turned it toward the lamp.', 'The route glowed faintly.'], evidenceIndices: [0, 1], scaffoldCandidateIndices: [0, 1, 2] },
        distractorFeedback: {
            'the whispering map': { causeTag: 'pronoun_reference', tip: 'The whispering map cannot turn itself toward a lamp. They replaces the names of the two people: Kai and Lin.', tipZh: '低语地图不可能自己转向灯。They 代替的是两个人的名字：Kai 和 Lin。' },
            'the lamp': { causeTag: 'pronoun_reference', tip: 'The lamp is what the map was turned toward. They is the people who did the turning: Kai and Lin.', tipZh: '灯是地图转向的方向。They 是做转动动作的人：Kai 和 Lin。' },
            'the route': { causeTag: 'pronoun_reference', tip: 'The route is the path on the map. They points to the people who studied it: Kai and Lin.', tipZh: '路线是地图上的路径。They 指向研究地图的人：Kai 和 Lin。' }
        }
    },
    {
        // Regular past tense beside the shape-shifters: visit -> visited, so -ed stays a rule with exceptions.
        id: 'harbor-past-visited-listen',
        type: 'grammar',
        question: 'Yesterday, Kai ___ (visit) the lighthouse keeper. Which verb completes the sentence?',
        options: ['visited', 'visits', 'visit', 'visiting'],
        correctAnswer: 'visited',
        explanation: 'Yesterday signals the past, and visit is a regular verb, so it takes -ed: visited.',
        hint: 'Find the past-time word first.',
        skillTag: 'past_tense:regular_visited',
        questionMode: 'choice',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Yesterday, Kai visited the lighthouse keeper.',
        itemFamilyId: 'family_past_regular_visited',
        contextId: 'harbor_past_visited_context_1',
        equivalenceGroup: 'equiv_past_regular_ed',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'listen-first', spokenText: 'Yesterday, Kai visited the lighthouse keeper.', transcriptHint: 'Yesterday, Kai ___ (visit) the lighthouse keeper.', hideTextByDefault: true },
        distractorFeedback: {
            visits: { causeTag: 'tense_confusion', tip: 'Visits is the present habit form (Kai visits every week). Yesterday points to a finished visit, so visits cannot fit.', tipZh: 'visits 是现在习惯形式（Kai visits every week）。Yesterday 指向已经结束的拜访，所以 visits 不合适。' },
            visit: { causeTag: 'tense_confusion', tip: 'Visit is the base form. Yesterday is a past-time clue, and visit is a regular verb, so it simply takes -ed.', tipZh: 'visit 是动词原形。Yesterday 是过去时间线索，visit 是规则动词，直接加 -ed 就行。' },
            visiting: { causeTag: 'tense_confusion', tip: 'Visiting needs a helper verb: was visiting. Yesterday means the visit is finished, so use the past form.', tipZh: 'visiting 需要帮手：was visiting。Yesterday 说明拜访已经结束，所以用过去式。' }
        }
    },
    {
        // Irregular past #2 as a Spot & Fix: `taked` is the disguised token, `took` the fix.
        id: 'harbor-past-took-spot-fix',
        type: 'grammar',
        question: 'Last Tuesday, Lin ___ (take) the early ferry across the harbor. Choose the correct past-tense verb.',
        options: ['took', 'taked', 'take', 'takes'],
        correctAnswer: 'took',
        explanation: 'Last Tuesday signals the past. Take is a shape-shifting irregular verb, so its past form is took, never taked.',
        hint: IRREGULAR_PAST_HINT,
        skillTag: 'past_tense:irregular_took',
        questionMode: 'typing',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Last Tuesday, Lin took the early ferry across the harbor.',
        itemFamilyId: 'family_past_irregular_took',
        contextId: 'harbor_past_took_context_2',
        equivalenceGroup: 'equiv_past_irregular_take_took',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'spot-fix', tokens: ['Last', 'Tuesday', 'Lin', 'taked', 'the', 'early', 'ferry', 'across', 'the', 'harbor', '.'], bugIndex: 3, correctFix: 'took', fixOptions: ['took', 'taked', 'take', 'takes'], clueIndex: 1, gremlinId: 'clock-thief', allowFreeInput: true },
        distractorFeedback: {
            taked: { causeTag: 'distractor_trap', tip: 'Taked looks logical — you used the -ed rule! But take is a shape-shifter and never takes -ed. Its past form is a whole new word. Whisper it: take, took.', tipZh: 'taked 看起来很合理——你用上了 -ed 规则！但 take 是会变形的动词，从不加 -ed。它的过去式是一个全新的词。轻声读一读：take, took。' },
            take: { causeTag: 'tense_confusion', tip: 'Take is the base form. Last Tuesday is a past-time clue, so the verb must change — and take changes shape instead of adding -ed.', tipZh: 'take 是动词原形。Last Tuesday 是过去时间线索，动词必须变化——take 是变形，而不是加 -ed。' },
            takes: { causeTag: 'tense_confusion', tip: 'Takes is the present habit form for one person (Lin takes the ferry every week). Last Tuesday points to a finished trip, so takes cannot fit.', tipZh: 'takes 是第三人称单数的现在习惯形式（Lin takes the ferry every week）。Last Tuesday 指向已经结束的出行，所以 takes 不合适。' }
        }
    },
    {
        // Irregular past #1 as a Sentence Builder: `finded` is the trap beside the real `found`.
        id: 'harbor-past-found-build',
        type: 'grammar',
        question: `${BUILD_INSTRUCTION} Start with the time word.`,
        options: ['Yesterday Kai found a brass compass under the dock.', 'Kai yesterday found a brass compass under the dock.', 'Yesterday Kai finded a brass compass under the dock.', 'Yesterday found Kai a brass compass under the dock.'],
        correctAnswer: 'Yesterday Kai found a brass compass under the dock.',
        explanation: 'Yesterday comes first, then Kai, then the irregular past verb found, which never takes -ed.',
        hint: 'Begin with the time word. This verb does not take -ed.',
        skillTag: 'past_tense:irregular_found',
        questionMode: 'typing',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Yesterday, Kai found a brass compass under the dock.',
        itemFamilyId: 'family_past_irregular_found',
        contextId: 'harbor_past_found_context_2',
        equivalenceGroup: 'equiv_past_irregular_find_found',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'sentence-build', tiles: ['dock', 'Kai', 'found', 'under', 'Yesterday', 'brass', 'compass', 'a', 'the', '.'], correctOrder: ['Yesterday', 'Kai', 'found', 'a', 'brass', 'compass', 'under', 'the', 'dock', '.'], distractorTiles: ['finded'] },
        distractorFeedback: {
            'Kai yesterday found a brass compass under the dock.': { causeTag: 'spelling_or_form', tip: 'Put Yesterday at the very start so the subject (Kai) and verb stay right together.', tipZh: '把 Yesterday 放在句首，让主语（Kai）和动词紧挨在一起。' },
            'Yesterday Kai finded a brass compass under the dock.': { causeTag: 'distractor_trap', tip: 'Finded slaps -ed onto a shape-shifter! Find never takes -ed; use its irregular past form instead.', tipZh: 'finded 把 -ed 套在了变形动词上！find 从不加 -ed，要用不规则过去式。' },
            'Yesterday found Kai a brass compass under the dock.': { causeTag: 'spelling_or_form', tip: 'After Yesterday, put the subject (Kai) before the verb in an English statement.', tipZh: '英文陈述句里，Yesterday 后面要先写主语（Kai），再写动词。' }
        }
    },

    // --- Reviewed probes and transfer (4) -----------------------------------------------------
    {
        // Irregular-past probe: same target as `harbor-past-took-spot-fix`, strictly fresh context.
        id: 'harbor-past-took-day-1',
        type: 'grammar',
        question: 'Last week, Kai ___ (take) the map to the harbor keeper. Choose the correct past-tense verb.',
        options: ['took', 'taked', 'take', 'takes'],
        correctAnswer: 'took',
        explanation: 'Last week signals the past, and take is a shape-shifter: its past form is took.',
        hint: IRREGULAR_PAST_HINT,
        skillTag: 'past_tense:irregular_took',
        questionMode: 'choice',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-1',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'Last week, Kai took the map to the harbor keeper.',
        itemFamilyId: 'family_past_irregular_took',
        contextId: 'harbor_past_took_context_3',
        equivalenceGroup: 'equiv_past_irregular_take_took',
        gremlinId: 'clock-thief',
        distractorFeedback: {
            taked: { causeTag: 'distractor_trap', tip: 'Taked is the -ed rule on a shape-shifter. Take never takes -ed; its past form is a whole new word.', tipZh: 'taked 是把 -ed 规则用在了会变形的动词上。take 从不加 -ed；它的过去式是一个全新的词。' },
            take: { causeTag: 'tense_confusion', tip: 'Take is the base form. Last week is a past-time clue, so the verb must change shape.', tipZh: 'take 是动词原形。Last week 是过去时间线索，所以动词要变形。' },
            takes: { causeTag: 'tense_confusion', tip: 'Takes is the present habit form for one person. Last week points to a finished trip, so takes cannot fit.', tipZh: 'takes 是第三人称单数的现在习惯形式。Last week 指向已经结束的出行，所以 takes 不合适。' }
        }
    },
    {
        // Pronoun-reference probe: She for Lin again, in a fresh sentence beside a second adult.
        id: 'harbor-pronoun-she-day-7',
        type: 'reading',
        question: 'Read: "The old sailor smiled at Lin. She held up the brass compass so the lamp light caught it." Who does She refer to?',
        options: ['Lin', 'the old sailor', 'the brass compass', 'the lamp light'],
        correctAnswer: 'Lin',
        explanation: 'She points back to Lin, the person who held up the compass.',
        hint: 'Look for the person who held up the compass.',
        skillTag: 'pronoun_reference:she',
        questionMode: 'choice',
        learningObjectiveId: 'pronoun_reference',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-7',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'The old sailor smiled at Lin. She held up the brass compass so the lamp light caught it.',
        itemFamilyId: 'family_pronoun_subject_she',
        contextId: 'harbor_pronoun_she_context_2',
        equivalenceGroup: 'equiv_she_named_person',
        gremlinId: 'mirror-trick',
        distractorFeedback: {
            'the old sailor': { causeTag: 'pronoun_reference', tip: 'The old sailor smiled in sentence one, while She picks up the nearer person who was smiled at.', tipZh: '老水手在第一句中微笑，而 She 承接紧邻的、被微笑看向的那个人。' },
            'the brass compass': { causeTag: 'pronoun_reference', tip: 'The brass compass is the object being held (called it later in the sentence), not a person.', tipZh: '黄铜指南针是被举起的物品（后文用 it 指代），不是人。' },
            'the lamp light': { causeTag: 'pronoun_reference', tip: 'Lamp light cannot hold a compass. She replaces the name of a person.', tipZh: '灯光不可能举起指南针。She 代替的是人名。' }
        }
    },
    {
        // Irregular-past transfer: `gave` in a fresh weekend context (family + equivalence group shared
        // with `harbor-past-gave-spot-fix`).
        id: 'harbor-past-gave-transfer',
        type: 'grammar',
        question: 'Last Sunday, the harbor keeper ___ (give) the children a ride on the boat. Choose the correct past-tense verb.',
        options: ['gave', 'gaved', 'give', 'gives'],
        correctAnswer: 'gave',
        explanation: 'Last Sunday signals the past, and give is a shape-shifter: its past form is gave.',
        hint: IRREGULAR_PAST_HINT,
        skillTag: 'past_tense:irregular_gave',
        questionMode: 'choice',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'transfer',
        transferDistance: 'near',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'Last Sunday, the harbor keeper gave the children a ride on the boat.',
        itemFamilyId: 'family_past_irregular_gave',
        contextId: 'harbor_past_gave_context_3',
        equivalenceGroup: 'equiv_past_irregular_give_gave',
        gremlinId: 'clock-thief',
        distractorFeedback: {
            gaved: { causeTag: 'distractor_trap', tip: 'Gaved is the -ed rule on a shape-shifter. Give never takes -ed; its past form is a whole new word.', tipZh: 'gaved 是把 -ed 规则用在了会变形的动词上。give 从不加 -ed；它的过去式是一个全新的词。' },
            give: { causeTag: 'tense_confusion', tip: 'Give is the base form. Last Sunday is a past-time clue, so the verb must change shape.', tipZh: 'give 是动词原形。Last Sunday 是过去时间线索，所以动词要变形。' },
            gives: { causeTag: 'tense_confusion', tip: 'Gives is the present habit form for one person. Last Sunday points to a finished ride, so gives cannot fit.', tipZh: 'gives 是第三人称单数的现在习惯形式。Last Sunday 指向已经结束的乘船，所以 gives 不合适。' }
        }
    },
    {
        // Inference transfer: a carefully folded, tied-up map in a fresh context.
        id: 'harbor-infer-map-transfer',
        type: 'reading',
        question: 'Read: "Lin folded the map carefully and put it in her pocket. She tied the pocket with a string." What can you infer?',
        options: ['She does not want to lose the map.', 'She is finished with maps forever.', 'The map is too heavy.', 'She wants to give the map away.'],
        correctAnswer: 'She does not want to lose the map.',
        explanation: 'Careful folding and a pocket tied with a string are clues that she does not want to lose the map.',
        hint: 'Connect the careful folding and the string.',
        skillTag: 'reading_inference:keep_map',
        questionMode: 'choice',
        learningObjectiveId: 'reading_inference',
        assessmentRole: 'transfer',
        transferDistance: 'near',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'Lin folded the map carefully and put it in her pocket. She tied the pocket with a string.',
        itemFamilyId: 'family_inference_folded_map',
        contextId: 'harbor_infer_map_context_1',
        equivalenceGroup: 'equiv_folded_map_tied_pocket',
        gremlinId: 'fog-clue',
        distractorFeedback: {
            'She is finished with maps forever.': { causeTag: 'inference_gap', tip: 'Folding the map carefully and tying the pocket shut shows she values it, not that she is done with it.', tipZh: '小心地折好地图并系紧口袋说明她很珍视它，并不是再也不要地图了。' },
            'The map is too heavy.': { causeTag: 'inference_gap', tip: 'A folded paper map fits easily in a pocket, so weight is not the reason she tied the pocket shut.', tipZh: '折好的纸质地图能轻松放进口袋，所以系绳子不是因为太重。' },
            'She wants to give the map away.': { causeTag: 'inference_gap', tip: 'Tying a pocket shut with string keeps something safe with you, not ready to hand away.', tipZh: '用绳子把口袋系紧是为了妥善保管在自己身上，而不是要送人。' }
        }
    }
];

const harborInput: BuildReviewedUnitPackInput = {
    packId: WHISPERING_HARBOR_PACK_ID,
    title: 'Harbor of Whispering Maps: Pronouns, Inference & Irregular Past',
    titleZh: '低语海港地图集：代词指代、推理与不规则过去式',
    description: 'A synthetic upper-primary unit: decode harbor maps with Kai and Lin, beat the Mirror-Trick and Fog-Clue Gremlins, catch the Clock-Thief disguising shape-shifting verbs (find -> found, take -> took, give -> gave), and earn delayed and transfer stamps.',
    gradeBand: 'upper-primary',
    reviewerStatus: 'system-reviewed',
    createdAt: CREATED_AT,
    items: HARBOR_ITEMS.map((entry) => ({ ...entry, difficulty: entry.difficulty ?? 'medium' }))
};

export const WHISPERING_HARBOR_PACK: ReviewedUnitPack = buildReviewedUnitPack(harborInput);
export const WHISPERING_HARBOR_PACK_JSON: string = serializeUnitPack(WHISPERING_HARBOR_PACK);
export const WHISPERING_HARBOR_PACK_ITEM_COUNT = HARBOR_ITEMS.length;

export function whisperingHarborMonsters(): UnitPackMonster[] {
    return unitPackToMonsters(WHISPERING_HARBOR_PACK);
}

// ---------------------------------------------------------------------------
// Catalog: the six-chapter starter library on two tracks
// ---------------------------------------------------------------------------

/**
 * The curriculum track a built-in chapter belongs to. `foundations` is the upper-primary ladder
 * (Chapters 1–4); `bridge` is the lower-secondary bridge (Chapters 5–6, CEFR A2 → B1).
 */
export type CurriculumTrack = 'foundations' | 'bridge';

/** One built-in storybook chapter and the pack that restores it. */
export interface StarterPackMeta {
    pack: ReviewedUnitPack;
    chapterNumber: 1 | 2 | 3 | 4 | 5 | 6;
    /** The curriculum track this chapter belongs to (Foundations for Chapters 1–4, Bridge for Chapters 5–6). */
    track: CurriculumTrack;
    badge: string;
    badgeZh: string;
    /** The chapter's own name (the pack title before its colon), as the Storybook Shelf and the Pack Studio pills print it. */
    shortTitle: string;
    shortTitleZh: string;
    focusSummary: string;
    focusSummaryZh: string;
}

/** Bilingual label of a curriculum track, as the Storybook Shelf pills print it. */
export const CURRICULUM_TRACK_LABELS: Readonly<Record<CurriculumTrack, { en: string; zh: string }>> = {
    foundations: { en: 'Foundations', zh: '基础进阶' },
    bridge: { en: 'Bridge', zh: '初中衔接' }
};

/**
 * Ordered chapter catalogue: 1. Lost Clockwork Library, 2. Moonlit Botanical Observatory, 3. Harbor of
 * Whispering Maps, 4. Lantern Market of Irregular Verbs (Foundations); 5. Cloudbridge Weather Station,
 * 6. Archive of Forgotten Letters (Bridge).
 */
export const STARTER_UNIT_PACKS: readonly StarterPackMeta[] = [
    {
        pack: GOLDEN_UNIT_PACK,
        chapterNumber: 1,
        track: 'foundations',
        badge: 'Chapter 1',
        badgeZh: '第 1 章',
        shortTitle: 'Lost Clockwork Library',
        shortTitleZh: '失落的发条图书馆',
        focusSummary: 'Past tense & story clues',
        focusSummaryZh: '过去时与故事线索'
    },
    {
        pack: MOONLIT_OBSERVATORY_PACK,
        chapterNumber: 2,
        track: 'foundations',
        badge: 'Chapter 2',
        badgeZh: '第 2 章',
        shortTitle: 'Moonlit Botanical Observatory',
        shortTitleZh: '月光植物天文台',
        focusSummary: 'Routines, prepositions & reading clues',
        focusSummaryZh: '日常习惯、介词与阅读线索'
    },
    {
        pack: WHISPERING_HARBOR_PACK,
        chapterNumber: 3,
        track: 'foundations',
        badge: 'Chapter 3',
        badgeZh: '第 3 章',
        shortTitle: 'Harbor of Whispering Maps',
        shortTitleZh: '低语海港地图集',
        focusSummary: 'Pronouns, inference & irregular past',
        focusSummaryZh: '代词指代、推理与不规则过去式'
    },
    {
        pack: LANTERN_MARKET_PACK,
        chapterNumber: 4,
        track: 'foundations',
        badge: 'Chapter 4',
        badgeZh: '第 4 章',
        shortTitle: 'Lantern Market of Irregular Verbs',
        shortTitleZh: '不规则动词灯笼集市',
        focusSummary: 'Irregular past, routines & reading clues',
        focusSummaryZh: '不规则过去式、日常习惯与阅读线索'
    },
    {
        pack: CLOUDBRIDGE_WEATHER_PACK,
        chapterNumber: 5,
        track: 'bridge',
        badge: 'Chapter 5',
        badgeZh: '第 5 章',
        shortTitle: 'Cloudbridge Weather Station',
        shortTitleZh: '云桥气象站',
        focusSummary: 'Irregular past, routines & storm clues',
        focusSummaryZh: '不规则过去式、日常习惯与风暴线索'
    },
    {
        pack: FORGOTTEN_LETTERS_PACK,
        chapterNumber: 6,
        track: 'bridge',
        badge: 'Chapter 6',
        badgeZh: '第 6 章',
        shortTitle: 'Archive of Forgotten Letters',
        shortTitleZh: '遗忘信件档案馆',
        focusSummary: 'Irregular past, pronoun reference & postmark clues',
        focusSummaryZh: '不规则过去式、代词指代与邮戳线索'
    }
];

/** The Foundations Track chapters (Chapters 1–4), in chapter order. */
export const FOUNDATIONS_UNIT_PACKS: readonly StarterPackMeta[] = STARTER_UNIT_PACKS.filter((meta) => meta.track === 'foundations');

/** The Bridge Track chapters (Chapters 5–6), in chapter order. */
export const BRIDGE_UNIT_PACKS: readonly StarterPackMeta[] = STARTER_UNIT_PACKS.filter((meta) => meta.track === 'bridge');

/** Total items across the six built-in chapters (the zero-key curriculum library). */
export const STARTER_UNIT_PACK_ITEM_COUNT = STARTER_UNIT_PACKS.reduce((sum, meta) => sum + meta.pack.items.length, 0);

/** Resolves a built-in starter pack by id; unknown, empty, or missing ids return `undefined`. */
export function getStarterUnitPack(packId?: string | null): ReviewedUnitPack | undefined {
    if (!packId) return undefined;
    return STARTER_UNIT_PACKS.find((meta) => meta.pack.packId === packId)?.pack;
}

/** Catalogue entry for a built-in starter pack, or `undefined` for any other pack id. */
export function getStarterPackMeta(packId?: string | null): StarterPackMeta | undefined {
    if (!packId) return undefined;
    return STARTER_UNIT_PACKS.find((meta) => meta.pack.packId === packId);
}
