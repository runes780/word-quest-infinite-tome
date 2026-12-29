import { buildReviewedUnitPack, serializeUnitPack, unitPackToMonsters, type BuildReviewedUnitPackInput, type ReviewedUnitPack, type UnitPackMonster } from './unitPack';
import { BUILD_INSTRUCTION, CREATED_AT, IRREGULAR_PAST_HINT, type StarterItem } from './starterPackAuthoring';

/**
 * Chapter 6 · Archive of Forgotten Letters · Classroom Ecosystem V4 / R05 (Bridge Track).
 *
 * An old seaside archive where Taro and Clara sort what the sea and the trains left behind: sealed
 * envelopes with wax stamps, train timetables, and ink postcards, under the eye of Old Marlow. It is the
 * second Bridge Track chapter (`gradeBand: 'bridge'`, lower-secondary / CEFR A2 → B1) and the reading
 * chapter of the ladder:
 *
 *   1. It teaches two more shape-shifting verbs (`send -> sent`, `bring -> brought`) with the
 *      overgeneralized forms (`sended`, `bringed`) planted as traps, beside a third-person -s routine and a
 *      place preposition (`behind`), so the Clock-Thief is met again with the same coaching move (P02).
 *   2. Its reading load is the bridge-level step itself: three-sentence passages, pronouns that cross a
 *      clause (`They` for two named people) and, new on the ladder, a pronoun that points back to a *thing*
 *      (`It` for the wax seal), plus detail and inference items whose proof sits in the third sentence.
 *
 * Every item is synthetic and original; nothing resembles a real student, class, or textbook passage.
 * The pack is built through `buildReviewedUnitPack` with `reviewerStatus: 'system-reviewed'`, so
 * `validateUnitPack` runs on load. Authoring rules are the ones `starterUnitPacks.ts` documents.
 *
 * Practice (14 items, one chapter sitting is `selectSessionItems(practice, 10)`):
 *  - Two irregular verbs, each with its `-ed` trap as an explicit wrong option, `IRREGULAR_PAST_HINT`, the
 *    Clock-Thief, and bilingual coaching for every wrong option; `send` and `bring` each ship as a Spot & Fix
 *    that opts into `allowFreeInput` (P10). `bring` also has a Sentence Builder that plants `bringed` as a
 *    trap tile beside the real verb, so the builder's trap is a coached wrong option of its own sibling.
 *  - The routine (`sorts`) and the place preposition (`behind`) each ship as a Spot & Fix plus a Sentence
 *    Builder of the same family (P10 / P11), and both Spot & Fix items stay out of the default session as
 *    Twin Verification Check siblings.
 *  - Two pronoun items (`They`, `It`), a three-sentence detail item, an inference item, a vocabulary item
 *    (`smudged`), and a second routine heard before it is read round out the seven objectives; the default
 *    ten-page session covers every objective and all four mechanics.
 *
 * Measurement (6 items): every probe re-measures the exact family and skill tag the chapter practised, in a
 * context no practice item uses; every transfer item is a fresh, near-transfer context at zero support.
 * All of them are plain choices with no mechanic scaffold, and all carry bilingual coaching for every
 * wrong option. The Bridge chapters widen the offline Gold-Seal matrix with a second family per slot; the
 * Foundations chapters alone already complete it, so no slot here depends on a Bridge chapter.
 */

export const FORGOTTEN_LETTERS_PACK_ID = 'starter-forgotten-letters';

