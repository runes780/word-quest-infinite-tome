import { buildReviewedUnitPack, serializeUnitPack, unitPackToMonsters, type BuildReviewedUnitPackInput, type ReviewedUnitPack, type UnitPackMonster } from './unitPack';
import type { DistractorFeedbackMap } from './distractorFeedback';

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
 *
 * Diagnostic distractor feedback (P03): the key trap items carry a bilingual
 * `distractorFeedback` map keyed by each wrong option. It explains why *that* option
 * tempted the learner (overgeneralized -ed on a shape-shifter, the present habit
 * form beside a past-time cue, `in` vs `at` before a clock time), so the repair
 * drawer coaches the exact misconception instead of repeating the generic rule.
 *
 * Mechanic-as-scaffold ladder (P10): `past-visited-spot-fix` / `past-went-spot-fix` opt into
 * `allowFreeInput`, so a level-0 re-serve asks the learner to type the fix from memory (the
 * choices stay one honest, hint-counting click away); at the default level 1 nothing changes.
 * `past-visited-build` and `prep-at-build` carry `distractorTiles`, tense and preposition traps
 * mixed into the pool at level <= 1 and hidden at level 2 (where the prefix lock scaffolds instead).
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
    /** Diagnostic coaching keyed by each wrong option (never the correct answer). */
    distractorFeedback?: DistractorFeedbackMap;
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
        // P10 free-production ladder: only at support level 0 does Step 2 become a typing box; the
        // default level-1 pack play and the repair round (level 2) keep the choices exactly as before.
        interactionPayload: { kind: 'spot-fix', tokens: ['Yesterday', 'Mia', 'visit', 'the', 'clockwork', 'library', '.'], bugIndex: 2, correctFix: 'visited', fixOptions: ['visited', 'visits', 'visit', 'visiting'], clueIndex: 0, gremlinId: 'clock-thief', allowFreeInput: true },
        distractorFeedback: {
            visits: { causeTag: 'tense_confusion', tip: 'Visits is the present habit form (Mia visits every day). Yesterday points to the past, so visit needs its -ed back.', tipZh: 'visits 是表示日常习惯的现在时（Mia visits every day）。Yesterday 指向过去，所以 visit 要把 -ed 加回去。' },
            visit: { causeTag: 'tense_confusion', tip: 'Visit is the base form, used after to or with I/you/we/they. Yesterday is a past-time clue, so the verb needs -ed.', tipZh: 'visit 是动词原形，用在 to 之后或 I/you/we/they 后面。Yesterday 是过去时间线索，动词要加 -ed。' },
            visiting: { causeTag: 'tense_confusion', tip: 'Visiting shows an action happening now (is visiting). Yesterday means it already finished, so use visited.', tipZh: 'visiting 表示正在进行的动作（is visiting）。Yesterday 说明动作已经完成，所以用 visited。' }
        }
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
        interactionPayload: { kind: 'spot-fix', tokens: ['Last', 'Sunday', 'Leo', 'play', 'chess', 'with', 'Ava', '.'], bugIndex: 3, correctFix: 'played', fixOptions: ['played', 'play', 'plays', 'playing'], clueIndex: 1, gremlinId: 'clock-thief' },
        distractorFeedback: {
            play: { causeTag: 'tense_confusion', tip: 'Play is the base form, used after to or with I/you/we/they. Last Sunday is a past-time clue, so the verb needs -ed.', tipZh: 'play 是动词原形，用在 to 之后或 I/you/we/they 后面。Last Sunday 是过去时间线索，动词要加 -ed。' },
            plays: { causeTag: 'tense_confusion', tip: 'Plays is the present habit form (Leo plays every Sunday). Last Sunday points to a finished game, so plays cannot fit.', tipZh: 'plays 是表示日常习惯的现在时（Leo plays every Sunday）。Last Sunday 指向已经结束的对局，所以 plays 不合适。' },
            playing: { causeTag: 'tense_confusion', tip: 'Playing needs a helper verb such as is playing. Last Sunday means the game already finished, so the -ed past form fits.', tipZh: 'playing 需要帮手动词（如 is playing）。Last Sunday 表示对局已经结束，所以要用 -ed 过去式。' }
        }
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
        interactionPayload: { kind: 'spot-fix', tokens: ['Yesterday', 'Mia', 'goed', 'up', 'the', 'clock', 'tower', 'stairs', '.'], bugIndex: 2, correctFix: 'went', fixOptions: ['went', 'goed', 'go', 'goes'], clueIndex: 0, gremlinId: 'clock-thief', allowFreeInput: true },
        distractorFeedback: {
            // The overgeneralization trap itself: -ed slapped onto a verb that shape-shifts instead.
            goed: { causeTag: 'distractor_trap', tip: 'Goed looks logical — you used the -ed rule! But go is a shape-shifter and never takes -ed. Its past form is a whole new word. Whisper it: go, went.', tipZh: 'goed 看起来很合理——你用上了 -ed 规则！但 go 是会变形的动词，从不加 -ed。它的过去式是一个全新的词。轻声读一读：go, went。' },
            go: { causeTag: 'tense_confusion', tip: 'Go is the base form. Yesterday is a past-time clue, so the verb must change — and go changes shape instead of adding -ed.', tipZh: 'go 是动词原形。Yesterday 是过去时间线索，动词必须变化——go 是变形，而不是加 -ed。' },
            goes: { causeTag: 'tense_confusion', tip: 'Goes is the present habit form for one person (Mia goes every day). Yesterday points to a finished trip, so goes cannot fit.', tipZh: 'goes 是第三人称单数的现在习惯形式（Mia goes every day）。Yesterday 指向已经结束的出行，所以 goes 不合适。' }
        }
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
        interactionPayload: { kind: 'spot-fix', tokens: ['Last', 'night', 'Leo', 'seed', 'a', 'glowing', 'owl', 'near', 'the', 'shelves', '.'], bugIndex: 3, correctFix: 'saw', fixOptions: ['saw', 'seed', 'see', 'sees'], clueIndex: 1, gremlinId: 'clock-thief' },
        distractorFeedback: {
            // `seed` even reads like a real word, which is exactly why the -ed trap is so sticky here.
            seed: { causeTag: 'distractor_trap', tip: 'Seed looks like see + -ed, but see is a shape-shifter and never takes -ed. Its past form is a new word. Careful: a seed is something you plant!', tipZh: 'seed 看起来像 see + -ed，但 see 是会变形的动词，从不加 -ed。它的过去式是一个新词。小心：seed 是种子！' },
            see: { causeTag: 'tense_confusion', tip: 'See is the base form. Last night is a past-time clue, so the verb must change to its past form.', tipZh: 'see 是动词原形。Last night 是过去时间线索，动词必须变成过去式。' },
            sees: { causeTag: 'tense_confusion', tip: 'Sees is the present habit form (Leo sees the owl every day). Last night means it already happened, so sees cannot fit.', tipZh: 'sees 是现在习惯形式（Leo sees the owl every day）。Last night 表示已经发生，所以 sees 不合适。' }
        }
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
        interactionPayload: { kind: 'spot-fix', tokens: ['Every', 'morning', 'Mia', 'walk', 'to', 'the', 'library', '.'], bugIndex: 3, correctFix: 'walks', fixOptions: ['walks', 'walk', 'walked', 'walking'], clueIndex: 1, gremlinId: 'echo-skip' },
        distractorFeedback: {
            walk: { causeTag: 'spelling_or_form', tip: 'Walk is the base form, used with I/you/we/they. Mia is one person, so the routine verb needs an -s: walks.', tipZh: 'walk 是动词原形，和 I/you/we/they 搭配。Mia 是一个人，习惯性动词要加 -s：walks。' },
            walked: { causeTag: 'tense_confusion', tip: 'Walked is the past form. Every morning describes a habit that repeats again and again, so it lives in the present.', tipZh: 'walked 是过去式。Every morning 描述一次又一次重复的习惯，所以用现在时。' },
            walking: { causeTag: 'spelling_or_form', tip: 'Walking needs a helper verb: is walking. The sentence has no is, so the simple present form walks fits best.', tipZh: 'walking 需要帮手：is walking。句子里没有 is，所以一般现在时 walks 最合适。' }
        }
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
        interactionPayload: { kind: 'spot-fix', tokens: ['Ava', 'read', 'a', 'map', 'every', 'Monday', '.'], bugIndex: 1, correctFix: 'reads', fixOptions: ['reads', 'read', 'readed', 'reading'], clueIndex: 4, gremlinId: 'echo-skip' },
        distractorFeedback: {
            read: { causeTag: 'spelling_or_form', tip: 'Read is the base form, used with I/you/we/they. Ava is one person, so the routine verb needs an -s: reads.', tipZh: 'read 是动词原形，和 I/you/we/they 搭配。Ava 是一个人，习惯性动词要加 -s：reads。' },
            // A second overgeneralized -ed trap: `readed` is not a word, and the sentence is not even past.
            readed: { causeTag: 'distractor_trap', tip: 'Readed is not a word! Read is a shape-shifter whose past form is spelled the same (read). Here the routine cue every Monday just asks for -s.', tipZh: 'readed 不是一个单词！read 是会变形的动词，过去式拼写一样（read）。这里 every Monday 只是习惯线索，加 -s 就行。' },
            reading: { causeTag: 'spelling_or_form', tip: 'Reading needs a helper verb: is reading. The sentence has no is, so the simple present form reads fits best.', tipZh: 'reading 需要帮手：is reading。句子里没有 is，所以一般现在时 reads 最合适。' }
        }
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
        interactionPayload: { kind: 'spot-fix', tokens: ['The', 'library', 'opens', 'in', 'nine', 'o’clock', '.'], bugIndex: 3, correctFix: 'at', fixOptions: ['at', 'in', 'on', 'under'], clueIndex: 5, gremlinId: 'signpost' },
        distractorFeedback: {
            in: { causeTag: 'preposition_place_time', tip: 'In is for longer periods: in June, in summer, in the morning. Nine o’clock is an exact clock time, and clock times take at.', tipZh: 'in 用于较长的时间段：in June、in summer、in the morning。nine o’clock 是具体的钟点，钟点用 at。' },
            on: { causeTag: 'preposition_place_time', tip: 'On is for days and dates: on Monday, on June 5th. Nine o’clock is a clock time, not a day, so it takes at.', tipZh: 'on 用于星期和日期：on Monday、on June 5th。nine o’clock 是钟点，不是日期，所以用 at。' },
            under: { causeTag: 'preposition_place_time', tip: 'Under tells where something is (under the desk), not when. This sentence is about time, and clock times take at.', tipZh: 'under 表示位置（under the desk），不表示时间。这句话说的是时间，钟点用 at。' }
        }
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
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['Mia’s birthday is in June.', 'Leo’s birthday is in July.', 'The summer fair is in August.'], evidenceIndices: [0, 1, 2], scaffoldCandidateIndices: [0, 1, 2], followUpPrompt: 'Which preposition goes before a month?' },
        distractorFeedback: {
            on: { causeTag: 'preposition_place_time', tip: 'On is for single days and dates: on Monday, on June 5th. A whole month is a longer period, and months take in.', tipZh: 'on 用于具体的某一天或日期：on Monday、on June 5th。整个月是更长的时间段，月份用 in。' },
            at: { causeTag: 'preposition_place_time', tip: 'At is for exact clock times: at nine o’clock. A month is a wide stretch of time, and wide stretches take in.', tipZh: 'at 用于具体的钟点：at nine o’clock。月份是一段较长的时间，较长的时间段用 in。' },
            under: { causeTag: 'preposition_place_time', tip: 'Under tells where something is (under the desk), not when. The story says in June, in July, in August: months take in.', tipZh: 'under 表示位置（under the desk），不表示时间。故事里说 in June、in July、in August：月份用 in。' }
        }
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
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['Mia found a brass key under the desk.', 'She polished it with a cloth.', 'Then the key began to glow.'], evidenceIndices: [0, 1], scaffoldCandidateIndices: [0, 1, 2] },
        distractorFeedback: {
            'the brass key': { causeTag: 'pronoun_reference', tip: 'The brass key is a thing (called it in the same sentence). She replaces the name of a person.', tipZh: '黄铜钥匙是物品（句中用 it 指代）。She 代替的是人名。' },
            'the desk': { causeTag: 'pronoun_reference', tip: 'The desk is a piece of furniture, not a person who can polish a key. Look back for the person in sentence one.', tipZh: '书桌是家具，不是能擦亮钥匙的人。回到第一句找做动作的人。' },
            'the cloth': { causeTag: 'pronoun_reference', tip: 'The cloth is the tool used for polishing. She refers to the person holding that cloth.', tipZh: '布是用来擦拭的工具。She 指的是拿着布的那个人。' }
        }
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
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['The clockwork owl perched on a brass branch.', 'Its eyes were two small gears.', 'At noon it hooted three times.'], evidenceIndices: [0], scaffoldCandidateIndices: [0, 2] },
        distractorFeedback: {
            'on a bookshelf': { causeTag: 'reading_detail', tip: 'A bookshelf sounds like a library place, but this passage never mentions one. Check the exact words after perched.', tipZh: '书架听起来像图书馆里的地方，但这段话并没有提到书架。看清 perched 后面的原词。' },
            'by a window': { causeTag: 'reading_detail', tip: 'No window appears in the three sentences. Look back at sentence one for where the owl perched.', tipZh: '这三句话里没有提到窗户。回到第一句看猫头鹰栖息在哪里。' },
            'under a ladder': { causeTag: 'reading_detail', tip: 'The passage mentions no ladder. Re-read sentence one to spot the exact perch.', tipZh: '短文里没有提到梯子。重读第一句，找出它确切的落脚处。' }
        }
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
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['Leo turned the brass key.', 'The shelf slid aside with a clunk.', 'A narrow stair led down into the dark.'], evidenceIndices: [1, 2], scaffoldCandidateIndices: [0, 1, 2] },
        distractorFeedback: {
            'The library closed early.': { causeTag: 'inference_gap', tip: 'Nothing in the passage mentions closing time. Connect the sliding shelf and the narrow stair going down.', tipZh: '短文没有提到闭馆时间。把移开的书架和向下的窄楼梯连起来想。' },
            'Leo lost the brass key.': { causeTag: 'inference_gap', tip: 'Leo just turned the key and triggered the shelf, so he did not lose it. Look at what appeared behind the shelf.', tipZh: 'Leo 刚刚转动了钥匙并触发了书架，并没有弄丢钥匙。看看书架后面露出了什么。' },
            'It started to rain.': { causeTag: 'inference_gap', tip: 'There is no weather clue here. Focus on the moving shelf and the dark stair behind it.', tipZh: '这里没有任何天气线索。把注意力放在移动的书架和后面的楼梯上。' }
        }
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
        interactionPayload: { kind: 'listen-first', spokenText: 'Mia polished the brass key until it shone.', transcriptHint: 'Mia polished the brass key until it shone. Here polished means ___.', hideTextByDefault: true },
        distractorFeedback: {
            'painted red': { causeTag: 'vocab_meaning', tip: 'Painting changes colour, not brightness. The clue "until it shone" tells us Mia made the brass bright and clean.', tipZh: '涂漆改变颜色，而不是光亮。线索“until it shone”说明 Mia 把黄铜弄得洁净发亮。' },
            'broke into pieces': { causeTag: 'vocab_meaning', tip: 'Breaking a key would not make it shine. Follow the clue "until it shone" to find the gentle cleaning action.', tipZh: '把钥匙弄碎不会让它发亮。跟着“until it shone”这条线索找清洁动作。' },
            'hid under a desk': { causeTag: 'vocab_meaning', tip: 'Hiding a key puts it out of sight, the opposite of making it shine. Re-read the clue at the end of the sentence.', tipZh: '藏起来会让钥匙看不见，与发亮正好相反。再读句尾的线索。' }
        }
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
        interactionPayload: { kind: 'listen-first', spokenText: 'Yesterday, Ava visited the map room.', transcriptHint: 'Yesterday, Ava ___ (visit) the map room.', hideTextByDefault: true },
        distractorFeedback: {
            visits: { causeTag: 'tense_confusion', tip: 'Visits is the present habit form (Ava visits every day). Yesterday points to a finished visit in the past.', tipZh: 'visits 是表示日常习惯的现在时（Ava visits every day）。Yesterday 指向过去已完成的一次造访。' },
            visit: { causeTag: 'tense_confusion', tip: 'Visit is the base form. Because Yesterday marks past time, a regular verb needs its -ed ending.', tipZh: 'visit 是动词原形。Yesterday 标明了过去时间，规则动词需要加上 -ed。' },
            visiting: { causeTag: 'tense_confusion', tip: 'Visiting needs a helper verb like is visiting for an action in progress. Yesterday marks a finished past event.', tipZh: 'visiting 需要帮手动词（如 is visiting）来表示正在进行。Yesterday 表示已经结束的过去事件。' }
        }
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
        interactionPayload: { kind: 'listen-first', spokenText: 'Every evening, Leo walks past the fountain.', transcriptHint: 'Every evening, Leo ___ (walk) past the fountain.', hideTextByDefault: true },
        distractorFeedback: {
            walk: { causeTag: 'spelling_or_form', tip: 'Walk is the base form for I/you/we/they. Leo is one person in a daily routine, so the verb needs an -s.', tipZh: 'walk 是搭配 I/you/we/they 的原形。Leo 是一个人且每天如此，动词需要加 -s。' },
            walked: { causeTag: 'tense_confusion', tip: 'Walked is the past tense. Every evening describes a repeating habit, which stays in the present.', tipZh: 'walked 是过去式。Every evening 描述反复发生的习惯，应该用一般现在时。' },
            walking: { causeTag: 'spelling_or_form', tip: 'Walking needs a helper verb such as is walking. Without is, use the simple present third-person form.', tipZh: 'walking 需要帮手动词（如 is walking）。句中没有 is，要用一般现在时第三人称单数形式。' }
        }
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
        // P10 distractor tile: at support level <= 1 the base form `visit` sits in the pool as a tense
        // trap the learner must leave out (the Clock-Thief's own disguise); at level 2 it is hidden and
        // the `Yesterday` starter is locked instead. `tiles` itself stays a permutation of `correctOrder`.
        interactionPayload: { kind: 'sentence-build', tiles: ['library', 'Mia', 'visited', 'the', 'Yesterday', '.'], correctOrder: ['Yesterday', 'Mia', 'visited', 'the', 'library', '.'], lockedPrefixCount: 1, distractorTiles: ['visit'] },
        distractorFeedback: {
            'Mia Yesterday visited the library.': { causeTag: 'spelling_or_form', tip: 'Time words like Yesterday belong at the very start or end of the sentence, not squeezed between the person and the verb.', tipZh: 'Yesterday 这样的时间词放在句首或句尾，不要夹在人物和动词中间。' },
            'Yesterday visited Mia the library.': { causeTag: 'spelling_or_form', tip: 'In an English statement, put the subject (who did it) before the verb right after the time word.', tipZh: '英文陈述句里，时间词后面要先放主语（谁做的），再放动词。' },
            'The library visited Yesterday Mia.': { causeTag: 'spelling_or_form', tip: 'A building cannot visit a person! Put the time word first, then the person doing the action.', tipZh: '图书馆不会去拜访人！把时间词放在最前面，再放发出动作的人物。' }
        }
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
        interactionPayload: { kind: 'sentence-build', tiles: ['the', 'Every', 'Mia', 'morning', 'walks', 'to', 'library', '.'], correctOrder: ['Every', 'morning', 'Mia', 'walks', 'to', 'the', 'library', '.'] },
        distractorFeedback: {
            'Mia every morning walks to the library.': { causeTag: 'spelling_or_form', tip: 'Keep the subject and verb together: place Every morning at the start, then the subject and verb right after.', tipZh: '让主语和动词紧挨着：把 Every morning 放在句首，后面紧跟主语和动词。' },
            'Every morning walks Mia to the library.': { causeTag: 'spelling_or_form', tip: 'After the time phrase, English puts the subject before the verb, not the verb first.', tipZh: '在时间短语之后，英语要先说主语再说动词，不要把动词提前。' },
            'To the library every morning Mia walks.': { causeTag: 'spelling_or_form', tip: 'The place phrase (to the library) belongs at the end after the verb, not at the front.', tipZh: '地点短语（to the library）应放在动词之后的句尾，不要放到句首。' }
        }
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
        // P10 distractor tiles: the Signpost's `in` / `on` join the pool as preposition traps, so the
        // learner must discriminate clock-time `at` from month / day prepositions instead of using
        // every tile. Two traps is the authored maximum.
        interactionPayload: { kind: 'sentence-build', tiles: ['nine', 'opens', 'The', 'at', 'library', 'o’clock', '.'], correctOrder: ['The', 'library', 'opens', 'at', 'nine', 'o’clock', '.'], distractorTiles: ['in', 'on'] },
        distractorFeedback: {
            'The library opens in nine o’clock.': { causeTag: 'preposition_place_time', tip: 'In is for longer periods such as months or seasons. An exact clock time takes at.', tipZh: 'in 用于月份或季节等较长时间段。具体的钟点前面要用 at。' },
            'At nine o’clock the library opens.': { causeTag: 'spelling_or_form', tip: 'Start with the subject (The library) and verb (opens), then finish with the clock-time phrase.', tipZh: '先写主语（The library）和动词（opens），最后再接钟点时间短语。' },
            'The library opens on nine o’clock.': { causeTag: 'preposition_place_time', tip: 'On is for days and dates (on Monday). Exact clock times use at instead of on.', tipZh: 'on 用于星期和日期（on Monday）。具体钟点要用 at，不用 on。' }
        }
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
        equivalenceGroup: 'equiv_past_regular_ed',
        distractorFeedback: {
            visits: { causeTag: 'tense_confusion', tip: 'Visits is the present habit form. Last Saturday points to a finished trip in the past, so the verb needs -ed.', tipZh: 'visits 是现在习惯形式。Last Saturday 指向过去已经完成的出行，动词要加 -ed。' },
            visit: { causeTag: 'tense_confusion', tip: 'Visit is the base form. Last Saturday is a past-time clue, so regular verbs add -ed.', tipZh: 'visit 是动词原形。Last Saturday 是过去时间线索，规则动词要加 -ed。' },
            visiting: { causeTag: 'tense_confusion', tip: 'Visiting needs a helper verb like is visiting. Last Saturday describes a finished event, not an ongoing one.', tipZh: 'visiting 需要帮手动词（如 is visiting）。Last Saturday 描述的是已完成事件，不是正在进行的动作。' }
        }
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
        equivalenceGroup: 'equiv_past_regular_ed',
        distractorFeedback: {
            visits: { causeTag: 'tense_confusion', tip: 'Visits is for a present routine. Two days ago clearly marks past time, so the verb takes -ed.', tipZh: 'visits 用于现在的习惯。Two days ago 明确表示过去时间，动词要加 -ed。' },
            visit: { causeTag: 'tense_confusion', tip: 'Visit is the base form. With Two days ago, a regular verb cannot stay bare — add -ed.', tipZh: 'visit 是动词原形。有 Two days ago 时规则动词不能保持原形，要加 -ed。' },
            visiting: { causeTag: 'tense_confusion', tip: 'Visiting requires a helper verb (is visiting) and shows action in progress, whereas Two days ago is finished.', tipZh: 'visiting 需要帮手动词（is visiting）表示正在进行，而 Two days ago 已经结束了。' }
        }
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
        equivalenceGroup: 'equiv_present_routine_s',
        distractorFeedback: {
            walk: { causeTag: 'spelling_or_form', tip: 'Walk is the base form for I/you/we/they. Because Leo is one person in a routine, add -s to the verb.', tipZh: 'walk 用于 I/you/we/they。Leo 是一个人且这是日常习惯，动词要加 -s。' },
            walked: { causeTag: 'tense_confusion', tip: 'Walked is the past tense. Every afternoon describes a habit that repeats, not one finished trip.', tipZh: 'walked 是过去式。Every afternoon 描述反复发生的习惯，不是一次已结束的出行。' },
            walking: { causeTag: 'spelling_or_form', tip: 'Walking needs a helper verb like is walking. Without is, use the simple present form with -s.', tipZh: 'walking 需要帮手动词（如 is walking）。句中没有 is，要用带 -s 的一般现在时。' }
        }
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
        equivalenceGroup: 'equiv_find_stated_place',
        distractorFeedback: {
            'in her pocket': { causeTag: 'reading_detail', tip: 'Her pocket is where Ava put the gear afterward, not where she found it. Check the verb "found" in sentence one.', tipZh: '口袋是 Ava 之后把齿轮放进去的地方，不是她发现它的地方。看清第一句中的 found。' },
            'on a bookshelf': { causeTag: 'reading_detail', tip: 'The two sentences never mention a bookshelf. Look back at sentence one right after "silver gear".', tipZh: '这两句话没有提到书架。回到第一句看 silver gear 后面的位置。' },
            'under a chair': { causeTag: 'reading_detail', tip: 'No chair appears in the passage. Re-read sentence one for the exact place where Ava found the gear.', tipZh: '短文里没有提到椅子。重读第一句找出 Ava 发现齿轮的确切地点。' }
        }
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
        equivalenceGroup: 'equiv_umbrella_grey_sky_rain',
        distractorFeedback: {
            'It is lunchtime.': { causeTag: 'inference_gap', tip: 'Neither sentence mentions food or noon. Connect the umbrella, rain boots, and grey sky as weather clues.', tipZh: '两句话都没有提到食物或中午。把雨伞、雨靴和变灰的天空当作天气线索连起来想。' },
            'The library is closed.': { causeTag: 'inference_gap', tip: 'The grey sky is above the library, but nothing says the doors are locked. Focus on what Ava packed.', tipZh: '灰色的天空在图书馆上方，但并没有说闭馆。关注 Ava 打包的物品。' },
            'Ava lost her boots.': { causeTag: 'inference_gap', tip: 'Ava packed her rain boots, so she still has them. Think about why someone packs rain gear under a grey sky.', tipZh: 'Ava 把雨靴装进了包里，并没有弄丢。想想为什么灰天下要带雨具。' }
        }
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
        gremlinId: 'clock-thief',
        distractorFeedback: {
            go: { causeTag: 'tense_confusion', tip: 'Go is the base form. Last weekend is a past-time clue, so the verb must change — and go changes shape instead of adding -ed.', tipZh: 'go 是动词原形。Last weekend 是过去时间线索，动词必须变化——go 是变形，而不是加 -ed。' },
            goes: { causeTag: 'tense_confusion', tip: 'Goes is the present habit form (Ava goes every week). Last weekend points to a finished trip, so goes cannot fit.', tipZh: 'goes 是现在习惯形式（Ava goes every week）。Last weekend 指向已经结束的出行，所以 goes 不合适。' },
            going: { causeTag: 'tense_confusion', tip: 'Going needs a helper verb: is going would mean the trip is happening now. Last weekend is finished, so use the past form.', tipZh: 'going 需要帮手：is going 表示出行正在发生。Last weekend 已经结束，所以用过去式。' }
        }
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
