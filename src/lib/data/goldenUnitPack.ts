import { buildReviewedUnitPack, serializeUnitPack, unitPackToMonsters, type BuildReviewedUnitPackInput, type ReviewedUnitPack, type UnitPackMonster } from './unitPack';

/**
 * Golden Upper-Primary Unit Pack — "Lost Clockwork Library: Past Tense & Story Clues".
 *
 * 23 completely synthetic, original items for Grades 4–6 that showcase all four
 * authentic mechanics (evidence-highlight, spot-fix, sentence-build,
 * listen-first), the Misconception Gremlins, and reviewed day-1 / day-7 /
 * transfer variants with strictly distinct contexts. Every grammar stem withholds
 * its answer (base form or cue only); every hint avoids the answer; every
 * explanation names the clue. The pack is validated on load by `validateUnitPack`,
 * so an editing mistake fails tests instead of reaching a learner.
 *
 * Past tense is taught as BOTH moves (P02 anti-overgeneralization guard): regular
 * verbs take -ed (visit -> visited) and high-frequency irregular verbs shape-shift
 * (go -> went, see -> saw). The irregular items deliberately offer the
 * overgeneralized form (*goed, *seed) as a distractor so a learner who only knows
 * "add -ed" meets the trap head-on instead of being silently rewarded.
 */

export const GOLDEN_UNIT_PACK_ID = 'golden-lost-clockwork-library';
export const GOLDEN_UNIT_PACK_CREATED_AT = '2026-12-02T00:00:00.000Z';

interface GoldenItem {
    id: string;
    type: 'vocab' | 'grammar' | 'reading';
    question: string;
    options: string[];
    correctAnswer: string;
    explanation: string;
    hint: string;
    skillTag: string;
    difficulty?: 'easy' | 'medium' | 'hard';
    questionMode: 'choice' | 'typing';
    learningObjectiveId: string;
    assessmentRole: 'practice' | 'delayed-probe' | 'transfer';
    reviewerStatus?: 'system-reviewed' | 'educator-approved' | 'educator-edited';
    supportLevel?: 0 | 1 | 2 | 3;
    sourceContextSpan: string;
    itemFamilyId: string;
    contextId: string;
    equivalenceGroup?: string;
    probeStage?: 'day-1' | 'day-7';
    transferDistance?: 'near' | 'far';
    gremlinId?: string;
    interactionPayload?: Record<string, unknown>;
}

// Mechanic items keep a self-contained, leak-free standard stem: the interaction component
// is only an alternate renderer, and the stem is what the text-only SRS re-serve shows.
const BUILD_INSTRUCTION = 'Choose the sentence that is built correctly.';
// Irregular-verb scaffold: names the trap (no -ed) without ever printing the answer.
const IRREGULAR_PAST_HINT = 'Find the past-time word first. This verb does not take -ed.';

