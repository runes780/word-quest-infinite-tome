import { buildReviewedUnitPack, serializeUnitPack, unitPackToMonsters, type BuildReviewedUnitPackInput, type ReviewedUnitPack, type UnitPackMonster } from './unitPack';
import { BUILD_INSTRUCTION, CREATED_AT, IRREGULAR_PAST_HINT, type StarterItem } from './starterPackAuthoring';

/**
 * Chapter 5 · Cloudbridge Weather Station · Classroom Ecosystem V4 / R05 (Bridge Track).
 *
 * A hilltop weather station that Rowan and Mei keep running with Old Wren: a barometer wall, a wind
 * vane, a storm glass, a rain gauge, and a string of signal kites. The chapter is the first Bridge
 * Track chapter (`gradeBand: 'bridge'`, lower-secondary / CEFR A2 → B1), so it keeps the zero-key
 * library's coaching moves and raises the reading load:
 *
 *   1. It teaches four more shape-shifting verbs (`fly -> flew`, `know -> knew`, `keep -> kept`,
 *      `tell -> told`) with the overgeneralized forms (`flied`, `knowed`, `keeped`, `telled`) planted as
 *      traps beside a third-person -s routine and a place preposition (`beside`), so the Clock-Thief is
 *      met again with the same coaching move Chapters 3 and 4 taught (P02). The Signpost trap is a
 *      bridge-level misconception: `between` misapplied to a single landmark (Chapter 4 taught it for two).
 *   2. Its reading items carry three-sentence passages and a pronoun that sits on the far side of a
 *      subordinate clause (`while Mei studied the storm glass. She …`), the bridge-level step up from the
 *      adjacent-sentence pronouns of the Foundations chapters.
 *
 * Every item is synthetic and original; nothing resembles a real student, class, or textbook passage.
 * The pack is built through `buildReviewedUnitPack` with `reviewerStatus: 'system-reviewed'`, so
 * `validateUnitPack` runs on load. Authoring rules are the ones `starterUnitPacks.ts` documents.
 *
 * Practice (14 items, one chapter sitting is `selectSessionItems(practice, 10)`):
 *  - Four irregular-verb items in the default session, each with its `-ed` trap as an explicit wrong
 *    option, `IRREGULAR_PAST_HINT`, the Clock-Thief, and bilingual coaching for every wrong option. The
 *    Spot & Fix irregulars opt into `allowFreeInput` (P10): at support level 0 the learner types the fix.
 *  - The routine (`records`) and the place preposition (`beside`) each ship as a Spot & Fix plus a
 *    Sentence Builder of the same family, so each builder's trap tiles are coached wrong options of its
 *    own Spot & Fix sibling (P10 / P11) and the two Spot & Fix items stay out of the default session as
 *    Twin Verification Check siblings. A third builder (`told`) plants its family's `-ed` trap as a tile.
 *  - Reading for detail, inference, pronoun reference, and vocabulary in context round out the seven
 *    objectives; the default ten-page session covers every objective and all four mechanics.
 *
 * Measurement (6 items): every probe re-measures the exact family and skill tag the chapter practised, in a
 * context no practice item uses; every transfer item is a fresh, near-transfer context at zero support.
 * All of them are plain choices with no mechanic scaffold, and all carry bilingual coaching for every
 * wrong option. The Bridge chapters widen the offline Gold-Seal matrix with a second family per slot; the
 * Foundations chapters alone already complete it, so no slot here depends on a Bridge chapter.
 */

export const CLOUDBRIDGE_WEATHER_PACK_ID = 'starter-cloudbridge-weather';

