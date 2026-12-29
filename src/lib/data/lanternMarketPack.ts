import { buildReviewedUnitPack, serializeUnitPack, unitPackToMonsters, type BuildReviewedUnitPackInput, type ReviewedUnitPack, type UnitPackMonster } from './unitPack';
import { BUILD_INSTRUCTION, CREATED_AT, IRREGULAR_PAST_HINT, type StarterItem } from './starterPackAuthoring';

/**
 * Chapter 4 · Lantern Market of Irregular Verbs · Pedagogy V3 / Q02.
 *
 * A twilight lantern market that Kai (Chapter 3) visits with his friend Hana. The chapter does two
 * jobs for the zero-key library:
 *
 *   1. It teaches four more shape-shifting verbs (`make -> made`, `write -> wrote`, `buy -> bought`,
 *      `come -> came`) with the overgeneralized forms (`maked`, `writed`, `buyed`, `comed`) planted
 *      as traps, beside a third-person -s routine and a place preposition (`between`), so the
 *      Clock-Thief is met again with the same coaching move Chapter 3 taught (P02).
 *   2. It authors the 13 reviewed measurement slots the first three chapters lacked (Q01's
 *      `summarizeOfflineMeasurementCoverage()` audit), so every one of the seven canonical objectives
 *      holds a reviewed `practice`, `day-1`, `day-7`, and `transfer` item offline, with no API key.
 *
 * Every item is synthetic and original; nothing resembles a real student, class, or textbook passage.
 * The pack is built through `buildReviewedUnitPack` with `reviewerStatus: 'system-reviewed'`, so
 * `validateUnitPack` runs on load. Authoring rules are the ones `starterUnitPacks.ts` documents.
 *
 * Practice (12 items, one chapter sitting is `selectSessionItems(practice, 10)`):
 *  - Four irregular-verb items, each with its `-ed` trap as an explicit wrong option, `IRREGULAR_PAST_HINT`,
 *    the Clock-Thief, and bilingual coaching for every wrong option. The two Spot & Fix items opt into
 *    `allowFreeInput` (P10): at support level 0 the learner types the fix from memory.
 *  - The routine (`lights`) and the place preposition (`between`) each ship as a Spot & Fix plus a
 *    Sentence Builder of the same family, so each builder's trap tile is a coached wrong option of its
 *    own Spot & Fix sibling (P10 / P11) and the two Spot & Fix items stay out of the default session
 *    as Twin Verification Check siblings.
 *  - Reading for detail, inference, pronoun reference, and vocabulary in context round out the
 *    seven objectives; the default ten-page session covers every objective and all four mechanics.
 *
 * Measurement (13 items): every probe re-measures the exact family and skill tag the chapter
 * practised, in a context no practice item uses; every transfer item is a fresh, near-transfer
 * context at zero support. All of them are plain choices with no mechanic scaffold, and all of them
 * carry bilingual coaching for every wrong option.
 */

export const LANTERN_MARKET_PACK_ID = 'starter-lantern-market';