const ITEMS: GoldenItem[] = [
    // --- Spot & Fix (7) -------------------------------------------------------
    {
        id: 'past-visited-spot-fix',
        type: 'grammar',
        question: 'Yesterday, Mia ___ (visit) the clockwork library. Choose the correct past-tense verb.',
        options: ['visited', 'visits', 'visit', 'visiting'],
        correctAnswer: 'visited',
        explanation: 'Yesterday signals the past, so the verb needs its -ed back.',
        hint: 'Find the past-time word first.',
        skillTag: 'past_tense:regular_ed',
        questionMode: 'typing',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Yesterday, Mia visited the clockwork library.',
        itemFamilyId: 'family_past_regular_visited',
        contextId: 'golden_past_visited_context_1',
        equivalenceGroup: 'equiv_past_regular_ed',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'spot-fix', tokens: ['Yesterday', 'Mia', 'visit', 'the', 'clockwork', 'library', '.'], bugIndex: 2, correctFix: 'visited', fixOptions: ['visited', 'visits', 'visit', 'visiting'], clueIndex: 0, gremlinId: 'clock-thief' }
    },
    {
        id: 'past-played-spot-fix',
        type: 'grammar',
        question: 'Last Sunday, Leo ___ (play) chess with Ava. Choose the correct past-tense verb.',
        options: ['played', 'play', 'plays', 'playing'],
        correctAnswer: 'played',
        explanation: 'Last Sunday signals the past, so played is the past form of play.',
        hint: 'Find the past-time word first.',
        skillTag: 'past_tense:regular_played',
        questionMode: 'typing',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Last Sunday, Leo played chess with Ava.',
        itemFamilyId: 'family_past_regular_played',
        contextId: 'golden_past_played_context_1',
        equivalenceGroup: 'equiv_past_regular_played_ed',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'spot-fix', tokens: ['Last', 'Sunday', 'Leo', 'play', 'chess', 'with', 'Ava', '.'], bugIndex: 3, correctFix: 'played', fixOptions: ['played', 'play', 'plays', 'playing'], clueIndex: 1, gremlinId: 'clock-thief' }
    },
    {
        // Irregular past #1: the Clock-Thief disguises `go` as `goed` instead of stealing an -ed.
        // `goed` is the overgeneralization trap and appears both as a stem option and as the bug.
        id: 'past-went-spot-fix',
        type: 'grammar',
        question: 'Yesterday, Mia ___ (go) up the clock tower stairs. Choose the correct past-tense verb.',
        options: ['went', 'go', 'goes', 'goed'],
        correctAnswer: 'went',
        explanation: 'Yesterday signals the past. Go is a shape-shifting irregular verb, so its past form is went, never goed.',
        hint: IRREGULAR_PAST_HINT,
        skillTag: 'past_tense:irregular_went',
        questionMode: 'typing',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Yesterday, Mia went up the clock tower stairs.',
        itemFamilyId: 'family_past_irregular_went',
        contextId: 'golden_past_went_context_1',
        equivalenceGroup: 'equiv_past_irregular_go_went',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'spot-fix', tokens: ['Yesterday', 'Mia', 'goed', 'up', 'the', 'clock', 'tower', 'stairs', '.'], bugIndex: 2, correctFix: 'went', fixOptions: ['went', 'goed', 'go', 'goes'], clueIndex: 0, gremlinId: 'clock-thief' }
    },
    {
        // Irregular past #2: `seed` is the -ed-slapped-on trap for `see`; the stem still withholds `saw`.
        id: 'past-saw-spot-fix',
        type: 'grammar',
        question: 'Last night, Leo ___ (see) a glowing owl near the shelves. Choose the correct past-tense verb.',
        options: ['saw', 'see', 'sees', 'seed'],
        correctAnswer: 'saw',
        explanation: 'Last night signals the past. See is a shape-shifting irregular verb, so its past form is saw, never seed.',
        hint: IRREGULAR_PAST_HINT,
        skillTag: 'past_tense:irregular_saw',
        questionMode: 'typing',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Last night, Leo saw a glowing owl near the shelves.',
        itemFamilyId: 'family_past_irregular_saw',
        contextId: 'golden_past_saw_context_1',
        equivalenceGroup: 'equiv_past_irregular_see_saw',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'spot-fix', tokens: ['Last', 'night', 'Leo', 'seed', 'a', 'glowing', 'owl', 'near', 'the', 'shelves', '.'], bugIndex: 3, correctFix: 'saw', fixOptions: ['saw', 'seed', 'see', 'sees'], clueIndex: 1, gremlinId: 'clock-thief' }
    },
    {
        id: 'present-walks-spot-fix',
        type: 'grammar',
        question: 'Every morning, Mia ___ (walk) to the library. Choose the correct verb form.',
        options: ['walks', 'walk', 'walked', 'walking'],
        correctAnswer: 'walks',
        explanation: 'Mia is one person in a daily routine, so the verb needs an -s.',
        hint: 'Check who does the action.',
        skillTag: 'present_simple:daily_routine',
        questionMode: 'typing',
        learningObjectiveId: 'present_simple',
        assessmentRole: 'practice',
        sourceContextSpan: 'Every morning, Mia walks to the library.',
        itemFamilyId: 'family_present_routine_third_person',
        contextId: 'golden_present_walks_context_1',
        equivalenceGroup: 'equiv_present_routine_s',
        gremlinId: 'echo-skip',
        interactionPayload: { kind: 'spot-fix', tokens: ['Every', 'morning', 'Mia', 'walk', 'to', 'the', 'library', '.'], bugIndex: 3, correctFix: 'walks', fixOptions: ['walks', 'walk', 'walked', 'walking'], clueIndex: 1, gremlinId: 'echo-skip' }
    },
    {
        id: 'present-reads-spot-fix',
        type: 'grammar',
        question: 'Ava ___ (read) a map every Monday. Choose the correct verb form.',
        options: ['reads', 'read', 'readed', 'reading'],
        correctAnswer: 'reads',
        explanation: 'Ava is one person and this is a routine, so reads completes the sentence.',
        hint: 'Check who does the action.',
        skillTag: 'present_simple:daily_reading',
        questionMode: 'typing',
        learningObjectiveId: 'present_simple',
        assessmentRole: 'practice',
        sourceContextSpan: 'Ava reads a map every Monday.',
        itemFamilyId: 'family_present_routine_third_person_reads',
        contextId: 'golden_present_reads_context_1',
        equivalenceGroup: 'equiv_present_routine_reads_s',
        gremlinId: 'echo-skip',
        interactionPayload: { kind: 'spot-fix', tokens: ['Ava', 'read', 'a', 'map', 'every', 'Monday', '.'], bugIndex: 1, correctFix: 'reads', fixOptions: ['reads', 'read', 'readed', 'reading'], clueIndex: 4, gremlinId: 'echo-skip' }
    },
    {
        id: 'prep-at-spot-fix',
        type: 'grammar',
        question: 'The library opens ___ nine o’clock. Choose the preposition for the clock time.',
        options: ['at', 'in', 'on', 'under'],
        correctAnswer: 'at',
        explanation: 'Use at before a clock time such as nine o’clock.',
        hint: 'Think about clock times.',
        skillTag: 'preposition_time:at',
        questionMode: 'typing',
        learningObjectiveId: 'preposition_place_time',
        assessmentRole: 'practice',
        sourceContextSpan: 'The library opens at nine o’clock.',
        itemFamilyId: 'family_preposition_clock_at',
        contextId: 'golden_prep_at_context_1',
        equivalenceGroup: 'equiv_at_clock_time',
        gremlinId: 'signpost',
        interactionPayload: { kind: 'spot-fix', tokens: ['The', 'library', 'opens', 'in', 'nine', 'o’clock', '.'], bugIndex: 3, correctFix: 'at', fixOptions: ['at', 'in', 'on', 'under'], clueIndex: 5, gremlinId: 'signpost' }
    },

    // --- Evidence Highlight (4) ---------------------------------------------
    {
        id: 'prep-in-month-evidence',
        type: 'grammar',
        question: 'Choose the preposition for a month such as June.',
        options: ['in', 'on', 'at', 'under'],
        correctAnswer: 'in',
        explanation: 'June is a month, and months take the preposition in.',
        hint: 'Think about months.',
        skillTag: 'preposition_time:in_month',
        questionMode: 'choice',
        learningObjectiveId: 'preposition_place_time',
        assessmentRole: 'practice',
        sourceContextSpan: 'Mia’s birthday is in June.',
        itemFamilyId: 'family_preposition_in_month',
        contextId: 'golden_prep_in_context_1',
        equivalenceGroup: 'equiv_in_month',
        gremlinId: 'signpost',
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['Mia’s birthday is in June.', 'Leo’s birthday is in July.', 'The summer fair is in August.'], evidenceIndices: [0, 1, 2], scaffoldCandidateIndices: [0, 1, 2], followUpPrompt: 'Which preposition goes before a month?' }
    },
    {
        id: 'pronoun-she-evidence',
        type: 'reading',
        question: 'Read: "Mia found a brass key under the desk. She polished it with a cloth." Who does She refer to?',
        options: ['Mia', 'the brass key', 'the desk', 'the cloth'],
        correctAnswer: 'Mia',
        explanation: 'She points back to Mia, the person who found the key.',
        hint: 'Look for the person the pronoun points back to.',
        skillTag: 'pronoun_reference:she',
        questionMode: 'choice',
        learningObjectiveId: 'pronoun_reference',
        assessmentRole: 'practice',
        sourceContextSpan: 'Mia found a brass key under the desk. She polished it with a cloth.',
        itemFamilyId: 'family_pronoun_subject_person',
        contextId: 'golden_pronoun_she_context_1',
        equivalenceGroup: 'equiv_she_named_person',
        gremlinId: 'mirror-trick',
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['Mia found a brass key under the desk.', 'She polished it with a cloth.', 'Then the key began to glow.'], evidenceIndices: [0, 1], scaffoldCandidateIndices: [0, 1, 2] }
    },
    {
        id: 'detail-owl-evidence',
        type: 'reading',
        question: 'Read: "The clockwork owl perched on a brass branch. Its eyes were two small gears. At noon it hooted three times." Where did the clockwork owl perch?',
        options: ['on a brass branch', 'on a bookshelf', 'by a window', 'under a ladder'],
        correctAnswer: 'on a brass branch',
        explanation: 'The first sentence directly states the owl perched on a brass branch.',
        hint: 'Find the sentence that tells where the owl sat.',
        skillTag: 'reading_detail:location',
        questionMode: 'choice',
        learningObjectiveId: 'reading_detail',
        assessmentRole: 'practice',
        sourceContextSpan: 'The clockwork owl perched on a brass branch.',
        itemFamilyId: 'family_reading_explicit_location',
        contextId: 'golden_detail_owl_context_1',
        equivalenceGroup: 'equiv_find_stated_place',
        gremlinId: 'fog-clue',
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['The clockwork owl perched on a brass branch.', 'Its eyes were two small gears.', 'At noon it hooted three times.'], evidenceIndices: [0], scaffoldCandidateIndices: [0, 2] }
    },
    {
        id: 'infer-passage-evidence',
        type: 'reading',
        question: 'Read: "Leo turned the brass key. The shelf slid aside with a clunk. A narrow stair led down into the dark." What can you infer?',
        options: ['A hidden passage opened.', 'The library closed early.', 'Leo lost the brass key.', 'It started to rain.'],
        correctAnswer: 'A hidden passage opened.',
        explanation: 'The shelf sliding aside and a stair leading down are clues that a passage opened.',
        hint: 'Connect the key and the sliding shelf.',
        skillTag: 'reading_inference:passage',
        questionMode: 'choice',
        learningObjectiveId: 'reading_inference',
        assessmentRole: 'practice',
        sourceContextSpan: 'Leo turned the brass key. The shelf slid aside with a clunk.',
        itemFamilyId: 'family_inference_hidden_passage',
        contextId: 'golden_infer_passage_context_1',
        equivalenceGroup: 'equiv_key_shelf_passage',
        gremlinId: 'fog-clue',
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['Leo turned the brass key.', 'The shelf slid aside with a clunk.', 'A narrow stair led down into the dark.'], evidenceIndices: [1, 2], scaffoldCandidateIndices: [0, 1, 2] }
    },

    // --- Listen First (3) ----------------------------------------------------
    {
        id: 'vocab-polished-listen',
        type: 'vocab',
        question: 'Read: "Mia polished the brass key until it shone." What does polished mean here?',
        options: ['rubbed until clean', 'painted red', 'broke into pieces', 'hid under a desk'],
        correctAnswer: 'rubbed until clean',
        explanation: 'Something shone after polishing, so polished means rubbed until clean.',
        hint: 'What do you do to make something shine?',
        skillTag: 'vocab_context:polished',
        questionMode: 'choice',
        learningObjectiveId: 'vocab_context_meaning',
        assessmentRole: 'practice',
        sourceContextSpan: 'Mia polished the brass key until it shone.',
        itemFamilyId: 'family_vocab_polished_context',
        contextId: 'golden_vocab_polished_context_1',
        equivalenceGroup: 'equiv_polished_shine',
        gremlinId: 'word-swap',
        interactionPayload: { kind: 'listen-first', spokenText: 'Mia polished the brass key until it shone.', transcriptHint: 'Mia polished the brass key until it shone. Here polished means ___.', hideTextByDefault: true }
    },
    {
        id: 'past-visited-listen',
        type: 'grammar',
        question: 'Yesterday, Ava ___ (visit) the map room. Which verb completes the sentence?',
        options: ['visited', 'visits', 'visit', 'visiting'],
        correctAnswer: 'visited',
        explanation: 'Yesterday signals the past, so visited completes the sentence.',
        hint: 'Find the past-time word first.',
        skillTag: 'past_tense:regular_ed',
        questionMode: 'choice',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Yesterday, Ava visited the map room.',
        itemFamilyId: 'family_past_regular_visited',
        contextId: 'golden_past_visited_context_2',
        equivalenceGroup: 'equiv_past_regular_ed',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'listen-first', spokenText: 'Yesterday, Ava visited the map room.', transcriptHint: 'Yesterday, Ava ___ (visit) the map room.', hideTextByDefault: true }
    },
    {
        id: 'present-walks-listen',
        type: 'grammar',
        question: 'Every evening, Leo ___ (walk) past the fountain. Which verb completes the sentence?',
        options: ['walks', 'walk', 'walked', 'walking'],
        correctAnswer: 'walks',
        explanation: 'Leo is one person in a daily routine, so walks completes the sentence.',
        hint: 'Listen for who does the action.',
        skillTag: 'present_simple:daily_routine',
        questionMode: 'choice',
        learningObjectiveId: 'present_simple',
        assessmentRole: 'practice',
        sourceContextSpan: 'Every evening, Leo walks past the fountain.',
        itemFamilyId: 'family_present_routine_third_person',
        contextId: 'golden_present_walks_context_2',
        equivalenceGroup: 'equiv_present_routine_s',
        gremlinId: 'echo-skip',
        interactionPayload: { kind: 'listen-first', spokenText: 'Every evening, Leo walks past the fountain.', transcriptHint: 'Every evening, Leo ___ (walk) past the fountain.', hideTextByDefault: true }
    },

    // --- Sentence Builder (3) ------------------------------------------------
    {
        id: 'past-visited-build',
        type: 'grammar',
        question: `${BUILD_INSTRUCTION} Start with the time word.`,
        options: ['Yesterday Mia visited the library.', 'Mia Yesterday visited the library.', 'Yesterday visited Mia the library.', 'The library visited Yesterday Mia.'],
        correctAnswer: 'Yesterday Mia visited the library.',
        explanation: 'Yesterday comes first, then the subject Mia, then the past verb.',
        hint: 'Begin with the time word, then the subject.',
        skillTag: 'past_tense:regular_ed',
        questionMode: 'typing',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Yesterday Mia visited the library.',
        itemFamilyId: 'family_past_regular_visited',
        contextId: 'golden_past_visited_context_3',
        equivalenceGroup: 'equiv_past_regular_ed',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'sentence-build', tiles: ['library', 'Mia', 'visited', 'the', 'Yesterday', '.'], correctOrder: ['Yesterday', 'Mia', 'visited', 'the', 'library', '.'], lockedPrefixCount: 1 }
    },
    {
        id: 'present-walks-build',
        type: 'grammar',
        question: `${BUILD_INSTRUCTION} Start with the time phrase.`,
        options: ['Every morning Mia walks to the library.', 'Mia every morning walks to the library.', 'Every morning walks Mia to the library.', 'To the library every morning Mia walks.'],
        correctAnswer: 'Every morning Mia walks to the library.',
        explanation: 'The time phrase comes first, then Mia, then the routine verb walks.',
        hint: 'Begin with the time phrase, then the subject.',
        skillTag: 'present_simple:daily_routine',
        questionMode: 'typing',
        learningObjectiveId: 'present_simple',
        assessmentRole: 'practice',
        sourceContextSpan: 'Every morning, Mia walks to the library.',
        itemFamilyId: 'family_present_routine_third_person',
        contextId: 'golden_present_walks_context_3',
        equivalenceGroup: 'equiv_present_routine_s',
        gremlinId: 'echo-skip',
        interactionPayload: { kind: 'sentence-build', tiles: ['the', 'Every', 'Mia', 'morning', 'walks', 'to', 'library', '.'], correctOrder: ['Every', 'morning', 'Mia', 'walks', 'to', 'the', 'library', '.'] }
    },
    {
        id: 'prep-at-build',
        type: 'grammar',
        question: `${BUILD_INSTRUCTION} Think about clock times.`,
        options: ['The library opens at nine o’clock.', 'The library opens in nine o’clock.', 'At nine o’clock the library opens.', 'The library opens on nine o’clock.'],
        correctAnswer: 'The library opens at nine o’clock.',
        explanation: 'Use at before a clock time such as nine o’clock.',
        hint: 'Think about clock times.',
        skillTag: 'preposition_time:at',
        questionMode: 'typing',
        learningObjectiveId: 'preposition_place_time',
        assessmentRole: 'practice',
        sourceContextSpan: 'The library opens at nine o’clock.',
        itemFamilyId: 'family_preposition_clock_at',
        contextId: 'golden_prep_at_context_2',
        equivalenceGroup: 'equiv_at_clock_time',
        gremlinId: 'signpost',
        interactionPayload: { kind: 'sentence-build', tiles: ['nine', 'opens', 'The', 'at', 'library', 'o’clock', '.'], correctOrder: ['The', 'library', 'opens', 'at', 'nine', 'o’clock', '.'] }
    },

    // --- Reviewed probes and transfer (6) -----------------------------------
    {
        id: 'past-visited-day-1',
        type: 'grammar',
        question: 'Last Saturday, Leo ___ (visit) the museum. Choose the correct past-tense verb.',
        options: ['visited', 'visits', 'visit', 'visiting'],
        correctAnswer: 'visited',
        explanation: 'Last Saturday signals the past, so visited is correct.',
        hint: 'Find the past-time word first.',
        skillTag: 'past_tense:regular_ed',
        questionMode: 'choice',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-1',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'Last Saturday, Leo visited the museum.',
        itemFamilyId: 'family_past_regular_visited',
        contextId: 'golden_past_visited_context_4',
        equivalenceGroup: 'equiv_past_regular_ed'
    },
    {
        id: 'past-visited-day-7',
        type: 'grammar',
        question: 'Two days ago, Ava ___ (visit) the garden. Choose the correct past-tense verb.',
        options: ['visited', 'visits', 'visit', 'visiting'],
        correctAnswer: 'visited',
        explanation: 'Two days ago signals the past, so visited is correct.',
        hint: 'Find the past-time word first.',
        skillTag: 'past_tense:regular_ed',
        questionMode: 'choice',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-7',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'Two days ago, Ava visited the garden.',
        itemFamilyId: 'family_past_regular_visited',
        contextId: 'golden_past_visited_context_5',
        equivalenceGroup: 'equiv_past_regular_ed'
    },
    {
        id: 'present-walks-day-1',
        type: 'grammar',
        question: 'Every afternoon, Leo ___ (walk) to the park. Which verb form completes the routine?',
        options: ['walks', 'walk', 'walked', 'walking'],
        correctAnswer: 'walks',
        explanation: 'Leo is one person in a routine, so walks completes the sentence.',
        hint: 'Check who does the action.',
        skillTag: 'present_simple:daily_routine',
        questionMode: 'choice',
        learningObjectiveId: 'present_simple',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-1',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'Every afternoon, Leo walks to the park.',
        itemFamilyId: 'family_present_routine_third_person',
        contextId: 'golden_present_walks_context_4',
        equivalenceGroup: 'equiv_present_routine_s'
    },
    {
        id: 'detail-gear-transfer',
        type: 'reading',
        question: 'Read: "Ava found a silver gear beside the fountain. She put it in her pocket." Where did Ava find the gear?',
        options: ['beside the fountain', 'in her pocket', 'on a bookshelf', 'under a chair'],
        correctAnswer: 'beside the fountain',
        explanation: 'The sentence directly states Ava found the gear beside the fountain.',
        hint: 'Find the sentence about the silver gear.',
        skillTag: 'reading_detail:location',
        questionMode: 'choice',
        learningObjectiveId: 'reading_detail',
        assessmentRole: 'transfer',
        transferDistance: 'near',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'Ava found a silver gear beside the fountain.',
        itemFamilyId: 'family_reading_explicit_location',
        contextId: 'golden_detail_gear_context_1',
        equivalenceGroup: 'equiv_find_stated_place'
    },
    {
        id: 'infer-rain-transfer',
        type: 'reading',
        question: 'Read: "Ava packed an umbrella and rain boots. The sky above the library turned grey." What can you infer?',
        options: ['It may rain soon.', 'It is lunchtime.', 'The library is closed.', 'Ava lost her boots.'],
        correctAnswer: 'It may rain soon.',
        explanation: 'An umbrella, rain boots, and a grey sky are clues that it may rain.',
        hint: 'Connect the umbrella and the grey sky.',
        skillTag: 'reading_inference:weather',
        questionMode: 'choice',
        learningObjectiveId: 'reading_inference',
        assessmentRole: 'transfer',
        transferDistance: 'near',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'Ava packed an umbrella and rain boots. The sky above the library turned grey.',
        itemFamilyId: 'family_inference_weather_umbrella',
        contextId: 'golden_infer_rain_context_1',
        equivalenceGroup: 'equiv_umbrella_grey_sky_rain'
    },
    {
        // Irregular past transfer: same target as `past-went-spot-fix` (shared family +
        // equivalence group) in a strictly fresh context (museum, not the clock tower).
        id: 'past-went-transfer',
        type: 'grammar',
        question: 'Last weekend, Ava ___ (go) to the museum with her class. Choose the correct past-tense verb.',
        options: ['went', 'go', 'goes', 'going'],
        correctAnswer: 'went',
        explanation: 'Last weekend signals the past, and go is a shape-shifter: its past form is went.',
        hint: IRREGULAR_PAST_HINT,
        skillTag: 'past_tense:irregular_went',
        questionMode: 'choice',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'transfer',
        transferDistance: 'near',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'Last weekend, Ava went to the museum with her class.',
        itemFamilyId: 'family_past_irregular_went',
        contextId: 'golden_past_went_context_2',
        equivalenceGroup: 'equiv_past_irregular_go_went',
        gremlinId: 'clock-thief'
    }
];

const goldenInput: BuildReviewedUnitPackInput = {
    packId: GOLDEN_UNIT_PACK_ID,
    title: 'Lost Clockwork Library: Past Tense & Story Clues',
    titleZh: '失落的发条图书馆：过去时与故事线索',
    description: 'A synthetic upper-primary unit: catch the Clock-Thief, Echo-Skip, and Signpost Gremlins, find story clues, and earn delayed and transfer stamps.',
    gradeBand: 'upper-primary',
    reviewerStatus: 'system-reviewed',
    createdAt: GOLDEN_UNIT_PACK_CREATED_AT,
    items: ITEMS.map((entry) => ({ ...entry, difficulty: entry.difficulty ?? 'medium' }))
};

export const GOLDEN_UNIT_PACK: ReviewedUnitPack = buildReviewedUnitPack(goldenInput);
export const GOLDEN_UNIT_PACK_JSON: string = serializeUnitPack(GOLDEN_UNIT_PACK);
export const GOLDEN_UNIT_PACK_ITEM_COUNT = ITEMS.length;

export function goldenUnitPackMonsters(): UnitPackMonster[] {
    return unitPackToMonsters(GOLDEN_UNIT_PACK);
}