const CLOUDBRIDGE_WEATHER_ITEMS: StarterItem[] = [
    // --- Default-session order (0–9): one item per family, scarcest mechanic first --------------
    {
        // Irregular past #1: the Clock-Thief disguises `fly` as `flied` instead of stealing an -ed.
        id: 'cloudbridge-past-flew-spot-fix',
        type: 'grammar',
        question: 'Yesterday, Rowan ___ (fly) the signal kite above the ridge. Choose the correct past-tense verb.',
        options: ['flew', 'flied', 'fly', 'flies'],
        correctAnswer: 'flew',
        explanation: 'Yesterday signals the past. Fly is a shape-shifting irregular verb, so its past form is flew, never flied.',
        hint: IRREGULAR_PAST_HINT,
        skillTag: 'past_tense:irregular_flew',
        questionMode: 'typing',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Yesterday, Rowan flew the signal kite above the ridge.',
        itemFamilyId: 'family_past_irregular_flew',
        contextId: 'cloudbridge_past_flew_context_1',
        equivalenceGroup: 'equiv_past_irregular_fly_flew',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'spot-fix', tokens: ['Yesterday', 'Rowan', 'flied', 'the', 'signal', 'kite', 'above', 'the', 'ridge', '.'], bugIndex: 2, correctFix: 'flew', fixOptions: ['flew', 'flied', 'fly', 'flies'], clueIndex: 0, gremlinId: 'clock-thief', allowFreeInput: true },
        distractorFeedback: {
            // The overgeneralization trap itself: -ed slapped onto a verb that shape-shifts instead.
            flied: { causeTag: 'distractor_trap', tip: 'Flied looks logical — you used the -ed rule! But fly is a shape-shifter and never takes -ed. Its past form is a whole new word. Whisper it: fly, flew.', tipZh: 'flied 看起来很合理——你用上了 -ed 规则！但 fly 是会变形的动词，从不加 -ed。它的过去式是一个全新的词。轻声读一读：fly, flew。' },
            fly: { causeTag: 'tense_confusion', tip: 'Fly is the base form. Yesterday is a past-time clue, so the verb must change — and fly changes shape instead of adding -ed.', tipZh: 'fly 是动词原形。Yesterday 是过去时间线索，动词必须变化——fly 是变形，而不是加 -ed。' },
            flies: { causeTag: 'tense_confusion', tip: 'Flies is the present habit form for one person (Rowan flies the kite every week). Yesterday points to a finished action, so flies cannot fit.', tipZh: 'flies 是第三人称单数的现在习惯形式（Rowan flies the kite every week）。Yesterday 指向已经结束的动作，所以 flies 不合适。' }
        }
    },
    {
        // Pronoun reference across a subordinate clause: She comes after the clause about Mei, not Rowan.
        id: 'cloudbridge-pronoun-she-evidence',
        type: 'reading',
        question: 'Read: "Rowan copied the barometer reading into the ledger while Mei studied the storm glass. She tapped its cloudy surface and reached for her coat. The wind was rising again." Who does She refer to?',
        options: ['Mei', 'Rowan', 'the storm glass', 'the ledger'],
        correctAnswer: 'Mei',
        explanation: 'She points back to Mei, the person who studied the storm glass and tapped its cloudy surface.',
        hint: 'Look for the person who studied the storm glass.',
        skillTag: 'pronoun_reference:she',
        questionMode: 'choice',
        learningObjectiveId: 'pronoun_reference',
        assessmentRole: 'practice',
        sourceContextSpan: 'Rowan copied the barometer reading into the ledger while Mei studied the storm glass. She tapped its cloudy surface and reached for her coat.',
        itemFamilyId: 'family_pronoun_subject_she',
        contextId: 'cloudbridge_pronoun_she_context_1',
        equivalenceGroup: 'equiv_she_named_person',
        gremlinId: 'mirror-trick',
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['Rowan copied the barometer reading into the ledger while Mei studied the storm glass.', 'She tapped its cloudy surface and reached for her coat.', 'The wind was rising again.'], evidenceIndices: [0, 1], scaffoldCandidateIndices: [0, 1, 2] },
        distractorFeedback: {
            Rowan: { causeTag: 'pronoun_reference', tip: 'Rowan copied the reading into the ledger, but She comes right after the clause about Mei, who studied the storm glass.', tipZh: 'Rowan 把读数抄进账本，但 She 紧跟在写 Mei 的从句后面，是 Mei 在观察风暴镜。' },
            'the storm glass': { causeTag: 'pronoun_reference', tip: 'The storm glass is what Mei studied and tapped. She replaces the name of a person, and that person is Mei.', tipZh: '风暴镜是 Mei 观察并轻敲的东西。She 代替的是人名，这个人就是 Mei。' },
            'the ledger': { causeTag: 'pronoun_reference', tip: 'The ledger is where the reading was copied. She is the person who tapped the glass: Mei.', tipZh: '账本是抄写读数的地方。She 是轻敲镜面的那个人：Mei。' }
        }
    },
    {
        // Vocabulary in context: the Word-Swap muddles `gust`; the snapped string is the clue.
        id: 'cloudbridge-vocab-gust-listen',
        type: 'vocab',
        question: 'Read: "A sudden gust snapped the kite string, and the kite tumbled toward the pines." What does gust mean here?',
        options: ['a short, strong wind', 'a heavy rain', 'a loud clap of thunder', 'a bright flash'],
        correctAnswer: 'a short, strong wind',
        explanation: 'The gust snapped the kite string and blew the kite toward the pines, so gust means a short, strong wind.',
        hint: 'What could snap a kite string and blow the kite away?',
        skillTag: 'vocab_context:gust',
        questionMode: 'choice',
        learningObjectiveId: 'vocab_context_meaning',
        assessmentRole: 'practice',
        sourceContextSpan: 'A sudden gust snapped the kite string, and the kite tumbled toward the pines.',
        itemFamilyId: 'family_vocab_gust_context',
        contextId: 'cloudbridge_vocab_gust_context_1',
        equivalenceGroup: 'equiv_gust_short_strong_wind',
        gremlinId: 'word-swap',
        interactionPayload: { kind: 'listen-first', spokenText: 'A sudden gust snapped the kite string, and the kite tumbled toward the pines.', transcriptHint: 'A sudden gust snapped the kite string, and the kite tumbled toward the pines. Here gust means ___.', hideTextByDefault: true },
        distractorFeedback: {
            'a heavy rain': { causeTag: 'vocab_meaning', tip: 'Rain would wet the kite, but nothing here is wet. The clue is the snapped string and the tumbling kite: a sudden push of air did that.', tipZh: '雨水会打湿风筝，但这里没有提到湿。线索是绷断的线和翻滚的风筝：是一股突然的气流造成的。' },
            'a loud clap of thunder': { causeTag: 'vocab_meaning', tip: 'Thunder is a sound, and a sound cannot snap a string. The clues are the snapped string and the kite blowing toward the pines.', tipZh: '雷是声音，声音不会绷断风筝线。线索是绷断的线和被吹向松树的风筝。' },
            'a bright flash': { causeTag: 'vocab_meaning', tip: 'A flash is light, and light cannot move a kite. The gust pushed the kite hard enough to snap the string.', tipZh: '闪光是光，光不会移动风筝。是阵风用力推风筝，绷断了线。' }
        }
    },
    {
        // Sentence Builder for the routine: the Echo-Skip's bare `record` is the trap beside `records`.
        id: 'cloudbridge-present-records-build',
        type: 'grammar',
        question: `${BUILD_INSTRUCTION} Start with the time phrase.`,
        options: ['Every morning Mei records the barometer reading in the logbook.', 'Every morning Mei record the barometer reading in the logbook.', 'Mei every morning records the barometer reading in the logbook.', 'Every morning records Mei the barometer reading in the logbook.'],
        correctAnswer: 'Every morning Mei records the barometer reading in the logbook.',
        explanation: 'The time phrase comes first, then Mei, then the routine verb records.',
        hint: 'Begin with the time phrase, then the subject.',
        skillTag: 'present_simple:morning_logbook',
        questionMode: 'typing',
        learningObjectiveId: 'present_simple',
        assessmentRole: 'practice',
        sourceContextSpan: 'Every morning, Mei records the barometer reading in the logbook.',
        itemFamilyId: 'family_present_routine_records',
        contextId: 'cloudbridge_present_records_context_2',
        equivalenceGroup: 'equiv_present_routine_records_s',
        gremlinId: 'echo-skip',
        interactionPayload: { kind: 'sentence-build', tiles: ['logbook', 'Mei', 'records', 'the', 'Every', 'morning', 'in', 'the', 'barometer', 'reading', '.'], correctOrder: ['Every', 'morning', 'Mei', 'records', 'the', 'barometer', 'reading', 'in', 'the', 'logbook', '.'], distractorTiles: ['record'] },
        distractorFeedback: {
            'Every morning Mei record the barometer reading in the logbook.': { causeTag: 'spelling_or_form', tip: 'Record is the base form. Mei is one person in a morning routine, so the verb needs an -s: records.', tipZh: 'record 是动词原形。Mei 是一个人，这是每天早晨的习惯，所以动词要加 -s：records。' },
            'Mei every morning records the barometer reading in the logbook.': { causeTag: 'spelling_or_form', tip: 'The words are all right, but the time phrase belongs first: Every morning Mei records …', tipZh: '词都对，但时间短语应该放在最前面：Every morning Mei records …' },
            'Every morning records Mei the barometer reading in the logbook.': { causeTag: 'spelling_or_form', tip: 'The verb records cannot come before the person who does it. Put Mei first: Every morning Mei records …', tipZh: '动词 records 不能放在做动作的人前面。先把 Mei 放在前面：Every morning Mei records …' }
        }
    },
    {
        // Irregular past #2 as a Spot & Fix: `knowed` is the disguised token, `knew` the fix.
        id: 'cloudbridge-past-knew-spot-fix',
        type: 'grammar',
        question: 'Last night, Mei ___ (know) a storm was coming because the storm glass had clouded over. Choose the correct past-tense verb.',
        options: ['knew', 'knowed', 'know', 'knows'],
        correctAnswer: 'knew',
        explanation: 'Last night signals the past. Know is a shape-shifting irregular verb, so its past form is knew, never knowed.',
        hint: IRREGULAR_PAST_HINT,
        skillTag: 'past_tense:irregular_knew',
        questionMode: 'typing',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Last night, Mei knew a storm was coming because the storm glass had clouded over.',
        itemFamilyId: 'family_past_irregular_knew',
        contextId: 'cloudbridge_past_knew_context_1',
        equivalenceGroup: 'equiv_past_irregular_know_knew',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'spot-fix', tokens: ['Last', 'night', 'Mei', 'knowed', 'a', 'storm', 'was', 'coming', 'because', 'the', 'storm', 'glass', 'had', 'clouded', 'over', '.'], bugIndex: 3, correctFix: 'knew', fixOptions: ['knew', 'knowed', 'know', 'knows'], clueIndex: 1, gremlinId: 'clock-thief', allowFreeInput: true },
        distractorFeedback: {
            knowed: { causeTag: 'distractor_trap', tip: 'Knowed looks logical — you used the -ed rule! But know is a shape-shifter and never takes -ed. Its past form is a whole new word. Whisper it: know, knew.', tipZh: 'knowed 看起来很合理——你用上了 -ed 规则！但 know 是会变形的动词，从不加 -ed。它的过去式是一个全新的词。轻声读一读：know, knew。' },
            know: { causeTag: 'tense_confusion', tip: 'Know is the base form. Last night is a past-time clue, so the verb must change — and know changes shape instead of adding -ed.', tipZh: 'know 是动词原形。Last night 是过去时间线索，动词必须变化——know 是变形，而不是加 -ed。' },
            knows: { causeTag: 'tense_confusion', tip: 'Knows is the present habit form for one person (Mei knows the signs well). Last night points to a finished moment, so knows cannot fit.', tipZh: 'knows 是第三人称单数的现在习惯形式（Mei knows the signs well）。Last night 指向已经结束的时刻，所以 knows 不合适。' }
        }
    },
    {
        // Sentence Builder for the place preposition: the Signpost's `between` and `under` are the traps.
        id: 'cloudbridge-prep-beside-build',
        type: 'grammar',
        question: `${BUILD_INSTRUCTION} Think about where one thing stands next to another.`,
        options: ['The rain gauge stands beside the old wind vane.', 'The rain gauge stands between the old wind vane.', 'The rain gauge stands under the old wind vane.', 'The rain gauge stands on the old wind vane.'],
        correctAnswer: 'The rain gauge stands beside the old wind vane.',
        explanation: 'Between needs one thing on each side, but there is only one wind vane here. Beside tells where the rain gauge stands: next to it.',
        hint: 'Think about where one thing stands next to another.',
        skillTag: 'preposition_place:beside',
        questionMode: 'typing',
        learningObjectiveId: 'preposition_place_time',
        assessmentRole: 'practice',
        sourceContextSpan: 'The rain gauge stands beside the old wind vane.',
        itemFamilyId: 'family_preposition_place_beside',
        contextId: 'cloudbridge_prep_beside_context_2',
        equivalenceGroup: 'equiv_beside_place',
        gremlinId: 'signpost',
        interactionPayload: { kind: 'sentence-build', tiles: ['vane', 'stands', 'The', 'beside', 'rain', 'old', 'gauge', 'wind', 'the', '.'], correctOrder: ['The', 'rain', 'gauge', 'stands', 'beside', 'the', 'old', 'wind', 'vane', '.'], distractorTiles: ['between', 'under'] },
        distractorFeedback: {
            'The rain gauge stands between the old wind vane.': { causeTag: 'preposition_place_time', tip: 'Between needs one thing on each side, but there is only one wind vane. The gauge is next to it: beside.', tipZh: 'between 需要两边各有一个东西，但这里只有一个风向标。雨量计在它旁边：beside。' },
            'The rain gauge stands under the old wind vane.': { causeTag: 'preposition_place_time', tip: 'Under is for being below something. The gauge does not sit beneath the vane; it stands next to it: beside.', tipZh: 'under 表示在……下面。雨量计不在风向标下面，而是在它旁边：beside。' },
            'The rain gauge stands on the old wind vane.': { causeTag: 'preposition_place_time', tip: 'On is for resting on a surface. The gauge is not on top of the vane; it stands next to it: beside.', tipZh: 'on 表示在……上面。雨量计不在风向标上面，而是在它旁边：beside。' }
        }
    },
    {
        // Irregular past #3 as a Listen First retrieval: hear `kept` before reading it. Red-Team P2-1: the stem
        // pairs the finished adverb `Last week` with a finished completion (`up to date`), not with the habitual
        // `every morning`, so the past form is the only form that fits the whole sentence.
        id: 'cloudbridge-past-kept-listen',
        type: 'grammar',
        question: 'Last week, Rowan ___ (keep) the wind vane log up to date. Which verb completes the sentence?',
        options: ['kept', 'keeped', 'keep', 'keeps'],
        correctAnswer: 'kept',
        explanation: 'Last week signals the past. Keep is a shape-shifting irregular verb, so its past form is kept, never keeped.',
        hint: IRREGULAR_PAST_HINT,
        skillTag: 'past_tense:irregular_kept',
        questionMode: 'choice',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Last week, Rowan kept the wind vane log up to date.',
        itemFamilyId: 'family_past_irregular_kept',
        contextId: 'cloudbridge_past_kept_context_1',
        equivalenceGroup: 'equiv_past_irregular_keep_kept',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'listen-first', spokenText: 'Last week, Rowan kept the wind vane log up to date.', transcriptHint: 'Last week, Rowan ___ (keep) the wind vane log up to date.', hideTextByDefault: true },
        distractorFeedback: {
            keeped: { causeTag: 'distractor_trap', tip: 'Keeped looks logical — you used the -ed rule! But keep is a shape-shifter and never takes -ed. Its past form is a whole new word. Whisper it: keep, kept.', tipZh: 'keeped 看起来很合理——你用上了 -ed 规则！但 keep 是会变形的动词，从不加 -ed。它的过去式是一个全新的词。轻声读一读：keep, kept。' },
            keep: { causeTag: 'tense_confusion', tip: 'Keep is the base form. Last week is a past-time clue, so the verb must change — and keep changes shape instead of adding -ed.', tipZh: 'keep 是动词原形。Last week 是过去时间线索，动词必须变化——keep 是变形，而不是加 -ed。' },
            keeps: { causeTag: 'tense_confusion', tip: 'Keeps is the present habit form for one person (Rowan keeps the log every week). Last week points to a finished week, so keeps cannot fit.', tipZh: 'keeps 是第三人称单数的现在习惯形式（Rowan keeps the log every week）。Last week 指向已经结束的那一周，所以 keeps 不合适。' }
        }
    },
    {
        // Reading for detail across three sentences: the Fog-Clue hides the sentence about the left dial.
        id: 'cloudbridge-detail-cracked-evidence',
        type: 'reading',
        question: 'Read: "The barometer wall held three brass dials. The left dial had a cracked face, and the middle one was polished bright. Rowan wrote the readings in the ledger at noon." What was wrong with the left dial?',
        options: ['its face was cracked', 'it was polished bright', 'it was missing', 'it showed the wrong time'],
        correctAnswer: 'its face was cracked',
        explanation: 'The second sentence directly states that the left dial had a cracked face.',
        hint: 'Find the sentence about the three dials.',
        skillTag: 'reading_detail:object',
        questionMode: 'choice',
        learningObjectiveId: 'reading_detail',
        assessmentRole: 'practice',
        sourceContextSpan: 'The barometer wall held three brass dials. The left dial had a cracked face, and the middle one was polished bright.',
        itemFamilyId: 'family_reading_detail_object',
        contextId: 'cloudbridge_detail_cracked_context_1',
        equivalenceGroup: 'equiv_find_stated_thing',
        gremlinId: 'fog-clue',
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['The barometer wall held three brass dials.', 'The left dial had a cracked face, and the middle one was polished bright.', 'Rowan wrote the readings in the ledger at noon.'], evidenceIndices: [0, 1], scaffoldCandidateIndices: [0, 1, 2] },
        distractorFeedback: {
            'it was polished bright': { causeTag: 'reading_detail', tip: 'Polished bright describes the middle dial. Go back to the second sentence and read what it says about the left one.', tipZh: '擦得锃亮说的是中间的表盘。回到第二句，看看它对左边表盘说了什么。' },
            'it was missing': { causeTag: 'reading_detail', tip: 'The wall held three dials, so none was missing. The second sentence names what was wrong with the left one.', tipZh: '墙上有三个表盘，所以一个也不缺。第二句说明了左边表盘的问题。' },
            'it showed the wrong time': { causeTag: 'reading_detail', tip: 'A barometer measures air pressure, not time, and no time is mentioned. The second sentence states the real problem.', tipZh: '气压计测量气压，不测时间，故事里也没有提到时间。第二句说明了真正的问题。' }
        }
    },
    {
        // Irregular past #4 as a Listen First retrieval: hear `told` before reading it.
        id: 'cloudbridge-past-told-listen',
        type: 'grammar',
        question: 'Yesterday, Old Wren ___ (tell) the climbers to wait until the wind dropped. Choose the correct past-tense verb.',
        options: ['told', 'telled', 'tell', 'tells'],
        correctAnswer: 'told',
        explanation: 'Yesterday signals the past. Tell is a shape-shifting irregular verb, so its past form is told, never telled.',
        hint: IRREGULAR_PAST_HINT,
        skillTag: 'past_tense:irregular_told',
        questionMode: 'choice',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Yesterday, Old Wren told the climbers to wait until the wind dropped.',
        itemFamilyId: 'family_past_irregular_told',
        contextId: 'cloudbridge_past_told_context_1',
        equivalenceGroup: 'equiv_past_irregular_tell_told',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'listen-first', spokenText: 'Yesterday, Old Wren told the climbers to wait until the wind dropped.', transcriptHint: 'Yesterday, Old Wren ___ (tell) the climbers to wait until the wind dropped.', hideTextByDefault: true },
        distractorFeedback: {
            telled: { causeTag: 'distractor_trap', tip: 'Telled looks logical — you used the -ed rule! But tell is a shape-shifter and never takes -ed. Its past form is a whole new word. Whisper it: tell, told.', tipZh: 'telled 看起来很合理——你用上了 -ed 规则！但 tell 是会变形的动词，从不加 -ed。它的过去式是一个全新的词。轻声读一读：tell, told。' },
            tell: { causeTag: 'tense_confusion', tip: 'Tell is the base form. Yesterday is a past-time clue, so the verb must change — and tell changes shape instead of adding -ed.', tipZh: 'tell 是动词原形。Yesterday 是过去时间线索，动词必须变化——tell 是变形，而不是加 -ed。' },
            tells: { causeTag: 'tense_confusion', tip: 'Tells is the present habit form for one person (Old Wren tells stories every evening). Yesterday points to a finished warning, so tells cannot fit.', tipZh: 'tells 是第三人称单数的现在习惯形式（Old Wren tells stories every evening）。Yesterday 指向已经说过的提醒，所以 tells 不合适。' }
        }
    },
    {
        // Reading inference: a cloudy storm glass plus kites tied down and shutters latched.
        id: 'cloudbridge-infer-stormglass-evidence',
        type: 'reading',
        question: 'Read: "The storm glass had grown cloudy by noon. Mei tied down the signal kites, rolled up the awning, and latched the shutters. Rowan watched the clouds gather over the ridge." What can you infer?',
        options: ['Mei expects a storm soon.', 'Mei thinks the kites are broken.', 'The station is closing for good.', 'Mei wants to fly the kites higher.'],
        correctAnswer: 'Mei expects a storm soon.',
        explanation: 'A cloudy storm glass plus tied-down kites and latched shutters are clues that Mei expects a storm soon.',
        hint: 'Connect the cloudy storm glass and the tied-down kites.',
        skillTag: 'reading_inference:storm_glass',
        questionMode: 'choice',
        learningObjectiveId: 'reading_inference',
        assessmentRole: 'practice',
        sourceContextSpan: 'The storm glass had grown cloudy by noon. Mei tied down the signal kites, rolled up the awning, and latched the shutters.',
        itemFamilyId: 'family_inference_storm_signs',
        contextId: 'cloudbridge_infer_storm_context_1',
        equivalenceGroup: 'equiv_cloudy_glass_bad_weather',
        gremlinId: 'fog-clue',
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['The storm glass had grown cloudy by noon.', 'Mei tied down the signal kites, rolled up the awning, and latched the shutters.', 'Rowan watched the clouds gather over the ridge.'], evidenceIndices: [0, 1], scaffoldCandidateIndices: [0, 1, 2] },
        distractorFeedback: {
            'Mei thinks the kites are broken.': { causeTag: 'inference_gap', tip: 'Tying a kite down protects it from wind; it does not mean it is broken. The clues are the cloudy glass and the shutters: bad weather is coming.', tipZh: '把风筝系牢是为了防风，不代表风筝坏了。线索是变浑的风暴镜和关好的百叶窗：坏天气要来了。' },
            'The station is closing for good.': { causeTag: 'inference_gap', tip: 'Nothing says the station is closing. Mei protected the kites and shutters from weather, which is a sign of a storm, not a farewell.', tipZh: '故事没有说气象站要永久关闭。Mei 是在保护风筝和百叶窗免受天气影响，这是风暴的迹象，不是告别。' },
            'Mei wants to fly the kites higher.': { causeTag: 'inference_gap', tip: 'Mei tied the kites down and rolled up the awning, the opposite of flying anything. The clues point to a storm.', tipZh: 'Mei 把风筝系牢、把遮阳篷卷起来，和放风筝正好相反。线索指向一场风暴。' }
        }
    },

    // --- Twin siblings (10–13): out of the default session, each the coached sibling of a served item --
    {
        // The routine as a Spot & Fix: the Echo-Skip skips the -s. P10 free-production ladder at support level 0.
        id: 'cloudbridge-present-records-spot-fix',
        type: 'grammar',
        question: 'Every morning, Mei ___ (record) the barometer reading in the logbook. Choose the correct verb form.',
        options: ['records', 'record', 'recorded', 'recording'],
        correctAnswer: 'records',
        explanation: 'Mei is one person and this is her morning routine, so the verb needs an -s: records.',
        hint: 'Check who does the action.',
        skillTag: 'present_simple:morning_logbook',
        questionMode: 'typing',
        learningObjectiveId: 'present_simple',
        assessmentRole: 'practice',
        sourceContextSpan: 'Every morning, Mei records the barometer reading in the logbook.',
        itemFamilyId: 'family_present_routine_records',
        contextId: 'cloudbridge_present_records_context_1',
        equivalenceGroup: 'equiv_present_routine_records_s',
        gremlinId: 'echo-skip',
        interactionPayload: { kind: 'spot-fix', tokens: ['Every', 'morning', 'Mei', 'record', 'the', 'barometer', 'reading', 'in', 'the', 'logbook', '.'], bugIndex: 3, correctFix: 'records', fixOptions: ['records', 'record', 'recorded', 'recording'], clueIndex: 1, gremlinId: 'echo-skip', allowFreeInput: true },
        distractorFeedback: {
            record: { causeTag: 'spelling_or_form', tip: 'Record is the base form, used with I/you/we/they. Mei is one person and this is her morning routine, so the verb needs an -s.', tipZh: 'record 是动词原形，和 I/you/we/they 搭配。Mei 是一个人，这是她每天早晨的习惯，所以动词要加 -s。' },
            recorded: { causeTag: 'tense_confusion', tip: 'Recorded is a past form. Every morning describes a habit that repeats, so it lives in the present.', tipZh: 'recorded 是过去式。Every morning 描述反复发生的习惯，所以用现在时。' },
            recording: { causeTag: 'spelling_or_form', tip: 'Recording needs a helper verb: is recording. The sentence has no is, so the simple present form fits best.', tipZh: 'recording 需要帮手：is recording。句子里没有 is，所以用一般现在时最合适。' }
        }
    },
    {
        // The place preposition as a Spot & Fix: the Signpost spun `beside` into `between`.
        // No `clueIndex` on purpose: the cue here is a single landmark, not a time word, so the Time-Lens
        // strategy must not be offered for this item (a focused test pins that it is not).
        id: 'cloudbridge-prep-beside-spot-fix',
        type: 'grammar',
        question: 'The rain gauge stands ___ the old wind vane. Choose the preposition for the place.',
        options: ['beside', 'between', 'under', 'on'],
        correctAnswer: 'beside',
        explanation: 'Beside tells where something is: the rain gauge stands next to the old wind vane.',
        hint: 'Think about where one thing stands next to another.',
        skillTag: 'preposition_place:beside',
        questionMode: 'typing',
        learningObjectiveId: 'preposition_place_time',
        assessmentRole: 'practice',
        sourceContextSpan: 'The rain gauge stands beside the old wind vane.',
        itemFamilyId: 'family_preposition_place_beside',
        contextId: 'cloudbridge_prep_beside_context_1',
        equivalenceGroup: 'equiv_beside_place',
        gremlinId: 'signpost',
        interactionPayload: { kind: 'spot-fix', tokens: ['The', 'rain', 'gauge', 'stands', 'between', 'the', 'old', 'wind', 'vane', '.'], bugIndex: 4, correctFix: 'beside', fixOptions: ['beside', 'between', 'under', 'on'], gremlinId: 'signpost' },
        distractorFeedback: {
            between: { causeTag: 'preposition_place_time', tip: 'Between needs one thing on each side (between the two gates), but there is only one wind vane. The gauge is next to it, so beside fits.', tipZh: 'between 需要两边各有一个东西（between the two gates），但这里只有一个风向标。雨量计在它旁边，所以用 beside。' },
            under: { causeTag: 'preposition_place_time', tip: 'Under is for being below something (under the desk). The gauge does not sit beneath the vane; it stands next to it, so beside fits.', tipZh: 'under 表示在……下面（under the desk）。雨量计不在风向标下面，而是在它旁边，所以用 beside。' },
            on: { causeTag: 'preposition_place_time', tip: 'On is for resting on a surface (on the table). The gauge is not on top of the vane; it stands next to it, so beside fits.', tipZh: 'on 表示在……上面（on the table）。雨量计不在风向标上面，而是在它旁边，所以用 beside。' }
        }
    },
    {
        // Irregular past #4 as a Spot & Fix: `telled` is the disguised token, `told` the fix.
        id: 'cloudbridge-past-told-spot-fix',
        type: 'grammar',
        question: 'Yesterday, Mei ___ (tell) the ferry clerk about the fog. Choose the correct past-tense verb.',
        options: ['told', 'telled', 'tell', 'tells'],
        correctAnswer: 'told',
        explanation: 'Yesterday signals the past. Tell is a shape-shifting irregular verb, so its past form is told, never telled.',
        hint: IRREGULAR_PAST_HINT,
        skillTag: 'past_tense:irregular_told',
        questionMode: 'typing',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Yesterday, Mei told the ferry clerk about the fog.',
        itemFamilyId: 'family_past_irregular_told',
        contextId: 'cloudbridge_past_told_context_2',
        equivalenceGroup: 'equiv_past_irregular_tell_told',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'spot-fix', tokens: ['Yesterday', 'Mei', 'telled', 'the', 'ferry', 'clerk', 'about', 'the', 'fog', '.'], bugIndex: 2, correctFix: 'told', fixOptions: ['told', 'telled', 'tell', 'tells'], clueIndex: 0, gremlinId: 'clock-thief', allowFreeInput: true },
        distractorFeedback: {
            telled: { causeTag: 'distractor_trap', tip: 'Telled looks logical — you used the -ed rule! But tell is a shape-shifter and never takes -ed. Its past form is a whole new word. Whisper it: tell, told.', tipZh: 'telled 看起来很合理——你用上了 -ed 规则！但 tell 是会变形的动词，从不加 -ed。它的过去式是一个全新的词。轻声读一读：tell, told。' },
            tell: { causeTag: 'tense_confusion', tip: 'Tell is the base form. Yesterday is a past-time clue, so the verb must change — and tell changes shape instead of adding -ed.', tipZh: 'tell 是动词原形。Yesterday 是过去时间线索，动词必须变化——tell 是变形，而不是加 -ed。' },
            tells: { causeTag: 'tense_confusion', tip: 'Tells is the present habit form for one person (Mei tells the clerk everything). Yesterday points to a finished warning, so tells cannot fit.', tipZh: 'tells 是第三人称单数的现在习惯形式（Mei tells the clerk everything）。Yesterday 指向已经说过的提醒，所以 tells 不合适。' }
        }
    },
    {
        // Irregular past #4 as a Sentence Builder: `telled` is the trap tile beside the real `told`.
        id: 'cloudbridge-past-told-build',
        type: 'grammar',
        question: `${BUILD_INSTRUCTION} Think about shape-shifting verbs.`,
        options: ['Yesterday Mei told the ferry clerk about the fog.', 'Yesterday Mei telled the ferry clerk about the fog.', 'Mei yesterday told the ferry clerk about the fog.', 'Yesterday told Mei the ferry clerk about the fog.'],
        correctAnswer: 'Yesterday Mei told the ferry clerk about the fog.',
        explanation: 'Yesterday comes first, then Mei, then the irregular past verb told, which never takes -ed.',
        hint: 'Begin with the time word. This verb does not take -ed.',
        skillTag: 'past_tense:irregular_told',
        questionMode: 'typing',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Yesterday, Mei told the ferry clerk about the fog.',
        itemFamilyId: 'family_past_irregular_told',
        contextId: 'cloudbridge_past_told_context_3',
        equivalenceGroup: 'equiv_past_irregular_tell_told',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'sentence-build', tiles: ['fog', 'Mei', 'told', 'the', 'Yesterday', 'ferry', 'clerk', 'about', 'the', '.'], correctOrder: ['Yesterday', 'Mei', 'told', 'the', 'ferry', 'clerk', 'about', 'the', 'fog', '.'], distractorTiles: ['telled'] },
        distractorFeedback: {
            'Yesterday Mei telled the ferry clerk about the fog.': { causeTag: 'distractor_trap', tip: 'Telled is the -ed rule on a shape-shifter. Tell never takes -ed; its past form is told.', tipZh: 'telled 是把 -ed 规则用在了会变形的动词上。tell 从不加 -ed；它的过去式是 told。' },
            'Mei yesterday told the ferry clerk about the fog.': { causeTag: 'spelling_or_form', tip: 'The verb is right, but the time word comes first: Yesterday Mei told …', tipZh: '动词对了，但时间词应该放在最前面：Yesterday Mei told …' },
            'Yesterday told Mei the ferry clerk about the fog.': { causeTag: 'spelling_or_form', tip: 'Told cannot come before the person who did it. Put Mei first: Yesterday Mei told …', tipZh: 'told 不能放在做动作的人前面。先把 Mei 放在前面：Yesterday Mei told …' }
        }
    },

    // --- Reviewed probes (4) and transfer (2): the six Bridge measurement slots -----------------------
    {
        // Irregular-past day-1 probe: same target as `cloudbridge-past-flew-spot-fix`, strictly fresh context.
        id: 'cloudbridge-past-flew-day-1',
        type: 'grammar',
        question: 'Last night, the signal kite ___ (fly) over the valley before the wind died down. Choose the correct past-tense verb.',
        options: ['flew', 'flied', 'fly', 'flies'],
        correctAnswer: 'flew',
        explanation: 'Last night signals the past, and fly is a shape-shifter: its past form is flew.',
        hint: IRREGULAR_PAST_HINT,
        skillTag: 'past_tense:irregular_flew',
        questionMode: 'choice',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-1',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'Last night, the signal kite flew over the valley before the wind died down.',
        itemFamilyId: 'family_past_irregular_flew',
        contextId: 'cloudbridge_past_flew_context_2',
        equivalenceGroup: 'equiv_past_irregular_fly_flew',
        gremlinId: 'clock-thief',
        distractorFeedback: {
            flied: { causeTag: 'distractor_trap', tip: 'Flied is the -ed rule on a shape-shifter. Fly never takes -ed; its past form is a whole new word.', tipZh: 'flied 是把 -ed 规则用在了会变形的动词上。fly 从不加 -ed；它的过去式是一个全新的词。' },
            fly: { causeTag: 'tense_confusion', tip: 'Fly is the base form. Last night is a past-time clue, so the verb must change shape.', tipZh: 'fly 是动词原形。Last night 是过去时间线索，所以动词要变形。' },
            flies: { causeTag: 'tense_confusion', tip: 'Flies is the present habit form for one person. Last night points to a finished flight, so flies cannot fit.', tipZh: 'flies 是第三人称单数的现在习惯形式。Last night 指向已经结束的飞行，所以 flies 不合适。' }
        }
    },
    {
        // Routine day-7 probe: the same target as `cloudbridge-present-records-spot-fix`, strictly fresh context.
        id: 'cloudbridge-present-records-day-7',
        type: 'grammar',
        question: 'Every evening, Old Wren ___ (record) the rainfall total in the ledger. Choose the correct verb form.',
        options: ['records', 'record', 'recorded', 'recording'],
        correctAnswer: 'records',
        explanation: 'Old Wren is one person in an evening routine, so the verb needs an -s: records.',
        hint: 'Check who does the action.',
        skillTag: 'present_simple:morning_logbook',
        questionMode: 'choice',
        learningObjectiveId: 'present_simple',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-7',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'Every evening, Old Wren records the rainfall total in the ledger.',
        itemFamilyId: 'family_present_routine_records',
        contextId: 'cloudbridge_present_records_context_3',
        equivalenceGroup: 'equiv_present_routine_records_s',
        gremlinId: 'echo-skip',
        distractorFeedback: {
            record: { causeTag: 'spelling_or_form', tip: 'Record is the base form, used with I/you/we/they. Old Wren is one person and this is his evening routine, so the verb needs an -s.', tipZh: 'record 是动词原形，和 I/you/we/they 搭配。Old Wren 是一个人，这是他每晚的习惯，所以动词要加 -s。' },
            recorded: { causeTag: 'tense_confusion', tip: 'Recorded is a past form. Every evening describes a habit that repeats, so it lives in the present.', tipZh: 'recorded 是过去式。Every evening 描述反复发生的习惯，所以用现在时。' },
            recording: { causeTag: 'spelling_or_form', tip: 'Recording needs a helper verb: is recording. The sentence has no is, so the simple present form fits best.', tipZh: 'recording 需要帮手：is recording。句子里没有 is，所以用一般现在时最合适。' }
        }
    },
    {
        // Vocabulary day-7 probe: `gust` with rattling shutters and blown-out candles as the clue.
        id: 'cloudbridge-vocab-gust-day-7',
        type: 'vocab',
        question: 'Read: "A gust rattled the shutters all night, and the candles kept going out." What does gust mean here?',
        options: ['a short, strong wind', 'a heavy rain', 'a bright flash', 'a loud drumbeat'],
        correctAnswer: 'a short, strong wind',
        explanation: 'The gust rattled the shutters and blew the candles out, so gust means a short, strong wind.',
        hint: 'What could rattle shutters and blow out candles?',
        skillTag: 'vocab_context:gust',
        questionMode: 'choice',
        learningObjectiveId: 'vocab_context_meaning',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-7',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'A gust rattled the shutters all night, and the candles kept going out.',
        itemFamilyId: 'family_vocab_gust_context',
        contextId: 'cloudbridge_vocab_gust_context_2',
        equivalenceGroup: 'equiv_gust_short_strong_wind',
        gremlinId: 'word-swap',
        distractorFeedback: {
            'a heavy rain': { causeTag: 'vocab_meaning', tip: 'Rain would make things wet, and nothing here is wet. The clues are the rattling shutters and the blown-out candles: moving air did that.', tipZh: '雨水会打湿东西，但这里没有提到湿。线索是哗哗作响的百叶窗和被吹灭的蜡烛：是流动的空气造成的。' },
            'a bright flash': { causeTag: 'vocab_meaning', tip: 'A flash is light, and light cannot rattle a shutter or blow out a candle. The clues describe a push of air.', tipZh: '闪光是光，光不会摇响百叶窗，也不会吹灭蜡烛。线索描述的是一股气流。' },
            'a loud drumbeat': { causeTag: 'vocab_meaning', tip: 'A drumbeat is a sound, and a sound cannot blow out a candle. The gust pushed the shutters and the flames.', tipZh: '鼓声是声音，声音不会吹灭蜡烛。是阵风推动了百叶窗和火焰。' }
        }
    },
    {
        // Reading-detail day-1 probe: a stated detail in a fresh context (where the wind vane swung).
        id: 'cloudbridge-detail-vane-day-1',
        type: 'reading',
        question: 'Read: "The wind vane stuck at west for an hour. Then it swung to north-east and began to hum. Mei wrote the change in the ledger." Which way did the wind vane swing?',
        options: ['north-east', 'west', 'south', 'east'],
        correctAnswer: 'north-east',
        explanation: 'The second sentence directly states that the wind vane swung to north-east.',
        hint: 'Find the sentence about what the vane did next.',
        skillTag: 'reading_detail:object',
        questionMode: 'choice',
        learningObjectiveId: 'reading_detail',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-1',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'The wind vane stuck at west for an hour. Then it swung to north-east and began to hum.',
        itemFamilyId: 'family_reading_detail_object',
        contextId: 'cloudbridge_detail_vane_context_1',
        equivalenceGroup: 'equiv_find_stated_thing',
        gremlinId: 'fog-clue',
        distractorFeedback: {
            west: { causeTag: 'reading_detail', tip: 'West is where the vane was stuck before. The second sentence tells where it swung to after that.', tipZh: 'west 是风向标之前卡住的方向。第二句说明了它之后转向了哪里。' },
            south: { causeTag: 'reading_detail', tip: 'Nothing in the story mentions south. Read the second sentence for the new direction.', tipZh: '故事里没有提到 south。读一读第二句，找出新的方向。' },
            east: { causeTag: 'reading_detail', tip: 'East is close, but the sentence names a direction between north and east. Read it again carefully.', tipZh: 'east 很接近，但句子说的是北和东之间的方向。再仔细读一遍。' }
        }
    },
    {
        // Place-preposition transfer: `beside` in a fresh bike-and-gauge context (near transfer).
        id: 'cloudbridge-prep-beside-transfer',
        type: 'grammar',
        question: 'Mei parked her bike ___ the rain gauge and walked up to the door. Choose the preposition for the place.',
        options: ['beside', 'between', 'under', 'on'],
        correctAnswer: 'beside',
        explanation: 'The bike was parked next to the rain gauge, so beside fits.',
        hint: 'Think about where one thing stands next to another.',
        skillTag: 'preposition_place:beside',
        questionMode: 'choice',
        learningObjectiveId: 'preposition_place_time',
        assessmentRole: 'transfer',
        transferDistance: 'near',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'Mei parked her bike beside the rain gauge and walked up to the door.',
        itemFamilyId: 'family_preposition_place_beside',
        contextId: 'cloudbridge_prep_beside_context_3',
        equivalenceGroup: 'equiv_beside_place',
        gremlinId: 'signpost',
        distractorFeedback: {
            between: { causeTag: 'preposition_place_time', tip: 'Between needs one thing on each side, but only the rain gauge is named. The bike is next to it, so beside fits.', tipZh: 'between 需要两边各有一个东西，但这里只提到雨量计。自行车在它旁边，所以用 beside。' },
            under: { causeTag: 'preposition_place_time', tip: 'Under is for being below something (under the desk). The bike is not beneath the gauge; it is next to it, so beside fits.', tipZh: 'under 表示在……下面（under the desk）。自行车不在雨量计下面，而是在它旁边，所以用 beside。' },
            on: { causeTag: 'preposition_place_time', tip: 'On is for resting on a surface (on the table). The bike is not on top of the gauge; it is next to it, so beside fits.', tipZh: 'on 表示在……上面（on the table）。自行车不在雨量计上面，而是在它旁边，所以用 beside。' }
        }
    },
    {
        // Inference transfer: a falling barometer and the goats brought down early (near transfer).
        id: 'cloudbridge-infer-stormglass-transfer',
        type: 'reading',
        question: 'Read: "Rowan read the falling barometer and brought the goats down from the top field before noon." What can you infer?',
        options: ['Rowan expects the weather to turn bad.', 'Rowan thinks the goats are hungry.', 'The top field is being sold.', 'Rowan wants to climb higher.'],
        correctAnswer: 'Rowan expects the weather to turn bad.',
        explanation: 'A falling barometer plus bringing the goats down early are clues that Rowan expects the weather to turn bad.',
        hint: 'Connect the falling barometer and the goats coming down.',
        skillTag: 'reading_inference:storm_glass',
        questionMode: 'choice',
        learningObjectiveId: 'reading_inference',
        assessmentRole: 'transfer',
        transferDistance: 'near',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'Rowan read the falling barometer and brought the goats down from the top field before noon.',
        itemFamilyId: 'family_inference_storm_signs',
        contextId: 'cloudbridge_infer_storm_context_2',
        equivalenceGroup: 'equiv_cloudy_glass_bad_weather',
        gremlinId: 'fog-clue',
        distractorFeedback: {
            'Rowan thinks the goats are hungry.': { causeTag: 'inference_gap', tip: 'Nothing says the goats are hungry. The clues are the falling barometer and the early move: bad weather is on the way.', tipZh: '故事没有说山羊饿了。线索是下降的气压计读数和提前把它们赶下山：坏天气要来了。' },
            'The top field is being sold.': { causeTag: 'inference_gap', tip: 'Nothing in the story mentions selling anything. Rowan read the barometer and moved the goats, which points to the weather.', tipZh: '故事里没有提到卖任何东西。Rowan 看了气压计并把山羊赶下山，这指向天气。' },
            'Rowan wants to climb higher.': { causeTag: 'inference_gap', tip: 'Rowan brought the goats down, the opposite of climbing higher. The clues point to a turn in the weather.', tipZh: 'Rowan 把山羊赶下山，和往高处爬正好相反。线索指向天气要变。' }
        }
    }
];