const FORGOTTEN_LETTERS_ITEMS: StarterItem[] = [
    // --- Default-session order (0–9): one item per family, scarcest mechanic first --------------
    {
        // Irregular past #1: the Clock-Thief disguises `send` as `sended` instead of stealing an -ed.
        id: 'archive-past-sent-spot-fix',
        type: 'grammar',
        question: 'Yesterday, the harbor office ___ (send) a sealed envelope to the archive. Choose the correct past-tense verb.',
        options: ['sent', 'sended', 'send', 'sends'],
        correctAnswer: 'sent',
        explanation: 'Yesterday signals the past. Send is a shape-shifting irregular verb, so its past form is sent, never sended.',
        hint: IRREGULAR_PAST_HINT,
        skillTag: 'past_tense:irregular_sent',
        questionMode: 'typing',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Yesterday, the harbor office sent a sealed envelope to the archive.',
        itemFamilyId: 'family_past_irregular_sent',
        contextId: 'archive_past_sent_context_1',
        equivalenceGroup: 'equiv_past_irregular_send_sent',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'spot-fix', tokens: ['Yesterday', 'the', 'harbor', 'office', 'sended', 'a', 'sealed', 'envelope', 'to', 'the', 'archive', '.'], bugIndex: 4, correctFix: 'sent', fixOptions: ['sent', 'sended', 'send', 'sends'], clueIndex: 0, gremlinId: 'clock-thief', allowFreeInput: true },
        distractorFeedback: {
            // The overgeneralization trap itself: -ed slapped onto a verb that shape-shifts instead.
            sended: { causeTag: 'distractor_trap', tip: 'Sended looks logical — you used the -ed rule! But send is a shape-shifter and never takes -ed. Its past form is a whole new word. Whisper it: send, sent.', tipZh: 'sended 看起来很合理——你用上了 -ed 规则！但 send 是会变形的动词，从不加 -ed。它的过去式是一个全新的词。轻声读一读：send, sent。' },
            send: { causeTag: 'tense_confusion', tip: 'Send is the base form. Yesterday is a past-time clue, so the verb must change — and send changes shape instead of adding -ed.', tipZh: 'send 是动词原形。Yesterday 是过去时间线索，动词必须变化——send 是变形，而不是加 -ed。' },
            sends: { causeTag: 'tense_confusion', tip: 'Sends is the present habit form for one person (the office sends a letter every week). Yesterday points to a finished action, so sends cannot fit.', tipZh: 'sends 是第三人称单数的现在习惯形式（the office sends a letter every week）。Yesterday 指向已经结束的动作，所以 sends 不合适。' }
        }
    },
    {
        // Pronoun reference across a clause: They comes right after the sentence naming Taro and Clara.
        id: 'archive-pronoun-they-evidence',
        type: 'reading',
        question: 'Read: "Taro and Clara opened the brass mailbox at dawn. They carried the sealed letters to the sorting desk in armfuls. Old Marlow counted each one twice." Who does They refer to?',
        options: ['Taro and Clara', 'the brass mailbox', 'the sealed letters', 'Old Marlow'],
        correctAnswer: 'Taro and Clara',
        explanation: 'They points back to Taro and Clara, the two people who opened the mailbox and carried the letters.',
        hint: 'Look for the people who opened the mailbox.',
        skillTag: 'pronoun_reference:they',
        questionMode: 'choice',
        learningObjectiveId: 'pronoun_reference',
        assessmentRole: 'practice',
        sourceContextSpan: 'Taro and Clara opened the brass mailbox at dawn. They carried the sealed letters to the sorting desk in armfuls.',
        itemFamilyId: 'family_pronoun_subject_they',
        contextId: 'archive_pronoun_they_context_1',
        equivalenceGroup: 'equiv_they_named_people',
        gremlinId: 'mirror-trick',
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['Taro and Clara opened the brass mailbox at dawn.', 'They carried the sealed letters to the sorting desk in armfuls.', 'Old Marlow counted each one twice.'], evidenceIndices: [0, 1], scaffoldCandidateIndices: [0, 1, 2] },
        distractorFeedback: {
            'the brass mailbox': { causeTag: 'pronoun_reference', tip: 'The brass mailbox is what was opened. They replaces the names of the two people: Taro and Clara.', tipZh: '黄铜邮箱是被打开的东西。They 代替的是两个人的名字：Taro 和 Clara。' },
            'the sealed letters': { causeTag: 'pronoun_reference', tip: 'The sealed letters are what was carried. They is the people who did the carrying: Taro and Clara.', tipZh: '密封的信是被搬运的东西。They 是做搬运动作的人：Taro 和 Clara。' },
            'Old Marlow': { causeTag: 'pronoun_reference', tip: 'Old Marlow is one person, and They names more than one. Look for the two who opened the mailbox: Taro and Clara.', tipZh: 'Old Marlow 是一个人，而 They 指的是不止一个人。找打开邮箱的两个人：Taro 和 Clara。' }
        }
    },
    {
        // Vocabulary in context: the Word-Swap muddles `smudged`; the lamp is the clue.
        id: 'archive-vocab-smudged-listen',
        type: 'vocab',
        question: 'Read: "The address had smudged in the damp, so Clara held the postcard close to the lamp." What does smudged mean here?',
        options: ['blurred and hard to read', 'written in red ink', 'sealed with wax', 'folded many times'],
        correctAnswer: 'blurred and hard to read',
        explanation: 'Clara held the postcard close to the lamp to read it, so smudged means blurred and hard to read.',
        hint: 'Why would Clara need the lamp to read the address?',
        skillTag: 'vocab_context:smudged',
        questionMode: 'choice',
        learningObjectiveId: 'vocab_context_meaning',
        assessmentRole: 'practice',
        sourceContextSpan: 'The address had smudged in the damp, so Clara held the postcard close to the lamp.',
        itemFamilyId: 'family_vocab_smudged_context',
        contextId: 'archive_vocab_smudged_context_1',
        equivalenceGroup: 'equiv_smudged_hard_to_read',
        gremlinId: 'word-swap',
        interactionPayload: { kind: 'listen-first', spokenText: 'The address had smudged in the damp, so Clara held the postcard close to the lamp.', transcriptHint: 'The address had smudged in the damp, so Clara held the postcard close to the lamp. Here smudged means ___.', hideTextByDefault: true },
        distractorFeedback: {
            'written in red ink': { causeTag: 'vocab_meaning', tip: 'Ink colour would not make Clara move the postcard to the lamp. The clue is the damp: the ink had run and blurred.', tipZh: '墨水的颜色不会让 Clara 把明信片凑到灯前。线索是潮湿：墨水晕开、变得模糊。' },
            'sealed with wax': { causeTag: 'vocab_meaning', tip: 'A wax seal keeps a letter shut; it does not make an address hard to read. The damp blurred the ink.', tipZh: '蜡封是把信封住的，不会让地址难以辨认。是潮气让墨水模糊了。' },
            'folded many times': { causeTag: 'vocab_meaning', tip: 'Folding does not blur an address. The clue is that Clara needed the lamp: the damp had made the ink run.', tipZh: '折叠不会让地址变模糊。线索是 Clara 需要灯：潮气让墨水晕开了。' }
        }
    },
    {
        // Sentence Builder for the routine: the Echo-Skip's bare `sort` is the trap beside `sorts`.
        id: 'archive-present-sorts-build',
        type: 'grammar',
        question: `${BUILD_INSTRUCTION} Start with the time phrase.`,
        options: ['Every morning Taro sorts the letters by their wax stamps.', 'Every morning Taro sort the letters by their wax stamps.', 'Taro every morning sorts the letters by their wax stamps.', 'Every morning sorts Taro the letters by their wax stamps.'],
        correctAnswer: 'Every morning Taro sorts the letters by their wax stamps.',
        explanation: 'The time phrase comes first, then Taro, then the routine verb sorts.',
        hint: 'Begin with the time phrase, then the subject.',
        skillTag: 'present_simple:morning_sorting',
        questionMode: 'typing',
        learningObjectiveId: 'present_simple',
        assessmentRole: 'practice',
        sourceContextSpan: 'Every morning, Taro sorts the letters by their wax stamps.',
        itemFamilyId: 'family_present_routine_sorts',
        contextId: 'archive_present_sorts_context_2',
        equivalenceGroup: 'equiv_present_routine_sorts_s',
        gremlinId: 'echo-skip',
        interactionPayload: { kind: 'sentence-build', tiles: ['stamps', 'Taro', 'sorts', 'the', 'Every', 'morning', 'by', 'their', 'wax', 'letters', '.'], correctOrder: ['Every', 'morning', 'Taro', 'sorts', 'the', 'letters', 'by', 'their', 'wax', 'stamps', '.'], distractorTiles: ['sort'] },
        distractorFeedback: {
            'Every morning Taro sort the letters by their wax stamps.': { causeTag: 'spelling_or_form', tip: 'Sort is the base form. Taro is one person in a morning routine, so the verb needs an -s: sorts.', tipZh: 'sort 是动词原形。Taro 是一个人，这是每天早晨的习惯，所以动词要加 -s：sorts。' },
            'Taro every morning sorts the letters by their wax stamps.': { causeTag: 'spelling_or_form', tip: 'The words are all right, but the time phrase belongs first: Every morning Taro sorts …', tipZh: '词都对，但时间短语应该放在最前面：Every morning Taro sorts …' },
            'Every morning sorts Taro the letters by their wax stamps.': { causeTag: 'spelling_or_form', tip: 'The verb sorts cannot come before the person who does it. Put Taro first: Every morning Taro sorts …', tipZh: '动词 sorts 不能放在做动作的人前面。先把 Taro 放在前面：Every morning Taro sorts …' }
        }
    },
    {
        // Irregular past #2 as a Spot & Fix: `bringed` is the disguised token, `brought` the fix.
        id: 'archive-past-brought-spot-fix',
        type: 'grammar',
        question: 'Yesterday, Taro ___ (bring) the brass mailbox key to the archive. Choose the correct past-tense verb.',
        options: ['brought', 'bringed', 'bring', 'brings'],
        correctAnswer: 'brought',
        explanation: 'Yesterday signals the past. Bring is a shape-shifting irregular verb, so its past form is brought, never bringed.',
        hint: IRREGULAR_PAST_HINT,
        skillTag: 'past_tense:irregular_brought',
        questionMode: 'typing',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Yesterday, Taro brought the brass mailbox key to the archive.',
        itemFamilyId: 'family_past_irregular_brought',
        contextId: 'archive_past_brought_context_1',
        equivalenceGroup: 'equiv_past_irregular_bring_brought',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'spot-fix', tokens: ['Yesterday', 'Taro', 'bringed', 'the', 'brass', 'mailbox', 'key', 'to', 'the', 'archive', '.'], bugIndex: 2, correctFix: 'brought', fixOptions: ['brought', 'bringed', 'bring', 'brings'], clueIndex: 0, gremlinId: 'clock-thief', allowFreeInput: true },
        distractorFeedback: {
            bringed: { causeTag: 'distractor_trap', tip: 'Bringed looks logical — you used the -ed rule! But bring is a shape-shifter and never takes -ed. Its past form is a whole new word. Whisper it: bring, brought.', tipZh: 'bringed 看起来很合理——你用上了 -ed 规则！但 bring 是会变形的动词，从不加 -ed。它的过去式是一个全新的词。轻声读一读：bring, brought。' },
            bring: { causeTag: 'tense_confusion', tip: 'Bring is the base form. Yesterday is a past-time clue, so the verb must change — and bring changes shape instead of adding -ed.', tipZh: 'bring 是动词原形。Yesterday 是过去时间线索，动词必须变化——bring 是变形，而不是加 -ed。' },
            brings: { causeTag: 'tense_confusion', tip: 'Brings is the present habit form for one person (Taro brings the key every week). Yesterday points to a finished action, so brings cannot fit.', tipZh: 'brings 是第三人称单数的现在习惯形式（Taro brings the key every week）。Yesterday 指向已经结束的动作，所以 brings 不合适。' }
        }
    },
    {
        // Sentence Builder for the place preposition: the Signpost's `between` and `on` are the traps.
        id: 'archive-prep-behind-build',
        type: 'grammar',
        question: `${BUILD_INSTRUCTION} Think about where something hides out of sight.`,
        options: ['The letter rack stands behind the heavy oak door.', 'The letter rack stands between the heavy oak door.', 'The letter rack stands on the heavy oak door.', 'The letter rack stands in the heavy oak door.'],
        correctAnswer: 'The letter rack stands behind the heavy oak door.',
        explanation: 'Between needs one thing on each side, and a rack cannot stand on or in a door. Behind tells where it hides: at the back of the door.',
        hint: 'Think about where something hides out of sight.',
        skillTag: 'preposition_place:behind',
        questionMode: 'typing',
        learningObjectiveId: 'preposition_place_time',
        assessmentRole: 'practice',
        sourceContextSpan: 'The letter rack stands behind the heavy oak door.',
        itemFamilyId: 'family_preposition_place_behind',
        contextId: 'archive_prep_behind_context_2',
        equivalenceGroup: 'equiv_behind_place',
        gremlinId: 'signpost',
        interactionPayload: { kind: 'sentence-build', tiles: ['door', 'stands', 'The', 'behind', 'letter', 'heavy', 'rack', 'oak', 'the', '.'], correctOrder: ['The', 'letter', 'rack', 'stands', 'behind', 'the', 'heavy', 'oak', 'door', '.'], distractorTiles: ['between', 'on'] },
        distractorFeedback: {
            'The letter rack stands between the heavy oak door.': { causeTag: 'preposition_place_time', tip: 'Between needs one thing on each side, but there is only one door. The rack hides at its back: behind.', tipZh: 'between 需要两边各有一个东西，但这里只有一扇门。架子藏在门后：behind。' },
            'The letter rack stands on the heavy oak door.': { causeTag: 'preposition_place_time', tip: 'On is for resting on a surface. A rack cannot stand on top of a door; it stands at the back of it: behind.', tipZh: 'on 表示在……上面。架子不可能立在门上面；它立在门后：behind。' },
            'The letter rack stands in the heavy oak door.': { causeTag: 'preposition_place_time', tip: 'In is for being inside something. The rack is not inside the door; it stands at the back of it: behind.', tipZh: 'in 表示在……里面。架子不在门里面；它立在门后：behind。' }
        }
    },
    {
        // Reading for detail across three sentences: the Fog-Clue hides the proof in the third sentence.
        id: 'archive-detail-postmark-evidence',
        type: 'reading',
        question: 'Read: "The sorting desk held three trays. The first tray was marked Tuesday, and the second was marked Friday. Clara found the harbor postcard in the Tuesday tray, but its stamp said Friday." What did the stamp on the harbor postcard say?',
        options: ['Friday', 'Tuesday', 'Wednesday', 'Saturday'],
        correctAnswer: 'Friday',
        explanation: 'The third sentence directly states that the stamp on the harbor postcard said Friday.',
        hint: 'Find the sentence about the harbor postcard.',
        skillTag: 'reading_detail:object',
        questionMode: 'choice',
        learningObjectiveId: 'reading_detail',
        assessmentRole: 'practice',
        sourceContextSpan: 'Clara found the harbor postcard in the Tuesday tray, but its stamp said Friday.',
        itemFamilyId: 'family_reading_detail_object',
        contextId: 'archive_detail_postmark_context_1',
        equivalenceGroup: 'equiv_find_stated_thing',
        gremlinId: 'fog-clue',
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['The sorting desk held three trays.', 'The first tray was marked Tuesday, and the second was marked Friday.', 'Clara found the harbor postcard in the Tuesday tray, but its stamp said Friday.'], evidenceIndices: [2], scaffoldCandidateIndices: [0, 1, 2] },
        distractorFeedback: {
            Tuesday: { causeTag: 'reading_detail', tip: 'Tuesday is the tray the postcard was found in, not what its stamp said. Read the last clause again.', tipZh: 'Tuesday 是明信片被找到的托盘，不是邮戳上写的日子。再读一遍最后一个分句。' },
            Wednesday: { causeTag: 'reading_detail', tip: 'No tray or stamp is marked Wednesday in this story. The third sentence names the day on the stamp.', tipZh: '这个故事里没有托盘或邮戳标着 Wednesday。第三句说明了邮戳上的日子。' },
            Saturday: { causeTag: 'reading_detail', tip: 'Nothing in the story mentions Saturday. Go back to the sentence about the harbor postcard.', tipZh: '故事里没有提到 Saturday。回到写海港明信片的那一句。' }
        }
    },
    {
        // Irregular past #1 as a Listen First retrieval: hear `sent` before reading it.
        id: 'archive-past-sent-listen',
        type: 'grammar',
        question: 'Last night, Clara ___ (send) a reply postcard to her cousin on the island. Choose the correct past-tense verb.',
        options: ['sent', 'sended', 'send', 'sends'],
        correctAnswer: 'sent',
        explanation: 'Last night signals the past. Send is a shape-shifting irregular verb, so its past form is sent, never sended.',
        hint: IRREGULAR_PAST_HINT,
        skillTag: 'past_tense:irregular_sent',
        questionMode: 'choice',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Last night, Clara sent a reply postcard to her cousin on the island.',
        itemFamilyId: 'family_past_irregular_sent',
        contextId: 'archive_past_sent_context_2',
        equivalenceGroup: 'equiv_past_irregular_send_sent',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'listen-first', spokenText: 'Last night, Clara sent a reply postcard to her cousin on the island.', transcriptHint: 'Last night, Clara ___ (send) a reply postcard to her cousin on the island.', hideTextByDefault: true },
        distractorFeedback: {
            sended: { causeTag: 'distractor_trap', tip: 'Sended looks logical — you used the -ed rule! But send is a shape-shifter and never takes -ed. Its past form is a whole new word. Whisper it: send, sent.', tipZh: 'sended 看起来很合理——你用上了 -ed 规则！但 send 是会变形的动词，从不加 -ed。它的过去式是一个全新的词。轻声读一读：send, sent。' },
            send: { causeTag: 'tense_confusion', tip: 'Send is the base form. Last night is a past-time clue, so the verb must change — and send changes shape instead of adding -ed.', tipZh: 'send 是动词原形。Last night 是过去时间线索，动词必须变化——send 是变形，而不是加 -ed。' },
            sends: { causeTag: 'tense_confusion', tip: 'Sends is the present habit form for one person (Clara sends a postcard every month). Last night points to a finished action, so sends cannot fit.', tipZh: 'sends 是第三人称单数的现在习惯形式（Clara sends a postcard every month）。Last night 指向已经结束的动作，所以 sends 不合适。' }
        }
    },
    {
        // Reading inference: no train, no taxi, walking boots, a water bottle. The third sentence is a scaffold
        // candidate only (never evidence): Taro locks up and leaves, which fits the walk home instead of dangling.
        id: 'archive-infer-missedtrain-evidence',
        type: 'reading',
        question: 'Read: "The last train had left, and the taxi rank by the station stood empty. Taro picked up his walking boots and filled a water bottle. Taro locked the archive door and stepped out into the dusk." What can you infer?',
        options: ['Taro expects to walk home.', 'Taro thinks the trains are too slow.', 'Taro has lost his boots.', 'The taxi rank is being repaired.'],
        correctAnswer: 'Taro expects to walk home.',
        explanation: 'No train, no taxi, plus walking boots and a water bottle are clues that Taro expects to walk home.',
        hint: 'Connect the empty taxi rank and the walking boots.',
        skillTag: 'reading_inference:missed_train',
        questionMode: 'choice',
        learningObjectiveId: 'reading_inference',
        assessmentRole: 'practice',
        sourceContextSpan: 'The last train had left, and the taxi rank by the station stood empty. Taro picked up his walking boots and filled a water bottle.',
        itemFamilyId: 'family_inference_walk_home',
        contextId: 'archive_infer_walk_context_1',
        equivalenceGroup: 'equiv_no_train_boots_walk',
        gremlinId: 'fog-clue',
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['The last train had left, and the taxi rank by the station stood empty.', 'Taro picked up his walking boots and filled a water bottle.', 'Taro locked the archive door and stepped out into the dusk.'], evidenceIndices: [0, 1], scaffoldCandidateIndices: [0, 1, 2] },
        distractorFeedback: {
            'Taro thinks the trains are too slow.': { causeTag: 'inference_gap', tip: 'The last train had already left; nobody is judging its speed. The clues are the boots and the water bottle: he will walk.', tipZh: '末班车已经开走了，没有人在评判它的速度。线索是靴子和水壶：他要走路。' },
            'Taro has lost his boots.': { causeTag: 'inference_gap', tip: 'Taro picked up his boots, so he has them. The clues point to a long walk, not a loss.', tipZh: 'Taro 拿起了靴子，说明靴子在他手里。线索指向一段长路，而不是丢失。' },
            'The taxi rank is being repaired.': { causeTag: 'inference_gap', tip: 'Nothing says the rank is being repaired; it simply stood empty. The boots and water bottle point to walking home.', tipZh: '故事没有说出租车站在维修，它只是空的。靴子和水壶指向走路回家。' }
        }
    },
    {
        // Present routine #2 as a Listen First retrieval: hear who does the action before reading it.
        id: 'archive-present-wipes-listen',
        type: 'grammar',
        question: 'Every afternoon, Clara ___ (wipe) the sorting desk before the lamp is lit. Which verb completes the routine?',
        options: ['wipes', 'wipe', 'wiped', 'wiping'],
        correctAnswer: 'wipes',
        explanation: 'Clara is one person in an afternoon routine, so the verb needs an -s: wipes.',
        hint: 'Listen for who does the action.',
        skillTag: 'present_simple:afternoon_wiping',
        questionMode: 'choice',
        learningObjectiveId: 'present_simple',
        assessmentRole: 'practice',
        sourceContextSpan: 'Every afternoon, Clara wipes the sorting desk before the lamp is lit.',
        itemFamilyId: 'family_present_routine_wipes',
        contextId: 'archive_present_wipes_context_1',
        equivalenceGroup: 'equiv_present_routine_wipes_s',
        gremlinId: 'echo-skip',
        interactionPayload: { kind: 'listen-first', spokenText: 'Every afternoon, Clara wipes the sorting desk before the lamp is lit.', transcriptHint: 'Every afternoon, Clara ___ (wipe) the sorting desk before the lamp is lit.', hideTextByDefault: true },
        distractorFeedback: {
            wipe: { causeTag: 'spelling_or_form', tip: 'Wipe is the base form, used with I/you/we/they. Clara is one person and this is her afternoon routine, so the verb needs an -s.', tipZh: 'wipe 是动词原形，和 I/you/we/they 搭配。Clara 是一个人，这是她每天下午的习惯，所以动词要加 -s。' },
            wiped: { causeTag: 'tense_confusion', tip: 'Wiped is the past form. Every afternoon describes a habit that repeats, so it lives in the present.', tipZh: 'wiped 是过去式。Every afternoon 描述反复发生的习惯，所以用现在时。' },
            wiping: { causeTag: 'spelling_or_form', tip: 'Wiping needs a helper verb: is wiping. The sentence has no is, so the simple present form fits best.', tipZh: 'wiping 需要帮手：is wiping。句子里没有 is，所以用一般现在时最合适。' }
        }
    },
    {
        // Pronoun reference to a thing: It comes right after the sentence about the wax seal.
        id: 'archive-pronoun-it-evidence',
        type: 'reading',
        question: 'Read: "The wax seal on the envelope had cracked. It still held the shape of a sailing ship, so Clara prised it off with her tweezers. Old Marlow smiled and slid the tray closer." What does It refer to?',
        options: ['the wax seal', 'the envelope', 'the sailing ship', 'the tweezers'],
        correctAnswer: 'the wax seal',
        explanation: 'It points back to the wax seal, the thing that had cracked and still held the shape of a ship.',
        hint: 'Look for the thing that had just cracked.',
        skillTag: 'pronoun_reference:it',
        questionMode: 'choice',
        learningObjectiveId: 'pronoun_reference',
        assessmentRole: 'practice',
        sourceContextSpan: 'The wax seal on the envelope had cracked. It still held the shape of a sailing ship, so Clara prised it off with her tweezers.',
        itemFamilyId: 'family_pronoun_subject_it',
        contextId: 'archive_pronoun_it_context_1',
        equivalenceGroup: 'equiv_it_named_thing',
        gremlinId: 'mirror-trick',
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['The wax seal on the envelope had cracked.', 'It still held the shape of a sailing ship, so Clara prised it off with her tweezers.', 'Old Marlow smiled and slid the tray closer.'], evidenceIndices: [0, 1], scaffoldCandidateIndices: [0, 1, 2] },
        distractorFeedback: {
            'the envelope': { causeTag: 'pronoun_reference', tip: 'The envelope carries the seal, but the sentence is about what cracked and what held the ship shape: the seal.', tipZh: '信封装着蜡封，但这句话说的是裂开的东西和带着船形的东西：蜡封。' },
            'the sailing ship': { causeTag: 'pronoun_reference', tip: 'A sailing ship is only the picture pressed into the wax. No real ship appears in the story.', tipZh: '帆船只是压在蜡里的图案。故事里没有出现真正的船。' },
            'the tweezers': { causeTag: 'pronoun_reference', tip: 'The tweezers are what Clara used to lift the seal. They appear after It, so they cannot be what It points back to.', tipZh: '镊子是 Clara 用来夹起蜡封的工具。它们出现在 It 之后，所以不可能是 It 指代的东西。' }
        }
    },

    // --- Twin siblings (11–13): out of the default session, each the coached sibling of a served item --
    {
        // The routine as a Spot & Fix: the Echo-Skip skips the -s. P10 free-production ladder at support level 0.
        id: 'archive-present-sorts-spot-fix',
        type: 'grammar',
        question: 'Every morning, Taro ___ (sort) the letters by their wax stamps. Choose the correct verb form.',
        options: ['sorts', 'sort', 'sorted', 'sorting'],
        correctAnswer: 'sorts',
        explanation: 'Taro is one person and this is his morning routine, so the verb needs an -s: sorts.',
        hint: 'Check who does the action.',
        skillTag: 'present_simple:morning_sorting',
        questionMode: 'typing',
        learningObjectiveId: 'present_simple',
        assessmentRole: 'practice',
        sourceContextSpan: 'Every morning, Taro sorts the letters by their wax stamps.',
        itemFamilyId: 'family_present_routine_sorts',
        contextId: 'archive_present_sorts_context_1',
        equivalenceGroup: 'equiv_present_routine_sorts_s',
        gremlinId: 'echo-skip',
        interactionPayload: { kind: 'spot-fix', tokens: ['Every', 'morning', 'Taro', 'sort', 'the', 'letters', 'by', 'their', 'wax', 'stamps', '.'], bugIndex: 3, correctFix: 'sorts', fixOptions: ['sorts', 'sort', 'sorted', 'sorting'], clueIndex: 1, gremlinId: 'echo-skip', allowFreeInput: true },
        distractorFeedback: {
            sort: { causeTag: 'spelling_or_form', tip: 'Sort is the base form, used with I/you/we/they. Taro is one person and this is his morning routine, so the verb needs an -s.', tipZh: 'sort 是动词原形，和 I/you/we/they 搭配。Taro 是一个人，这是他每天早晨的习惯，所以动词要加 -s。' },
            sorted: { causeTag: 'tense_confusion', tip: 'Sorted is a past form. Every morning describes a habit that repeats, so it lives in the present.', tipZh: 'sorted 是过去式。Every morning 描述反复发生的习惯，所以用现在时。' },
            sorting: { causeTag: 'spelling_or_form', tip: 'Sorting needs a helper verb: is sorting. The sentence has no is, so the simple present form fits best.', tipZh: 'sorting 需要帮手：is sorting。句子里没有 is，所以用一般现在时最合适。' }
        }
    },
    {
        // The place preposition as a Spot & Fix: the Signpost spun `behind` into `between`.
        // No `clueIndex` on purpose: the cue here is a single landmark, not a time word, so the Time-Lens
        // strategy must not be offered for this item (a focused test pins that it is not).
        id: 'archive-prep-behind-spot-fix',
        type: 'grammar',
        question: 'The letter rack stands ___ the heavy oak door. Choose the preposition for the place.',
        options: ['behind', 'between', 'on', 'in'],
        correctAnswer: 'behind',
        explanation: 'Behind tells where something is out of sight: the letter rack stands at the back of the heavy oak door.',
        hint: 'Think about where something hides out of sight.',
        skillTag: 'preposition_place:behind',
        questionMode: 'typing',
        learningObjectiveId: 'preposition_place_time',
        assessmentRole: 'practice',
        sourceContextSpan: 'The letter rack stands behind the heavy oak door.',
        itemFamilyId: 'family_preposition_place_behind',
        contextId: 'archive_prep_behind_context_1',
        equivalenceGroup: 'equiv_behind_place',
        gremlinId: 'signpost',
        interactionPayload: { kind: 'spot-fix', tokens: ['The', 'letter', 'rack', 'stands', 'between', 'the', 'heavy', 'oak', 'door', '.'], bugIndex: 4, correctFix: 'behind', fixOptions: ['behind', 'between', 'on', 'in'], gremlinId: 'signpost' },
        distractorFeedback: {
            between: { causeTag: 'preposition_place_time', tip: 'Between needs one thing on each side, but there is only one door. The rack is at the back of it, so behind fits.', tipZh: 'between 需要两边各有一个东西，但这里只有一扇门。架子在门的后面，所以用 behind。' },
            on: { causeTag: 'preposition_place_time', tip: 'On is for resting on a surface (on the table). The rack is not on top of the door; it is hidden at the back, so behind fits.', tipZh: 'on 表示在……上面（on the table）。架子不在门上面，而是藏在后面，所以用 behind。' },
            in: { causeTag: 'preposition_place_time', tip: 'In is for being inside something (in the jar). The rack is not inside the door; it stands at the back of it, so behind fits.', tipZh: 'in 表示在……里面（in the jar）。架子不在门里面，而是立在门后面，所以用 behind。' }
        }
    },
    {
        // Irregular past #2 as a Sentence Builder: `bringed` is the trap tile beside the real `brought`.
        id: 'archive-past-brought-build',
        type: 'grammar',
        question: `${BUILD_INSTRUCTION} Think about shape-shifting verbs.`,
        options: ['Yesterday Taro brought the brass mailbox key to the archive.', 'Yesterday Taro bringed the brass mailbox key to the archive.', 'Taro yesterday brought the brass mailbox key to the archive.', 'Yesterday brought Taro the brass mailbox key to the archive.'],
        correctAnswer: 'Yesterday Taro brought the brass mailbox key to the archive.',
        explanation: 'Yesterday comes first, then Taro, then the irregular past verb brought, which never takes -ed.',
        hint: 'Begin with the time word. This verb does not take -ed.',
        skillTag: 'past_tense:irregular_brought',
        questionMode: 'typing',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Yesterday, Taro brought the brass mailbox key to the archive.',
        itemFamilyId: 'family_past_irregular_brought',
        contextId: 'archive_past_brought_context_2',
        equivalenceGroup: 'equiv_past_irregular_bring_brought',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'sentence-build', tiles: ['archive', 'Taro', 'brought', 'the', 'Yesterday', 'brass', 'mailbox', 'key', 'to', 'the', '.'], correctOrder: ['Yesterday', 'Taro', 'brought', 'the', 'brass', 'mailbox', 'key', 'to', 'the', 'archive', '.'], distractorTiles: ['bringed'] },
        distractorFeedback: {
            'Yesterday Taro bringed the brass mailbox key to the archive.': { causeTag: 'distractor_trap', tip: 'Bringed is the -ed rule on a shape-shifter. Bring never takes -ed; its past form is brought.', tipZh: 'bringed 是把 -ed 规则用在了会变形的动词上。bring 从不加 -ed；它的过去式是 brought。' },
            'Taro yesterday brought the brass mailbox key to the archive.': { causeTag: 'spelling_or_form', tip: 'The verb is right, but the time word comes first: Yesterday Taro brought …', tipZh: '动词对了，但时间词应该放在最前面：Yesterday Taro brought …' },
            'Yesterday brought Taro the brass mailbox key to the archive.': { causeTag: 'spelling_or_form', tip: 'Brought cannot come before the person who did it. Put Taro first: Yesterday Taro brought …', tipZh: 'brought 不能放在做动作的人前面。先把 Taro 放在前面：Yesterday Taro brought …' }
        }
    },

    // --- Reviewed probes (4) and transfer (2): the six Bridge measurement slots -----------------------
    {
        // Irregular-past day-1 probe: same target as `archive-past-sent-spot-fix`, strictly fresh context.
        id: 'archive-past-sent-day-1',
        type: 'grammar',
        question: 'Last Tuesday, the harbor office ___ (send) a wax-sealed letter to Old Marlow. Choose the correct past-tense verb.',
        options: ['sent', 'sended', 'send', 'sends'],
        correctAnswer: 'sent',
        explanation: 'Last Tuesday signals the past, and send is a shape-shifter: its past form is sent.',
        hint: IRREGULAR_PAST_HINT,
        skillTag: 'past_tense:irregular_sent',
        questionMode: 'choice',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-1',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'Last Tuesday, the harbor office sent a wax-sealed letter to Old Marlow.',
        itemFamilyId: 'family_past_irregular_sent',
        contextId: 'archive_past_sent_context_3',
        equivalenceGroup: 'equiv_past_irregular_send_sent',
        gremlinId: 'clock-thief',
        distractorFeedback: {
            sended: { causeTag: 'distractor_trap', tip: 'Sended is the -ed rule on a shape-shifter. Send never takes -ed; its past form is a whole new word.', tipZh: 'sended 是把 -ed 规则用在了会变形的动词上。send 从不加 -ed；它的过去式是一个全新的词。' },
            send: { causeTag: 'tense_confusion', tip: 'Send is the base form. Last Tuesday is a past-time clue, so the verb must change shape.', tipZh: 'send 是动词原形。Last Tuesday 是过去时间线索，所以动词要变形。' },
            sends: { causeTag: 'tense_confusion', tip: 'Sends is the present habit form for one person. Last Tuesday points to a finished letter, so sends cannot fit.', tipZh: 'sends 是第三人称单数的现在习惯形式。Last Tuesday 指向已经寄出的信，所以 sends 不合适。' }
        }
    },
    {
        // Pronoun-reference day-1 probe: They for Taro and Clara again, in a fresh attic context.
        id: 'archive-pronoun-they-day-1',
        type: 'reading',
        question: 'Read: "Taro and Clara stacked the timetables by the door. They carried the sealed box up to the attic before lunch." Who does They refer to?',
        options: ['Taro and Clara', 'the timetables', 'the sealed box', 'the attic'],
        correctAnswer: 'Taro and Clara',
        explanation: 'They points back to Taro and Clara, the two people who stacked the timetables and carried the box.',
        hint: 'Look for the people who stacked the timetables.',
        skillTag: 'pronoun_reference:they',
        questionMode: 'choice',
        learningObjectiveId: 'pronoun_reference',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-1',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'Taro and Clara stacked the timetables by the door. They carried the sealed box up to the attic before lunch.',
        itemFamilyId: 'family_pronoun_subject_they',
        contextId: 'archive_pronoun_they_context_2',
        equivalenceGroup: 'equiv_they_named_people',
        gremlinId: 'mirror-trick',
        distractorFeedback: {
            'the timetables': { causeTag: 'pronoun_reference', tip: 'The timetables are what was stacked. They replaces the names of the two people: Taro and Clara.', tipZh: '时刻表是被堆放的东西。They 代替的是两个人的名字：Taro 和 Clara。' },
            'the sealed box': { causeTag: 'pronoun_reference', tip: 'The sealed box is what was carried upstairs. They is the people who did the carrying: Taro and Clara.', tipZh: '密封的箱子是被搬上楼的东西。They 是做搬运动作的人：Taro 和 Clara。' },
            'the attic': { causeTag: 'pronoun_reference', tip: 'The attic is where the box was carried. They cannot be a place; look for the two people: Taro and Clara.', tipZh: '阁楼是箱子被搬去的地方。They 不可能是地点；找那两个人：Taro 和 Clara。' }
        }
    },
    {
        // Reading-detail day-7 probe: a stated detail in a fresh context (what the red flag meant).
        id: 'archive-detail-flag-day-7',
        type: 'reading',
        question: 'Read: "The morning train left at 8:10. A red flag on the platform meant the line was closed. Clara pinned the note to the Friday tray." What did the red flag mean?',
        options: ['the line was closed', 'the train was late', 'the platform was full', 'the ticket office was open'],
        correctAnswer: 'the line was closed',
        explanation: 'The second sentence directly states that the red flag meant the line was closed.',
        hint: 'Find the sentence about the red flag.',
        skillTag: 'reading_detail:object',
        questionMode: 'choice',
        learningObjectiveId: 'reading_detail',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-7',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'The morning train left at 8:10. A red flag on the platform meant the line was closed.',
        itemFamilyId: 'family_reading_detail_object',
        contextId: 'archive_detail_flag_context_1',
        equivalenceGroup: 'equiv_find_stated_thing',
        gremlinId: 'fog-clue',
        distractorFeedback: {
            'the train was late': { causeTag: 'reading_detail', tip: 'The story says the train left at 8:10, so it was on time. The second sentence tells what the flag meant.', tipZh: '故事说火车 8:10 开出，所以它是准点的。第二句说明了红旗的含义。' },
            'the platform was full': { causeTag: 'reading_detail', tip: 'Nothing in the story mentions a crowd. The second sentence explains the red flag.', tipZh: '故事里没有提到人群拥挤。第二句解释了红旗。' },
            'the ticket office was open': { causeTag: 'reading_detail', tip: 'No ticket office is mentioned here. Go back to the sentence about the red flag.', tipZh: '这里没有提到售票处。回到写红旗的那一句。' }
        }
    },
    {
        // Vocabulary day-7 probe: `smudged` with rain-soaked ink as the clue.
        id: 'archive-vocab-smudged-day-7',
        type: 'vocab',
        question: 'Read: "The ink had smudged where the rain got in, and Taro could barely make out the street name." What does smudged mean here?',
        options: ['blurred and hard to read', 'shiny and new', 'written in gold', 'printed very small'],
        correctAnswer: 'blurred and hard to read',
        explanation: 'Taro could barely make out the street name, so smudged means blurred and hard to read.',
        hint: 'Why could Taro barely make out the street name?',
        skillTag: 'vocab_context:smudged',
        questionMode: 'choice',
        learningObjectiveId: 'vocab_context_meaning',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-7',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'The ink had smudged where the rain got in, and Taro could barely make out the street name.',
        itemFamilyId: 'family_vocab_smudged_context',
        contextId: 'archive_vocab_smudged_context_2',
        equivalenceGroup: 'equiv_smudged_hard_to_read',
        gremlinId: 'word-swap',
        distractorFeedback: {
            'shiny and new': { causeTag: 'vocab_meaning', tip: 'New ink would be easy to read, but Taro could barely make out the name. The clue is the rain that got in and blurred it.', tipZh: '新墨水应该很容易读，但 Taro 几乎看不清名字。线索是渗进来的雨水把它弄模糊了。' },
            'written in gold': { causeTag: 'vocab_meaning', tip: 'Nothing says the ink was gold. The clues are the rain and the name Taro could barely read.', tipZh: '没有说墨水是金色的。线索是雨水和 Taro 几乎看不清的名字。' },
            'printed very small': { causeTag: 'vocab_meaning', tip: 'Size is not mentioned. The rain got in and the ink ran, which is what made the name hard to read.', tipZh: '没有提到字号。雨水渗入、墨水晕开，这才是名字难以辨认的原因。' }
        }
    },
    {
        // Place-preposition transfer: `behind` in a fresh umbrella-and-door context (near transfer). Red-Team P2-1:
        // the stem is one only `behind` can complete. (The earlier coat-on-a-hook stem also accepted `on`.) An
        // umbrella stand cannot stand *on* or *in* a door, and `between` would need a second landmark.
        id: 'archive-prep-behind-transfer',
        type: 'grammar',
        question: 'Old Marlow\'s spare umbrella stood ___ the archive door. Choose the preposition for the place.',
        options: ['behind', 'between', 'on', 'in'],
        correctAnswer: 'behind',
        explanation: 'The umbrella stood at the back of the archive door, out of sight, so behind fits.',
        hint: 'Think about where something hides out of sight.',
        skillTag: 'preposition_place:behind',
        questionMode: 'choice',
        learningObjectiveId: 'preposition_place_time',
        assessmentRole: 'transfer',
        transferDistance: 'near',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'Old Marlow\'s spare umbrella stood behind the archive door.',
        itemFamilyId: 'family_preposition_place_behind',
        contextId: 'archive_prep_behind_context_3',
        equivalenceGroup: 'equiv_behind_place',
        gremlinId: 'signpost',
        distractorFeedback: {
            between: { causeTag: 'preposition_place_time', tip: 'Between needs one thing on each side, but only the archive door is named. The umbrella stood at its back, so behind fits.', tipZh: 'between 需要两边各有一个东西，但这里只提到档案馆的门。雨伞立在门后，所以用 behind。' },
            on: { causeTag: 'preposition_place_time', tip: 'On is for resting on a surface (on the table). An umbrella stands on the floor, not on a door; it waited at the back of the door, so behind fits.', tipZh: 'on 表示在……上面（on the table）。雨伞立在地上，不会立在门上面；它在门后面，所以用 behind。' },
            in: { causeTag: 'preposition_place_time', tip: 'In is for being inside something (in the jar). The umbrella is not inside the door; it stands at the back of it, so behind fits.', tipZh: 'in 表示在……里面（in the jar）。雨伞不在门里面，而是立在门后面，所以用 behind。' }
        }
    },
    {
        // Inference transfer: no ferry, a full bus, a raincoat, and the coast road (near transfer).
        id: 'archive-infer-missedtrain-transfer',
        type: 'reading',
        question: 'Read: "The ferry had stopped running for the night, and the last bus was full. Clara pulled on her raincoat and set off along the coast road." What can you infer?',
        options: ['Clara expects to walk home in the rain.', 'Clara thinks the ferry is too slow.', 'Clara has forgotten her coat.', 'The coast road is closed.'],
        correctAnswer: 'Clara expects to walk home in the rain.',
        explanation: 'No ferry, a full bus, a raincoat, and the coast road are clues that Clara expects to walk home in the rain.',
        hint: 'Connect the stopped ferry, the full bus, and the raincoat.',
        skillTag: 'reading_inference:missed_train',
        questionMode: 'choice',
        learningObjectiveId: 'reading_inference',
        assessmentRole: 'transfer',
        transferDistance: 'near',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'The ferry had stopped running for the night, and the last bus was full. Clara pulled on her raincoat and set off along the coast road.',
        itemFamilyId: 'family_inference_walk_home',
        contextId: 'archive_infer_walk_context_2',
        equivalenceGroup: 'equiv_no_train_boots_walk',
        gremlinId: 'fog-clue',
        distractorFeedback: {
            'Clara thinks the ferry is too slow.': { causeTag: 'inference_gap', tip: 'The ferry had stopped for the night; nobody is judging its speed. The clues are the raincoat and the coast road: she will walk.', tipZh: '渡船夜里已经停航，没有人在评判它的速度。线索是雨衣和海岸路：她要走回去。' },
            'Clara has forgotten her coat.': { causeTag: 'inference_gap', tip: 'Clara pulled on her raincoat, so she has it. The clues point to a walk in the rain, not a forgotten coat.', tipZh: 'Clara 穿上了雨衣，说明雨衣在她身上。线索指向冒雨步行，而不是忘了带外套。' },
            'The coast road is closed.': { causeTag: 'inference_gap', tip: 'Nothing says the road is closed; Clara set off along it. The clues are the stopped ferry and the full bus.', tipZh: '故事没有说路被封了；Clara 正沿着它出发。线索是停航的渡船和满员的公交。' }
        }
    }
];