const LANTERN_MARKET_ITEMS: StarterItem[] = [
    // --- Default-session order (0–9): one item per family, scarcest mechanic first --------------
    {
        // Irregular past #1: the Clock-Thief disguises `make` as `maked` instead of stealing an -ed.
        id: 'lantern-past-made-spot-fix',
        type: 'grammar',
        question: 'Yesterday, Kai ___ (make) a paper lantern at the ink stall. Choose the correct past-tense verb.',
        options: ['made', 'maked', 'make', 'makes'],
        correctAnswer: 'made',
        explanation: 'Yesterday signals the past. Make is a shape-shifting irregular verb, so its past form is made, never maked.',
        hint: IRREGULAR_PAST_HINT,
        skillTag: 'past_tense:irregular_made',
        questionMode: 'typing',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Yesterday, Kai made a paper lantern at the ink stall.',
        itemFamilyId: 'family_past_irregular_made',
        contextId: 'lantern_past_made_context_1',
        equivalenceGroup: 'equiv_past_irregular_make_made',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'spot-fix', tokens: ['Yesterday', 'Kai', 'maked', 'a', 'paper', 'lantern', 'at', 'the', 'ink', 'stall', '.'], bugIndex: 2, correctFix: 'made', fixOptions: ['made', 'maked', 'make', 'makes'], clueIndex: 0, gremlinId: 'clock-thief', allowFreeInput: true },
        distractorFeedback: {
            // The overgeneralization trap itself: -ed slapped onto a verb that shape-shifts instead.
            maked: { causeTag: 'distractor_trap', tip: 'Maked looks logical — you used the -ed rule! But make is a shape-shifter and never takes -ed. Its past form is a whole new word. Whisper it: make, made.', tipZh: 'maked 看起来很合理——你用上了 -ed 规则！但 make 是会变形的动词，从不加 -ed。它的过去式是一个全新的词。轻声读一读：make, made。' },
            make: { causeTag: 'tense_confusion', tip: 'Make is the base form. Yesterday is a past-time clue, so the verb must change — and make changes shape instead of adding -ed.', tipZh: 'make 是动词原形。Yesterday 是过去时间线索，动词必须变化——make 是变形，而不是加 -ed。' },
            makes: { causeTag: 'tense_confusion', tip: 'Makes is the present habit form for one person (Kai makes lanterns every week). Yesterday points to a finished action, so makes cannot fit.', tipZh: 'makes 是第三人称单数的现在习惯形式（Kai makes lanterns every week）。Yesterday 指向已经结束的动作，所以 makes 不合适。' }
        }
    },
    {
        // Pronoun reference: She comes right after the sentence about Hana.
        id: 'lantern-pronoun-she-evidence',
        type: 'reading',
        question: 'Read: "Kai carried the tea lights in a paper bag. Hana chose a red ribbon for her wish. She tied it to the ribbon bridge and stepped back." Who does She refer to?',
        options: ['Hana', 'Kai', 'the red ribbon', 'the ribbon bridge'],
        correctAnswer: 'Hana',
        explanation: 'She points back to Hana, the person who chose the ribbon and tied it to the bridge.',
        hint: 'Look for the person who chose the ribbon.',
        skillTag: 'pronoun_reference:she',
        questionMode: 'choice',
        learningObjectiveId: 'pronoun_reference',
        assessmentRole: 'practice',
        sourceContextSpan: 'Kai carried the tea lights in a paper bag. Hana chose a red ribbon for her wish. She tied it to the ribbon bridge and stepped back.',
        itemFamilyId: 'family_pronoun_subject_she',
        contextId: 'lantern_pronoun_she_context_1',
        equivalenceGroup: 'equiv_she_named_person',
        gremlinId: 'mirror-trick',
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['Kai carried the tea lights in a paper bag.', 'Hana chose a red ribbon for her wish.', 'She tied it to the ribbon bridge and stepped back.'], evidenceIndices: [1, 2], scaffoldCandidateIndices: [0, 1, 2] },
        distractorFeedback: {
            Kai: { causeTag: 'pronoun_reference', tip: 'Kai carried the tea lights, but She comes right after the sentence about Hana, who chose the ribbon for her wish.', tipZh: 'Kai 提着茶灯，但 She 紧跟在写 Hana 的句子后面，是 Hana 为心愿挑了丝带。' },
            'the red ribbon': { causeTag: 'pronoun_reference', tip: 'The red ribbon is what Hana chose. She replaces the name of a person, and that person is Hana.', tipZh: '红丝带是 Hana 挑的东西。She 代替的是人名，这个人就是 Hana。' },
            'the ribbon bridge': { causeTag: 'pronoun_reference', tip: 'The ribbon bridge is where the wish was tied. She is the person who tied it: Hana.', tipZh: '丝带桥是系心愿的地方。She 是系丝带的那个人：Hana。' }
        }
    },
    {
        // Vocabulary in context: the Word-Swap muddles `dim`; the little lamp is the clue.
        id: 'lantern-vocab-dim-listen',
        type: 'vocab',
        question: 'Read: "The lanterns near the far gate were dim, so Hana lit her little lamp to read the signs." What does dim mean here?',
        options: ['not very bright', 'very loud', 'full of people', 'easy to carry'],
        correctAnswer: 'not very bright',
        explanation: 'Hana lit her little lamp to read, so dim means not very bright.',
        hint: 'Why would Hana need her lamp to read?',
        skillTag: 'vocab_context:dim',
        questionMode: 'choice',
        learningObjectiveId: 'vocab_context_meaning',
        assessmentRole: 'practice',
        sourceContextSpan: 'The lanterns near the far gate were dim, so Hana lit her little lamp to read the signs.',
        itemFamilyId: 'family_vocab_dim_context',
        contextId: 'lantern_vocab_dim_context_1',
        equivalenceGroup: 'equiv_dim_not_very_bright',
        gremlinId: 'word-swap',
        interactionPayload: { kind: 'listen-first', spokenText: 'The lanterns near the far gate were dim, so Hana lit her little lamp to read the signs.', transcriptHint: 'The lanterns near the far gate were dim, so Hana lit her little lamp to read the signs. Here dim means ___.', hideTextByDefault: true },
        distractorFeedback: {
            'very loud': { causeTag: 'vocab_meaning', tip: 'Loud describes sound, and nothing in the story is noisy. The clue is that Hana needed her lamp: the lanterns gave little light.', tipZh: 'loud 描述声音，故事里没有嘈杂的东西。线索是 Hana 需要她的灯：灯笼发出的光很少。' },
            'full of people': { causeTag: 'vocab_meaning', tip: 'The story says nothing about a crowd. Dim describes light, and the lamp Hana lit is the clue that the light was weak.', tipZh: '故事里没有说人群拥挤。dim 描述光，Hana 点亮小灯正是线索：光很弱。' },
            'easy to carry': { causeTag: 'vocab_meaning', tip: 'Easy to carry describes weight, not light. Hana lit her lamp because the lanterns did not give much light.', tipZh: 'easy to carry 描述重量，不描述光。Hana 点亮小灯，是因为灯笼发出的光不多。' }
        }
    },
    {
        // Sentence Builder for the routine: the Echo-Skip's bare `light` is the trap beside `lights`.
        id: 'lantern-present-lights-build',
        type: 'grammar',
        question: `${BUILD_INSTRUCTION} Start with the time phrase.`,
        options: ['Every evening Hana lights the first lantern on the arch.', 'Every evening Hana light the first lantern on the arch.', 'Hana every evening lights the first lantern on the arch.', 'Every evening lights Hana the first lantern on the arch.'],
        correctAnswer: 'Every evening Hana lights the first lantern on the arch.',
        explanation: 'The time phrase comes first, then Hana, then the routine verb lights.',
        hint: 'Begin with the time phrase, then the subject.',
        skillTag: 'present_simple:evening_lighting',
        questionMode: 'typing',
        learningObjectiveId: 'present_simple',
        assessmentRole: 'practice',
        sourceContextSpan: 'Every evening, Hana lights the first lantern on the arch.',
        itemFamilyId: 'family_present_routine_lights',
        contextId: 'lantern_present_lights_context_2',
        equivalenceGroup: 'equiv_present_routine_lights_s',
        gremlinId: 'echo-skip',
        interactionPayload: { kind: 'sentence-build', tiles: ['arch', 'Hana', 'lights', 'the', 'Every', 'evening', 'on', 'the', 'first', 'lantern', '.'], correctOrder: ['Every', 'evening', 'Hana', 'lights', 'the', 'first', 'lantern', 'on', 'the', 'arch', '.'], distractorTiles: ['light'] },
        distractorFeedback: {
            'Every evening Hana light the first lantern on the arch.': { causeTag: 'spelling_or_form', tip: 'Hana is one person in an evening routine, so the bare verb light is missing its third-person -s.', tipZh: 'Hana 是一个人且这是每天傍晚的习惯，原形 light 少了第三人称单数 -s。' },
            'Hana every evening lights the first lantern on the arch.': { causeTag: 'spelling_or_form', tip: 'Keep the subject and verb together: put Every evening at the start, then Hana and the verb.', tipZh: '让主语和动词连在一起：把 Every evening 放在句首，再接 Hana 和动词。' },
            'Every evening lights Hana the first lantern on the arch.': { causeTag: 'spelling_or_form', tip: 'After the time phrase, put the subject (Hana) before the verb in an English statement.', tipZh: '英文陈述句里，时间短语后面要先放主语（Hana），再放动词。' }
        }
    },
    {
        // Irregular past #2 as a Spot & Fix: `writed` is the disguised token, `wrote` the fix.
        id: 'lantern-past-wrote-spot-fix',
        type: 'grammar',
        question: 'Last night, Hana ___ (write) a wish on a red ribbon. Choose the correct past-tense verb.',
        options: ['wrote', 'writed', 'write', 'writes'],
        correctAnswer: 'wrote',
        explanation: 'Last night signals the past. Write is a shape-shifting irregular verb, so its past form is wrote, never writed.',
        hint: IRREGULAR_PAST_HINT,
        skillTag: 'past_tense:irregular_wrote',
        questionMode: 'typing',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Last night, Hana wrote a wish on a red ribbon.',
        itemFamilyId: 'family_past_irregular_wrote',
        contextId: 'lantern_past_wrote_context_1',
        equivalenceGroup: 'equiv_past_irregular_write_wrote',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'spot-fix', tokens: ['Last', 'night', 'Hana', 'writed', 'a', 'wish', 'on', 'a', 'red', 'ribbon', '.'], bugIndex: 3, correctFix: 'wrote', fixOptions: ['wrote', 'writed', 'write', 'writes'], clueIndex: 1, gremlinId: 'clock-thief', allowFreeInput: true },
        distractorFeedback: {
            writed: { causeTag: 'distractor_trap', tip: 'Writed looks logical — you used the -ed rule! But write is a shape-shifter and never takes -ed. Its past form is a whole new word. Whisper it: write, wrote.', tipZh: 'writed 看起来很合理——你用上了 -ed 规则！但 write 是会变形的动词，从不加 -ed。它的过去式是一个全新的词。轻声读一读：write, wrote。' },
            write: { causeTag: 'tense_confusion', tip: 'Write is the base form. Last night is a past-time clue, so the verb must change — and write changes shape instead of adding -ed.', tipZh: 'write 是动词原形。Last night 是过去时间线索，动词必须变化——write 是变形，而不是加 -ed。' },
            writes: { causeTag: 'tense_confusion', tip: 'Writes is the present habit form for one person (Hana writes a wish every week). Last night points to a finished action, so writes cannot fit.', tipZh: 'writes 是第三人称单数的现在习惯形式（Hana writes a wish every week）。Last night 指向已经结束的动作，所以 writes 不合适。' }
        }
    },
    {
        // Sentence Builder for the place preposition: the Signpost's `in` and `on` are the traps.
        id: 'lantern-prep-between-build',
        type: 'grammar',
        question: `${BUILD_INSTRUCTION} Think about two things and the space in the middle.`,
        options: ['The Lantern Market opens between the two old gates.', 'The Lantern Market opens on the two old gates.', 'The Lantern Market opens in the two old gates.', 'The Lantern Market opens under the two old gates.'],
        correctAnswer: 'The Lantern Market opens between the two old gates.',
        explanation: 'The subject comes first, then opens, then between, which places the market in the middle of the two gates.',
        hint: 'Begin with the subject. Think about two things and the space in the middle.',
        skillTag: 'preposition_place:between',
        questionMode: 'typing',
        learningObjectiveId: 'preposition_place_time',
        assessmentRole: 'practice',
        sourceContextSpan: 'The Lantern Market opens between the two old gates.',
        itemFamilyId: 'family_preposition_place_between',
        contextId: 'lantern_prep_between_context_2',
        equivalenceGroup: 'equiv_between_place',
        gremlinId: 'signpost',
        interactionPayload: { kind: 'sentence-build', tiles: ['gates', 'opens', 'The', 'between', 'Lantern', 'old', 'two', 'Market', 'the', '.'], correctOrder: ['The', 'Lantern', 'Market', 'opens', 'between', 'the', 'two', 'old', 'gates', '.'], distractorTiles: ['in', 'on'] },
        distractorFeedback: {
            'The Lantern Market opens on the two old gates.': { causeTag: 'preposition_place_time', tip: 'On means resting on top of a surface. A market set in the middle of two gates uses between.', tipZh: 'on 表示在表面之上。集市开在两扇大门中间，要用 between。' },
            'The Lantern Market opens in the two old gates.': { causeTag: 'preposition_place_time', tip: 'In means enclosed inside something. When one gate sits on each side, use between.', tipZh: 'in 表示在某个空间内部。左右各有一扇门、在两者中间时要用 between。' },
            'The Lantern Market opens under the two old gates.': { causeTag: 'preposition_place_time', tip: 'Under means directly below something. The clue "two old gates" asks for the middle space: between.', tipZh: 'under 表示在正下方。线索“two old gates”指向两者中间的空间，要用 between。' }
        }
    },
    {
        // Irregular past #3 as a Listen First retrieval: hear `bought` before reading it.
        id: 'lantern-past-bought-listen',
        type: 'grammar',
        question: 'Last Sunday, Kai ___ (buy) a bag of tea lights at the tea stall. Choose the correct past-tense verb.',
        options: ['bought', 'buyed', 'buy', 'buys'],
        correctAnswer: 'bought',
        explanation: 'Last Sunday signals the past. Buy is a shape-shifting irregular verb, so its past form is bought, never buyed.',
        hint: IRREGULAR_PAST_HINT,
        skillTag: 'past_tense:irregular_bought',
        questionMode: 'choice',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Last Sunday, Kai bought a bag of tea lights at the tea stall.',
        itemFamilyId: 'family_past_irregular_bought',
        contextId: 'lantern_past_bought_context_1',
        equivalenceGroup: 'equiv_past_irregular_buy_bought',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'listen-first', spokenText: 'Last Sunday, Kai bought a bag of tea lights at the tea stall.', transcriptHint: 'Last Sunday, Kai ___ (buy) a bag of tea lights at the tea stall.', hideTextByDefault: true },
        distractorFeedback: {
            buyed: { causeTag: 'distractor_trap', tip: 'Buyed looks logical — you used the -ed rule! But buy is a shape-shifter and never takes -ed. Its past form is a whole new word. Whisper it: buy, bought.', tipZh: 'buyed 看起来很合理——你用上了 -ed 规则！但 buy 是会变形的动词，从不加 -ed。它的过去式是一个全新的词。轻声读一读：buy, bought。' },
            buy: { causeTag: 'tense_confusion', tip: 'Buy is the base form. Last Sunday is a past-time clue, so the verb must change — and buy changes shape instead of adding -ed.', tipZh: 'buy 是动词原形。Last Sunday 是过去时间线索，动词必须变化——buy 是变形，而不是加 -ed。' },
            buys: { causeTag: 'tense_confusion', tip: 'Buys is the present habit form for one person (Kai buys tea lights every week). Last Sunday points to a finished action, so buys cannot fit.', tipZh: 'buys 是第三人称单数的现在习惯形式（Kai buys tea lights every week）。Last Sunday 指向已经结束的动作，所以 buys 不合适。' }
        }
    },
    {
        // Reading for detail: the Fog-Clue hides the sentence that states what hung above the counter.
        id: 'lantern-detail-bell-evidence',
        type: 'reading',
        question: 'Read: "The tea stall stood beside the lantern arch. Its sign was painted green, and a small copper bell hung above the counter. Kai read the sign twice." What hung above the counter?',
        options: ['a small copper bell', 'a green paper lantern', 'a red ribbon', 'a stone gate'],
        correctAnswer: 'a small copper bell',
        explanation: 'The second sentence directly states that a small copper bell hung above the counter.',
        hint: 'Find the sentence about the counter.',
        skillTag: 'reading_detail:object',
        questionMode: 'choice',
        learningObjectiveId: 'reading_detail',
        assessmentRole: 'practice',
        sourceContextSpan: 'Its sign was painted green, and a small copper bell hung above the counter.',
        itemFamilyId: 'family_reading_detail_object',
        contextId: 'lantern_detail_bell_context_1',
        equivalenceGroup: 'equiv_find_stated_thing',
        gremlinId: 'fog-clue',
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['The tea stall stood beside the lantern arch.', 'Its sign was painted green, and a small copper bell hung above the counter.', 'Kai read the sign twice.'], evidenceIndices: [1], scaffoldCandidateIndices: [0, 1, 2] },
        distractorFeedback: {
            'a green paper lantern': { causeTag: 'reading_detail', tip: 'The green thing at the tea stall is the sign, and the paper lantern is Kai’s, from the ink stall. The sentence about the counter names what hung above it.', tipZh: '茶摊上绿色的东西是招牌，纸灯笼是 Kai 在墨水摊做的。写柜台的句子说明了挂在上面的是什么。' },
            'a red ribbon': { causeTag: 'reading_detail', tip: 'The red ribbon is Hana’s wish ribbon, tied to the ribbon bridge, not hung at the tea stall. Go back to the sentence about the counter.', tipZh: '红丝带是 Hana 的心愿丝带，系在丝带桥上，不是挂在茶摊。回到写柜台的那一句。' },
            'a stone gate': { causeTag: 'reading_detail', tip: 'The stone gates are where the market opens, not above a counter. The second sentence names what hung there.', tipZh: '石门是集市开市的地方，不是柜台上方。第二句说明了挂在上面的是什么。' }
        }
    },
    {
        // Irregular past #4 as a Listen First retrieval: hear `came` before reading it.
        id: 'lantern-past-came-listen',
        type: 'grammar',
        question: 'Yesterday evening, the lantern makers ___ (come) to the bridge with armfuls of red ribbon. Which verb completes the sentence?',
        options: ['came', 'comed', 'come', 'comes'],
        correctAnswer: 'came',
        explanation: 'Yesterday evening signals the past. Come is a shape-shifting irregular verb, so its past form is came, never comed.',
        hint: IRREGULAR_PAST_HINT,
        skillTag: 'past_tense:irregular_came',
        questionMode: 'choice',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        sourceContextSpan: 'Yesterday evening, the lantern makers came to the bridge with armfuls of red ribbon.',
        itemFamilyId: 'family_past_irregular_came',
        contextId: 'lantern_past_came_context_1',
        equivalenceGroup: 'equiv_past_irregular_come_came',
        gremlinId: 'clock-thief',
        interactionPayload: { kind: 'listen-first', spokenText: 'Yesterday evening, the lantern makers came to the bridge with armfuls of red ribbon.', transcriptHint: 'Yesterday evening, the lantern makers ___ (come) to the bridge with armfuls of red ribbon.', hideTextByDefault: true },
        distractorFeedback: {
            comed: { causeTag: 'distractor_trap', tip: 'Comed looks logical — you used the -ed rule! But come is a shape-shifter and never takes -ed. Its past form is a whole new word. Whisper it: come, came.', tipZh: 'comed 看起来很合理——你用上了 -ed 规则！但 come 是会变形的动词，从不加 -ed。它的过去式是一个全新的词。轻声读一读：come, came。' },
            come: { causeTag: 'tense_confusion', tip: 'Come is the base form. Yesterday evening is a past-time clue, so the verb must change — and come changes shape instead of adding -ed.', tipZh: 'come 是动词原形。Yesterday evening 是过去时间线索，动词必须变化——come 是变形，而不是加 -ed。' },
            comes: { causeTag: 'tense_confusion', tip: 'Comes is the present habit form for one person (she comes every evening). Yesterday evening points to a finished action, so comes cannot fit.', tipZh: 'comes 是第三人称单数的现在习惯形式（she comes every evening）。Yesterday evening 指向已经结束的动作，所以 comes 不合适。' }
        }
    },
    {
        // Reading inference: coins counted, two put back, the smallest bun chosen.
        id: 'lantern-infer-coins-evidence',
        type: 'reading',
        question: 'Read: "Kai counted his coins at the tea stall. He put two back in his pocket and chose the smallest bun." What can you infer?',
        options: ['Kai wants to save some of his coins.', 'Kai does not like buns.', 'The tea stall is closed.', 'Kai lost his coins.'],
        correctAnswer: 'Kai wants to save some of his coins.',
        explanation: 'Putting two coins back and choosing the smallest bun are clues that Kai wants to save some of his coins.',
        hint: 'Connect the coins he put back and the smallest bun.',
        skillTag: 'reading_inference:saving_coins',
        questionMode: 'choice',
        learningObjectiveId: 'reading_inference',
        assessmentRole: 'practice',
        sourceContextSpan: 'Kai counted his coins at the tea stall. He put two back in his pocket and chose the smallest bun.',
        itemFamilyId: 'family_inference_saving_coins',
        contextId: 'lantern_infer_coins_context_1',
        equivalenceGroup: 'equiv_saving_coins_small_choice',
        gremlinId: 'fog-clue',
        interactionPayload: { kind: 'evidence-highlight', passageSegments: ['Kai counted his coins at the tea stall.', 'He put two back in his pocket and chose the smallest bun.', 'Aunt Mei smiled and added a free cup of tea.'], evidenceIndices: [0, 1], scaffoldCandidateIndices: [0, 1, 2] },
        distractorFeedback: {
            'Kai does not like buns.': { causeTag: 'inference_gap', tip: 'Kai chose a bun, so he does want one. The clues are the coins he put back and the smallest bun: he is being careful with his money.', tipZh: 'Kai 选了一个面包，说明他想要。线索是他放回去的硬币和最小的面包：他在小心花钱。' },
            'The tea stall is closed.': { causeTag: 'inference_gap', tip: 'Kai is standing at the tea stall choosing a bun, so it is open. The clues are about his coins, not the stall.', tipZh: 'Kai 正站在茶摊前挑面包，所以茶摊是开着的。线索关乎他的硬币，而不是茶摊。' },
            'Kai lost his coins.': { causeTag: 'inference_gap', tip: 'Kai counted his coins and put two back in his pocket, so he still has them. The clues point to saving, not losing.', tipZh: 'Kai 数了硬币，还把两枚放回口袋，所以硬币还在。线索指向节省，而不是丢失。' }
        }
    },

    // --- Twin siblings (10–11): out of the default session, each the coached sibling of a builder ---
    {
        // The routine as a Spot & Fix: the Echo-Skip skips the -s. P10 free-production ladder at support level 0.
        id: 'lantern-present-lights-spot-fix',
        type: 'grammar',
        question: 'Every evening, Hana ___ (light) the first lantern on the arch. Choose the correct verb form.',
        options: ['lights', 'light', 'lighted', 'lighting'],
        correctAnswer: 'lights',
        explanation: 'Hana is one person and this is her evening routine, so the verb needs an -s: lights.',
        hint: 'Check who does the action.',
        skillTag: 'present_simple:evening_lighting',
        questionMode: 'typing',
        learningObjectiveId: 'present_simple',
        assessmentRole: 'practice',
        sourceContextSpan: 'Every evening, Hana lights the first lantern on the arch.',
        itemFamilyId: 'family_present_routine_lights',
        contextId: 'lantern_present_lights_context_1',
        equivalenceGroup: 'equiv_present_routine_lights_s',
        gremlinId: 'echo-skip',
        interactionPayload: { kind: 'spot-fix', tokens: ['Every', 'evening', 'Hana', 'light', 'the', 'first', 'lantern', 'on', 'the', 'arch', '.'], bugIndex: 3, correctFix: 'lights', fixOptions: ['lights', 'light', 'lighted', 'lighting'], clueIndex: 1, gremlinId: 'echo-skip', allowFreeInput: true },
        distractorFeedback: {
            light: { causeTag: 'spelling_or_form', tip: 'Light is the base form, used with I/you/we/they. Hana is one person and this is her evening routine, so the verb needs an -s.', tipZh: 'light 是动词原形，和 I/you/we/they 搭配。Hana 是一个人，这是她每天傍晚的习惯，所以动词要加 -s。' },
            lighted: { causeTag: 'tense_confusion', tip: 'Lighted is a past form. Every evening describes a habit that repeats, so it lives in the present.', tipZh: 'lighted 是过去式。Every evening 描述反复发生的习惯，所以用现在时。' },
            lighting: { causeTag: 'spelling_or_form', tip: 'Lighting needs a helper verb: is lighting. The sentence has no is, so the simple present form fits best.', tipZh: 'lighting 需要帮手：is lighting。句子里没有 is，所以用一般现在时最合适。' }
        }
    },
    {
        // The place preposition as a Spot & Fix: the Signpost spun `between` into `on`.
        // No `clueIndex` on purpose: the cue here is the quantity word "two", not a time word, so the
        // Time-Lens strategy must not be offered for this item (a focused test pins that it is not).
        id: 'lantern-prep-between-spot-fix',
        type: 'grammar',
        question: 'The old arch stands ___ two stone gates. Choose the preposition for the place.',
        options: ['between', 'on', 'in', 'under'],
        correctAnswer: 'between',
        explanation: 'Between tells where something is when one thing sits on each side: the arch has a gate on each side.',
        hint: 'Think about two things and the space in the middle.',
        skillTag: 'preposition_place:between',
        questionMode: 'typing',
        learningObjectiveId: 'preposition_place_time',
        assessmentRole: 'practice',
        sourceContextSpan: 'The old arch stands between two stone gates.',
        itemFamilyId: 'family_preposition_place_between',
        contextId: 'lantern_prep_between_context_1',
        equivalenceGroup: 'equiv_between_place',
        gremlinId: 'signpost',
        interactionPayload: { kind: 'spot-fix', tokens: ['The', 'old', 'arch', 'stands', 'on', 'two', 'stone', 'gates', '.'], bugIndex: 4, correctFix: 'between', fixOptions: ['between', 'on', 'in', 'under'], gremlinId: 'signpost' },
        distractorFeedback: {
            on: { causeTag: 'preposition_place_time', tip: 'On is for resting on a surface (on the table). The arch does not sit on top of the gates; it sits in the middle, so between fits.', tipZh: 'on 表示在……上面（on the table）。拱门不在大门上面，而是在中间，所以用 between。' },
            in: { causeTag: 'preposition_place_time', tip: 'In is for being inside something (in the jar). The arch is not inside the gates; it has a gate on each side, so between fits.', tipZh: 'in 表示在……里面（in the jar）。拱门不在大门里面，而是两边各有一座门，所以用 between。' },
            under: { causeTag: 'preposition_place_time', tip: 'Under is for being below something (under the desk). The arch is not beneath the gates; it is in the middle, so between fits.', tipZh: 'under 表示在……下面（under the desk）。拱门不在大门下面，而是在中间，所以用 between。' }
        }
    },

    // --- Reviewed probes (9) and transfer (4): the 13 slots the first three chapters lacked -------
    {
        // Vocabulary day-1 probe: `dim` in a fresh ink-stall context (family + group shared with the Listen First).
        id: 'lantern-vocab-dim-day-1',
        type: 'vocab',
        question: 'Read: "The lamp on the ink stall was dim, so Old Bo held his page close to the flame." What does dim mean here?',
        options: ['not very bright', 'very hot', 'full of ink', 'hard to hold'],
        correctAnswer: 'not very bright',
        explanation: 'Old Bo held his page close to the flame to see it, so dim means not very bright.',
        hint: 'Why did Old Bo hold the page close to the flame?',
        skillTag: 'vocab_context:dim',
        questionMode: 'choice',
        learningObjectiveId: 'vocab_context_meaning',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-1',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'The lamp on the ink stall was dim, so Old Bo held his page close to the flame.',
        itemFamilyId: 'family_vocab_dim_context',
        contextId: 'lantern_vocab_dim_context_2',
        equivalenceGroup: 'equiv_dim_not_very_bright',
        gremlinId: 'word-swap',
        distractorFeedback: {
            'very hot': { causeTag: 'vocab_meaning', tip: 'Hot describes temperature, and a very hot lamp would burn the page. The clue is that Old Bo moved the page closer to see it, so the light was weak.', tipZh: 'hot 描述温度，很烫的灯会把纸烧着。线索是老伯把纸凑近才看得清，说明光很弱。' },
            'full of ink': { causeTag: 'vocab_meaning', tip: 'Ink is what Old Bo writes with, not what a lamp is. The clue is that he held the page close to the flame: the lamp gave little light.', tipZh: 'ink 是老伯写字用的，不是灯的样子。线索是他把纸凑近火焰：灯发出的光很少。' },
            'hard to hold': { causeTag: 'vocab_meaning', tip: 'Hard to hold describes weight or grip, not light. Old Bo held the page closer because the lamp was not giving much light.', tipZh: 'hard to hold 描述重量或握持，不描述光。老伯把纸凑近，是因为灯发出的光不多。' }
        }
    },
    {
        // Pronoun-reference day-1 probe: She for Aunt Mei, in a fresh sentence beside Kai.
        id: 'lantern-pronoun-she-day-1',
        type: 'reading',
        question: 'Read: "Aunt Mei wiped the counter and smiled at Kai. She poured him a cup of warm tea." Who does She refer to?',
        options: ['Aunt Mei', 'Kai', 'the counter', 'the cup of tea'],
        correctAnswer: 'Aunt Mei',
        explanation: 'She points back to Aunt Mei, the person who wiped the counter and poured the tea.',
        hint: 'Look for the person who poured the tea.',
        skillTag: 'pronoun_reference:she',
        questionMode: 'choice',
        learningObjectiveId: 'pronoun_reference',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-1',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'Aunt Mei wiped the counter and smiled at Kai. She poured him a cup of warm tea.',
        itemFamilyId: 'family_pronoun_subject_she',
        contextId: 'lantern_pronoun_she_context_2',
        equivalenceGroup: 'equiv_she_named_person',
        gremlinId: 'mirror-trick',
        distractorFeedback: {
            Kai: { causeTag: 'pronoun_reference', tip: 'Kai is the one who was smiled at and served. She points to the person who poured the tea: Aunt Mei.', tipZh: 'Kai 是被微笑相待、被端茶的人。She 指向倒茶的那个人：梅阿姨。' },
            'the counter': { causeTag: 'pronoun_reference', tip: 'The counter is what was wiped. She replaces the name of a person, and that person is Aunt Mei.', tipZh: '柜台是被擦的东西。She 代替的是人名，这个人就是梅阿姨。' },
            'the cup of tea': { causeTag: 'pronoun_reference', tip: 'The cup of tea cannot pour anything. She is the person who poured it: Aunt Mei.', tipZh: '一杯茶不可能倒出什么。She 是倒茶的那个人：梅阿姨。' }
        }
    },
    {
        // Place-preposition day-1 probe: `between` in a fresh stall context.
        id: 'lantern-prep-between-day-1',
        type: 'grammar',
        question: 'The tea stall stands ___ the lantern arch and the ink stall. Choose the preposition for the place.',
        options: ['between', 'on', 'in', 'under'],
        correctAnswer: 'between',
        explanation: 'The tea stall has the arch on one side and the ink stall on the other, so between fits.',
        hint: 'Think about two things and the space in the middle.',
        skillTag: 'preposition_place:between',
        questionMode: 'choice',
        learningObjectiveId: 'preposition_place_time',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-1',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'The tea stall stands between the lantern arch and the ink stall.',
        itemFamilyId: 'family_preposition_place_between',
        contextId: 'lantern_prep_between_context_3',
        equivalenceGroup: 'equiv_between_place',
        gremlinId: 'signpost',
        distractorFeedback: {
            on: { causeTag: 'preposition_place_time', tip: 'On is for resting on a surface (on the table). The stall is not on top of the arch; it sits in the middle, so between fits.', tipZh: 'on 表示在……上面（on the table）。摊位不在拱门上面，而是在中间，所以用 between。' },
            in: { causeTag: 'preposition_place_time', tip: 'In is for being inside something (in the jar). The stall is not inside the arch; it has one thing on each side, so between fits.', tipZh: 'in 表示在……里面（in the jar）。摊位不在拱门里面，而是两边各有一个东西，所以用 between。' },
            under: { causeTag: 'preposition_place_time', tip: 'Under is for being below something (under the desk). The stall is not beneath the arch; it is in the middle, so between fits.', tipZh: 'under 表示在……下面（under the desk）。摊位不在拱门下面，而是在中间，所以用 between。' }
        }
    },
    {
        // Reading-detail day-1 probe: a stated detail in a fresh context (a flag on the ribbon bridge).
        id: 'lantern-detail-flag-day-1',
        type: 'reading',
        question: 'Read: "The ribbon bridge was tied with nine knots. A blue flag marked the middle of the bridge." What marked the middle of the bridge?',
        options: ['a blue flag', 'a copper bell', 'a green lantern', 'a red ribbon'],
        correctAnswer: 'a blue flag',
        explanation: 'The second sentence directly states that a blue flag marked the middle of the bridge.',
        hint: 'Find the sentence about the middle of the bridge.',
        skillTag: 'reading_detail:object',
        questionMode: 'choice',
        learningObjectiveId: 'reading_detail',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-1',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'A blue flag marked the middle of the bridge.',
        itemFamilyId: 'family_reading_detail_object',
        contextId: 'lantern_detail_flag_context_1',
        equivalenceGroup: 'equiv_find_stated_thing',
        gremlinId: 'fog-clue',
        distractorFeedback: {
            'a copper bell': { causeTag: 'reading_detail', tip: 'The story does not mention a bell here. Go back to the sentence about the middle of the bridge and read what it names.', tipZh: '这里的故事没有提到铃铛。回到写桥中间的那一句，看看它提到的是什么。' },
            'a green lantern': { causeTag: 'reading_detail', tip: 'No green lantern is mentioned in this story. The sentence about the middle of the bridge names something else.', tipZh: '这个故事里没有提到绿色的灯笼。写桥中间的那一句提到的是别的东西。' },
            'a red ribbon': { causeTag: 'reading_detail', tip: 'Ribbons are what the bridge was tied with, not what marked its middle. The second sentence names what marked it.', tipZh: '丝带是用来系桥的，不是标记桥中间的东西。第二句说明了是什么标记了桥中间。' }
        }
    },
    {
        // Inference day-1 probe: the same saving-coins clues with Hana in a fresh context.
        id: 'lantern-infer-coins-day-1',
        type: 'reading',
        question: 'Read: "Hana counted the coins in her purse. She put three back, chose the cheapest ribbon, and paid with the smallest coin." What can you infer?',
        options: ['Hana wants to save some of her coins.', 'Hana does not like ribbons.', 'The ribbon stall is closed.', 'Hana forgot her purse.'],
        correctAnswer: 'Hana wants to save some of her coins.',
        explanation: 'Putting coins back and choosing the cheapest ribbon are clues that Hana wants to save some of her coins.',
        hint: 'Connect the coins she put back and the cheapest ribbon.',
        skillTag: 'reading_inference:saving_coins',
        questionMode: 'choice',
        learningObjectiveId: 'reading_inference',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-1',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'Hana counted the coins in her purse. She put three back, chose the cheapest ribbon, and paid with the smallest coin.',
        itemFamilyId: 'family_inference_saving_coins',
        contextId: 'lantern_infer_coins_context_2',
        equivalenceGroup: 'equiv_saving_coins_small_choice',
        gremlinId: 'fog-clue',
        distractorFeedback: {
            'Hana does not like ribbons.': { causeTag: 'inference_gap', tip: 'Hana chose a ribbon and paid for it, so she does want one. The clues are the coins she put back and the cheapest choice: she is being careful with her money.', tipZh: 'Hana 挑了丝带并付了钱，说明她想要。线索是她放回去的硬币和最便宜的选择：她在小心花钱。' },
            'The ribbon stall is closed.': { causeTag: 'inference_gap', tip: 'Hana chose and paid for a ribbon, so the stall is open. The clues are about her coins, not the stall.', tipZh: 'Hana 挑选并购买了一条丝带，所以丝带摊是开着的。线索关乎她的硬币，而不是摊位。' },
            'Hana forgot her purse.': { causeTag: 'inference_gap', tip: 'Hana counted the coins in her purse and paid with one, so she has it. The clues point to saving, not forgetting.', tipZh: 'Hana 数了钱包里的硬币，还用硬币付了钱，所以钱包在她手里。线索指向节省，而不是忘记。' }
        }
    },
    {
        // Routine day-7 probe: the same target as `lantern-present-lights-spot-fix`, strictly fresh context.
        id: 'lantern-present-lights-day-7',
        type: 'grammar',
        question: 'Every night, Aunt Mei ___ (light) the stove in the tea stall. Choose the correct verb form.',
        options: ['lights', 'light', 'lighted', 'lighting'],
        correctAnswer: 'lights',
        explanation: 'Aunt Mei is one person in a nightly routine, so the verb needs an -s: lights.',
        hint: 'Check who does the action.',
        skillTag: 'present_simple:evening_lighting',
        questionMode: 'choice',
        learningObjectiveId: 'present_simple',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-7',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'Every night, Aunt Mei lights the stove in the tea stall.',
        itemFamilyId: 'family_present_routine_lights',
        contextId: 'lantern_present_lights_context_3',
        equivalenceGroup: 'equiv_present_routine_lights_s',
        gremlinId: 'echo-skip',
        distractorFeedback: {
            light: { causeTag: 'spelling_or_form', tip: 'Light is the base form, used with I/you/we/they. Aunt Mei is one person and this is her nightly routine, so the verb needs an -s.', tipZh: 'light 是动词原形，和 I/you/we/they 搭配。梅阿姨是一个人，这是她每晚的习惯，所以动词要加 -s。' },
            lighted: { causeTag: 'tense_confusion', tip: 'Lighted is a past form. Every night describes a habit that repeats, so it lives in the present.', tipZh: 'lighted 是过去式。Every night 描述反复发生的习惯，所以用现在时。' },
            lighting: { causeTag: 'spelling_or_form', tip: 'Lighting needs a helper verb: is lighting. The sentence has no is, so the simple present form fits best.', tipZh: 'lighting 需要帮手：is lighting。句子里没有 is，所以用一般现在时最合适。' }
        }
    },
    {
        // Vocabulary day-7 probe: `dim` with grey, shadowy stalls as the clue.
        id: 'lantern-vocab-dim-day-7',
        type: 'vocab',
        question: 'Read: "By late evening the lanterns had grown dim, and the stalls looked grey and shadowy." What does dim mean here?',
        options: ['not very bright', 'very crowded', 'painted red', 'quickly made'],
        correctAnswer: 'not very bright',
        explanation: 'The stalls looked grey and shadowy, so dim means not very bright.',
        hint: 'What do grey and shadowy tell you about the light?',
        skillTag: 'vocab_context:dim',
        questionMode: 'choice',
        learningObjectiveId: 'vocab_context_meaning',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-7',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'By late evening the lanterns had grown dim, and the stalls looked grey and shadowy.',
        itemFamilyId: 'family_vocab_dim_context',
        contextId: 'lantern_vocab_dim_context_3',
        equivalenceGroup: 'equiv_dim_not_very_bright',
        gremlinId: 'word-swap',
        distractorFeedback: {
            'very crowded': { causeTag: 'vocab_meaning', tip: 'Crowded describes a place full of people, and the story says the stalls looked grey, not busy. Grey and shadowy are clues about weak light.', tipZh: 'crowded 描述挤满人的地方，故事说摊位看起来灰蒙蒙的，而不是热闹。灰蒙蒙和阴影是光弱的线索。' },
            'painted red': { causeTag: 'vocab_meaning', tip: 'Nothing says the lanterns were painted. Grey and shadowy describe how the light looked, not the colour of the paper.', tipZh: '没有说灯笼被漆过色。灰蒙蒙和阴影描述的是光的样子，不是纸的颜色。' },
            'quickly made': { causeTag: 'vocab_meaning', tip: 'Quickly made describes how something was built, not how it looks. The clues, grey and shadowy, are about the light.', tipZh: 'quickly made 描述东西做得多快，不描述它的样子。线索——灰蒙蒙和阴影——说的是光。' }
        }
    },
    {
        // Reading-detail day-7 probe: a stated detail in a fresh context (a cat on the counter).
        id: 'lantern-detail-cat-day-7',
        type: 'reading',
        question: 'Read: "A white cat slept on the counter of the tea stall. Its whiskers twitched when the copper bell rang." What slept on the counter?',
        options: ['a white cat', 'a paper lantern', 'a green fish', 'the lantern makers'],
        correctAnswer: 'a white cat',
        explanation: 'The first sentence directly states that a white cat slept on the counter.',
        hint: 'Find the sentence about the counter.',
        skillTag: 'reading_detail:object',
        questionMode: 'choice',
        learningObjectiveId: 'reading_detail',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-7',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'A white cat slept on the counter of the tea stall.',
        itemFamilyId: 'family_reading_detail_object',
        contextId: 'lantern_detail_cat_context_1',
        equivalenceGroup: 'equiv_find_stated_thing',
        gremlinId: 'fog-clue',
        distractorFeedback: {
            'a paper lantern': { causeTag: 'reading_detail', tip: 'No paper lantern is mentioned in this story. The sentence about the counter names what slept there.', tipZh: '这个故事里没有提到纸灯笼。写柜台的那一句说明了睡在上面的是什么。' },
            'a green fish': { causeTag: 'reading_detail', tip: 'A fish cannot sleep on a tea-stall counter, and none is mentioned here. Read the first sentence again for what slept there.', tipZh: '鱼不可能睡在茶摊的柜台上，这里也没有提到鱼。再读一遍第一句，看看睡在上面的是什么。' },
            'the lantern makers': { causeTag: 'reading_detail', tip: 'The lantern makers are not in this story. The first sentence names what slept on the counter.', tipZh: '做灯笼的师傅不在这个故事里。第一句说明了睡在柜台上的是什么。' }
        }
    },
    {
        // Inference day-7 probe: enough coins for the gold lantern, the paper one chosen instead.
        id: 'lantern-infer-coins-day-7',
        type: 'reading',
        question: 'Read: "The gold lantern cost ten coins. Kai had twelve, so he bought the paper lantern for four instead." What can you infer?',
        options: ['Kai wants to keep some coins for later.', 'Kai thinks the gold lantern is ugly.', 'Kai has no coins at all.', 'The paper lantern is free.'],
        correctAnswer: 'Kai wants to keep some coins for later.',
        explanation: 'Kai could pay ten coins but chose a lantern for four, which is a clue that he wants to keep some coins for later.',
        hint: 'Compare the coins Kai had with the coins he spent.',
        skillTag: 'reading_inference:saving_coins',
        questionMode: 'choice',
        learningObjectiveId: 'reading_inference',
        assessmentRole: 'delayed-probe',
        probeStage: 'day-7',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'The gold lantern cost ten coins. Kai had twelve, so he bought the paper lantern for four instead.',
        itemFamilyId: 'family_inference_saving_coins',
        contextId: 'lantern_infer_coins_context_3',
        equivalenceGroup: 'equiv_saving_coins_small_choice',
        gremlinId: 'fog-clue',
        distractorFeedback: {
            'Kai thinks the gold lantern is ugly.': { causeTag: 'inference_gap', tip: 'The story never says what Kai thinks of the gold lantern’s looks. The clues are the numbers: he had enough for it but spent less.', tipZh: '故事没有说 Kai 觉得金灯笼不好看。线索是数字：他买得起，却花得更少。' },
            'Kai has no coins at all.': { causeTag: 'inference_gap', tip: 'The story says Kai had twelve coins. The clues point to spending fewer of them, not having none.', tipZh: '故事说 Kai 有十二枚硬币。线索指向少花一些，而不是一枚都没有。' },
            'The paper lantern is free.': { causeTag: 'inference_gap', tip: 'Kai bought the paper lantern for four coins, so it was not free. The clue is that he chose the cheaper one.', tipZh: 'Kai 花四枚硬币买了纸灯笼，所以它不是免费的。线索是他选了更便宜的那个。' }
        }
    },
    {
        // Routine transfer: third-person -s on a fresh weekly verb (hang -> hangs), near transfer.
        id: 'lantern-present-hangs-transfer',
        type: 'grammar',
        question: 'Every Saturday, Aunt Mei ___ (hang) a paper crane above the tea stall. Choose the correct verb form.',
        options: ['hangs', 'hang', 'hung', 'hanging'],
        correctAnswer: 'hangs',
        explanation: 'Aunt Mei is one person in a weekly routine, so the verb needs an -s: hangs.',
        hint: 'Check who does the action.',
        skillTag: 'present_simple:saturday_hanging',
        questionMode: 'choice',
        learningObjectiveId: 'present_simple',
        assessmentRole: 'transfer',
        transferDistance: 'near',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'Every Saturday, Aunt Mei hangs a paper crane above the tea stall.',
        itemFamilyId: 'family_present_routine_hanging',
        contextId: 'lantern_present_hangs_context_1',
        equivalenceGroup: 'equiv_present_routine_hanging_s',
        gremlinId: 'echo-skip',
        distractorFeedback: {
            hang: { causeTag: 'spelling_or_form', tip: 'Hang is the base form, used with I/you/we/they. Aunt Mei is one person and this is her weekly routine, so the verb needs an -s.', tipZh: 'hang 是动词原形，和 I/you/we/they 搭配。梅阿姨是一个人，这是她每周的习惯，所以动词要加 -s。' },
            hung: { causeTag: 'tense_confusion', tip: 'Hung is the past form. Every Saturday describes a habit that repeats, so it lives in the present.', tipZh: 'hung 是过去式。Every Saturday 描述反复发生的习惯，所以用现在时。' },
            hanging: { causeTag: 'spelling_or_form', tip: 'Hanging needs a helper verb: is hanging. The sentence has no is, so the simple present form fits best.', tipZh: 'hanging 需要帮手：is hanging。句子里没有 is，所以用一般现在时最合适。' }
        }
    },
    {
        // Vocabulary transfer: `dim` in a fresh hall-and-candles context (near transfer).
        id: 'lantern-vocab-dim-transfer',
        type: 'vocab',
        question: 'Read: "The hall was dim after the candles burned down, and the singers could hardly read their sheets." What does dim mean here?',
        options: ['not very bright', 'very large', 'full of echoes', 'newly swept'],
        correctAnswer: 'not very bright',
        explanation: 'The singers could hardly read their sheets, so dim means not very bright.',
        hint: 'Why could the singers hardly read their sheets?',
        skillTag: 'vocab_context:dim',
        questionMode: 'choice',
        learningObjectiveId: 'vocab_context_meaning',
        assessmentRole: 'transfer',
        transferDistance: 'near',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'The hall was dim after the candles burned down, and the singers could hardly read their sheets.',
        itemFamilyId: 'family_vocab_dim_transfer',
        contextId: 'lantern_vocab_dim_context_4',
        equivalenceGroup: 'equiv_dim_not_very_bright',
        gremlinId: 'word-swap',
        distractorFeedback: {
            'very large': { causeTag: 'vocab_meaning', tip: 'Large describes size, and a big hall would not stop the singers from reading. The clue is the burned-down candles: there was little light.', tipZh: 'large 描述大小，大厅再大也不会让歌手看不了谱。线索是烧尽的蜡烛：光很少。' },
            'full of echoes': { causeTag: 'vocab_meaning', tip: 'Echoes are sounds, not light. The singers could not read because the candles had burned down.', tipZh: 'echoes 是声音，不是光。歌手看不了谱，是因为蜡烛烧尽了。' },
            'newly swept': { causeTag: 'vocab_meaning', tip: 'Newly swept describes a clean floor, not light. The clue is that the singers could hardly read their sheets.', tipZh: 'newly swept 描述干净的地板，不描述光。线索是歌手几乎看不了谱。' }
        }
    },
    {
        // Pronoun-reference transfer: She for Hana in a fresh celebration context.
        id: 'lantern-pronoun-she-transfer',
        type: 'reading',
        question: 'Read: "The lantern makers cheered when Hana lit the last lantern. She bowed and untied her red ribbon from the bridge." Who does She refer to?',
        options: ['Hana', 'the lantern makers', 'the last lantern', 'the red ribbon'],
        correctAnswer: 'Hana',
        explanation: 'She points back to Hana, the person who lit the last lantern and untied her ribbon.',
        hint: 'Look for the person who lit the last lantern.',
        skillTag: 'pronoun_reference:she',
        questionMode: 'choice',
        learningObjectiveId: 'pronoun_reference',
        assessmentRole: 'transfer',
        transferDistance: 'near',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'The lantern makers cheered when Hana lit the last lantern. She bowed and untied her red ribbon from the bridge.',
        itemFamilyId: 'family_pronoun_subject_she',
        contextId: 'lantern_pronoun_she_context_3',
        equivalenceGroup: 'equiv_she_named_person',
        gremlinId: 'mirror-trick',
        distractorFeedback: {
            'the lantern makers': { causeTag: 'pronoun_reference', tip: 'The lantern makers cheered, but they are more than one person. She is one person, and that person is Hana, who lit the last lantern.', tipZh: '做灯笼的师傅们在欢呼，但他们不止一个人。She 是一个人，这个人就是点亮最后一盏灯笼的 Hana。' },
            'the last lantern': { causeTag: 'pronoun_reference', tip: 'The last lantern is a thing that was lit. She replaces the name of a person: Hana.', tipZh: '最后一盏灯笼是被点亮的东西。She 代替的是人名：Hana。' },
            'the red ribbon': { causeTag: 'pronoun_reference', tip: 'The red ribbon is what was untied. She is the person who untied it: Hana.', tipZh: '红丝带是被解下来的东西。She 是解开它的那个人：Hana。' }
        }
    },
    {
        // Place-preposition transfer: `between` two friends, a fresh context (near transfer).
        id: 'lantern-prep-between-transfer',
        type: 'grammar',
        question: 'Hana stood ___ her two friends and held the green fish lantern high. Choose the preposition for the place.',
        options: ['between', 'on', 'in', 'under'],
        correctAnswer: 'between',
        explanation: 'Hana has one friend on each side, so between fits.',
        hint: 'Think about two things and the space in the middle.',
        skillTag: 'preposition_place:between',
        questionMode: 'choice',
        learningObjectiveId: 'preposition_place_time',
        assessmentRole: 'transfer',
        transferDistance: 'near',
        reviewerStatus: 'system-reviewed',
        supportLevel: 0,
        sourceContextSpan: 'Hana stood between her two friends and held the green fish lantern high.',
        itemFamilyId: 'family_preposition_place_between',
        contextId: 'lantern_prep_between_context_4',
        equivalenceGroup: 'equiv_between_place',
        gremlinId: 'signpost',
        distractorFeedback: {
            on: { causeTag: 'preposition_place_time', tip: 'On is for resting on a surface (on the table). Hana is not on top of her friends; she is in the middle, so between fits.', tipZh: 'on 表示在……上面（on the table）。Hana 不在朋友上面，而是在中间，所以用 between。' },
            in: { causeTag: 'preposition_place_time', tip: 'In is for being inside something (in the jar). Hana is not inside her friends; she has one on each side, so between fits.', tipZh: 'in 表示在……里面（in the jar）。Hana 不在朋友里面，而是两边各有一位，所以用 between。' },
            under: { causeTag: 'preposition_place_time', tip: 'Under is for being below something (under the desk). Hana is not beneath her friends; she is in the middle, so between fits.', tipZh: 'under 表示在……下面（under the desk）。Hana 不在朋友下面，而是在中间，所以用 between。' }
        }
    }
];