const cloudbridgeWeatherInput: BuildReviewedUnitPackInput = {
    packId: CLOUDBRIDGE_WEATHER_PACK_ID,
    title: 'Cloudbridge Weather Station: Shape-Shifters, Logbooks & Storm Clues',
    titleZh: '云桥气象站：变形动词、记录本与风暴线索',
    description: 'A synthetic lower-secondary bridge unit: keep the logbooks with Rowan and Mei at the hilltop Cloudbridge Weather Station, catch the Clock-Thief disguising shape-shifting verbs (fly -> flew, know -> knew, keep -> kept, tell -> told), mind the Echo-Skip and the Signpost, read the storm glass with the Fog-Clue, and earn the delayed and transfer stamps that deepen every objective offline.',
    gradeBand: 'bridge',
    reviewerStatus: 'system-reviewed',
    createdAt: CREATED_AT,
    items: CLOUDBRIDGE_WEATHER_ITEMS.map((entry) => ({ ...entry, difficulty: entry.difficulty ?? 'medium' }))
};

export const CLOUDBRIDGE_WEATHER_PACK: ReviewedUnitPack = buildReviewedUnitPack(cloudbridgeWeatherInput);
export const CLOUDBRIDGE_WEATHER_PACK_JSON: string = serializeUnitPack(CLOUDBRIDGE_WEATHER_PACK);
export const CLOUDBRIDGE_WEATHER_PACK_ITEM_COUNT = CLOUDBRIDGE_WEATHER_ITEMS.length;

export function cloudbridgeWeatherMonsters(): UnitPackMonster[] {
    return unitPackToMonsters(CLOUDBRIDGE_WEATHER_PACK);
}