const forgottenLettersInput: BuildReviewedUnitPackInput = {
    packId: FORGOTTEN_LETTERS_PACK_ID,
    title: 'Archive of Forgotten Letters: Shape-Shifters, Pronouns & Postmark Clues',
    titleZh: '遗忘信件档案馆：变形动词、代词指代与邮戳线索',
    description: 'A synthetic lower-secondary bridge unit: sort the sealed envelopes with Taro and Clara in the old seaside Archive of Forgotten Letters, catch the Clock-Thief disguising shape-shifting verbs (send -> sent, bring -> brought), trace pronouns across clauses with the Mirror-Trick, read the postmarks with the Fog-Clue, and earn the delayed and transfer stamps that deepen every objective offline.',
    gradeBand: 'bridge',
    reviewerStatus: 'system-reviewed',
    createdAt: CREATED_AT,
    items: FORGOTTEN_LETTERS_ITEMS.map((entry) => ({ ...entry, difficulty: entry.difficulty ?? 'medium' }))
};

export const FORGOTTEN_LETTERS_PACK: ReviewedUnitPack = buildReviewedUnitPack(forgottenLettersInput);
export const FORGOTTEN_LETTERS_PACK_JSON: string = serializeUnitPack(FORGOTTEN_LETTERS_PACK);
export const FORGOTTEN_LETTERS_PACK_ITEM_COUNT = FORGOTTEN_LETTERS_ITEMS.length;

export function forgottenLettersMonsters(): UnitPackMonster[] {
    return unitPackToMonsters(FORGOTTEN_LETTERS_PACK);
}