const lanternMarketInput: BuildReviewedUnitPackInput = {
    packId: LANTERN_MARKET_PACK_ID,
    title: 'Lantern Market of Irregular Verbs: Shape-Shifters, Routines & Clues',
    titleZh: '不规则动词灯笼集市：变形动词、日常习惯与阅读线索',
    description: 'A synthetic upper-primary unit: light the twilight Lantern Market with Kai and Hana, catch the Clock-Thief disguising shape-shifting verbs (make -> made, write -> wrote, buy -> bought, come -> came), mind the Echo-Skip and the Signpost, read the dim signs with the Fog-Clue, and earn the delayed and transfer stamps that complete every objective offline.',
    gradeBand: 'upper-primary',
    reviewerStatus: 'system-reviewed',
    createdAt: CREATED_AT,
    items: LANTERN_MARKET_ITEMS.map((entry) => ({ ...entry, difficulty: entry.difficulty ?? 'medium' }))
};

export const LANTERN_MARKET_PACK: ReviewedUnitPack = buildReviewedUnitPack(lanternMarketInput);
export const LANTERN_MARKET_PACK_JSON: string = serializeUnitPack(LANTERN_MARKET_PACK);
export const LANTERN_MARKET_PACK_ITEM_COUNT = LANTERN_MARKET_ITEMS.length;

export function lanternMarketMonsters(): UnitPackMonster[] {
    return unitPackToMonsters(LANTERN_MARKET_PACK);
}
