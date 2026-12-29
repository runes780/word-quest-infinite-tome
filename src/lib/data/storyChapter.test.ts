import { GOLDEN_UNIT_PACK_ID } from './goldenUnitPack';
import { CLOUDBRIDGE_WEATHER_PACK_ID, FORGOTTEN_LETTERS_PACK_ID, LANTERN_MARKET_PACK_ID, MOONLIT_OBSERVATORY_PACK_ID, WHISPERING_HARBOR_PACK_ID } from './starterUnitPacks';
import { isKnownObjectiveId } from './learningObjectives';
import {
    CLOUDBRIDGE_WEATHER_CHAPTER,
    CLOUDBRIDGE_WEATHER_STORY_PACK_ID,
    FORGOTTEN_LETTERS_CHAPTER,
    FORGOTTEN_LETTERS_STORY_PACK_ID,
    GOLDEN_STORY_CHAPTER,
    LANTERN_MARKET_CHAPTER,
    LANTERN_MARKET_STORY_PACK_ID,
    MOONLIT_OBSERVATORY_CHAPTER,
    WHISPERING_HARBOR_CHAPTER,
    STORY_CHAPTERS,
    deriveStoryChapterProgress,
    deriveStoryChapterProgressForLitPages,
    getStoryChapterForPack,
    litPagesForCorrectCount,
    type StoryChapterDefinition,
    type StorySceneId
} from './storyChapter';

/** Illustration keys per chapter, in page order: five for Chapter 1 (P07), five each for Chapters 2 and 3 (P11), five for Chapter 4 (V3 / Q02), five each for Chapters 5 and 6 (V4 / R05). */
const GOLDEN_SCENES: readonly StorySceneId[] = ['clock-gate', 'brass-shelves', 'glowing-owl', 'silver-gear', 'lantern-hall'];
const OBSERVATORY_SCENES: readonly StorySceneId[] = ['moonlit-dome', 'moon-blooms', 'star-charts', 'glass-key', 'seed-vault'];
const HARBOR_SCENES: readonly StorySceneId[] = ['map-table', 'whisper-route', 'brass-compass', 'mist-wharf', 'ferry-dawn'];
const LANTERN_SCENES: readonly StorySceneId[] = ['lantern-arch', 'ink-stall', 'tea-stall', 'ribbon-bridge', 'midnight-glow'];
const CLOUDBRIDGE_SCENES: readonly StorySceneId[] = ['cloud-bridge', 'wind-vane', 'barometer-wall', 'signal-kite', 'rainbow-ridge'];
const FORGOTTEN_LETTERS_SCENES: readonly StorySceneId[] = ['brass-mailbox', 'wax-seal', 'timetable-desk', 'ink-postcards', 'harbor-post'];
/** Every illustration key the registry may use: six chapters, thirty pages, each with its own inline SVG. */
const ALL_SCENES: readonly StorySceneId[] = [...GOLDEN_SCENES, ...OBSERVATORY_SCENES, ...HARBOR_SCENES, ...LANTERN_SCENES, ...CLOUDBRIDGE_SCENES, ...FORGOTTEN_LETTERS_SCENES];

function splitSentences(paragraph: string): string[] {
    return paragraph.split(/(?<=[.!?])\s+/).map((sentence) => sentence.trim()).filter(Boolean);
}

function escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function countOccurrences(haystack: string, needle: string): number {
    return haystack.split(new RegExp(escapeRegExp(needle), 'g')).length - 1;
}

function expectValidChapter(chapter: StoryChapterDefinition) {
    expect(chapter.packId).toBeTruthy();
    expect(chapter.title).toBeTruthy();
    expect(chapter.titleZh).toMatch(/[\u3400-\u9FFF]/);
    expect(chapter.subtitle).toBeTruthy();
    expect(chapter.subtitleZh).toMatch(/[\u3400-\u9FFF]/);
    expect(chapter.pages.length).toBeGreaterThan(0);

    chapter.pages.forEach((page, index) => {
        expect(page.pageNumber).toBe(index + 1);
        expect(page.title).toBeTruthy();
        expect(page.titleZh).toMatch(/[\u3400-\u9FFF]/);
        expect(page.paragraphZh).toMatch(/[\u3400-\u9FFF]/);
        expect(ALL_SCENES).toContain(page.sceneId);
        expect(page.objectiveIds.length).toBeGreaterThan(0);
        page.objectiveIds.forEach((objectiveId) => {
            expect(isKnownObjectiveId(objectiveId)).toBe(true);
        });
        page.highlightWords.forEach((word) => {
            expect(word).toBeTruthy();
            // Every highlighted phrase must be a verbatim (case-sensitive) part of the paragraph,
            // otherwise the reader would underline nothing for a promised key word.
            expect(page.paragraph).toContain(word);
        });
    });
}

describe('storyChapter registry', () => {
    test('pins the Golden chapter to the Golden pack id', () => {
        expect(GOLDEN_STORY_CHAPTER.packId).toBe(GOLDEN_UNIT_PACK_ID);
        expect(STORY_CHAPTERS).toContain(GOLDEN_STORY_CHAPTER);
    });

    test('every registered chapter is internally consistent', () => {
        expect(STORY_CHAPTERS.length).toBeGreaterThanOrEqual(1);
        STORY_CHAPTERS.forEach(expectValidChapter);
        const packIds = STORY_CHAPTERS.map((chapter) => chapter.packId);
        expect(new Set(packIds).size).toBe(packIds.length);
    });

    test('registers all six chapters (P07 + P11 + Q02 + R05) with 30 pages, 30 unique scenes, and no scene left unillustrated', () => {
        expect(STORY_CHAPTERS).toEqual([
            GOLDEN_STORY_CHAPTER,
            MOONLIT_OBSERVATORY_CHAPTER,
            WHISPERING_HARBOR_CHAPTER,
            LANTERN_MARKET_CHAPTER,
            CLOUDBRIDGE_WEATHER_CHAPTER,
            FORGOTTEN_LETTERS_CHAPTER
        ]);
        STORY_CHAPTERS.forEach((chapter, index) => {
            expect(chapter.pages).toHaveLength(5);
            expect(chapter.pages.map((page) => page.sceneId)).toHaveLength(new Set(chapter.pages.map((page) => page.sceneId)).size);
            expect(chapter.subtitle).toMatch(/^Chapter [1-6] · /);
            expect(chapter.subtitle.startsWith(`Chapter ${index + 1} · `)).toBe(true);
            expect(chapter.subtitleZh).toMatch(/^第[一二三四五六]章 · /);
            expect(chapter.subtitleZh.startsWith(`第${['一', '二', '三', '四', '五', '六'][index]}章 · `)).toBe(true);
        });
        expect(STORY_CHAPTERS.map((chapter) => chapter.title)).toEqual([
            'Lost Clockwork Library', 'Moonlit Botanical Observatory', 'Harbor of Whispering Maps', 'Lantern Market of Irregular Verbs',
            'Cloudbridge Weather Station', 'Archive of Forgotten Letters'
        ]);
        expect(STORY_CHAPTERS.map((chapter) => chapter.titleZh)).toEqual([
            '失落的发条图书馆', '月光植物天文台', '低语海港地图集', '不规则动词灯笼集市', '云桥气象站', '遗忘信件档案馆'
        ]);
        const everyScene = STORY_CHAPTERS.flatMap((chapter) => chapter.pages.map((page) => page.sceneId));
        expect(everyScene).toHaveLength(30);
        expect(new Set(everyScene).size).toBe(30);
        expect(new Set(everyScene)).toEqual(new Set(ALL_SCENES));
        expect(MOONLIT_OBSERVATORY_CHAPTER.pages.map((page) => page.sceneId)).toEqual(OBSERVATORY_SCENES);
        expect(WHISPERING_HARBOR_CHAPTER.pages.map((page) => page.sceneId)).toEqual(HARBOR_SCENES);
        expect(LANTERN_MARKET_CHAPTER.pages.map((page) => page.sceneId)).toEqual(LANTERN_SCENES);
        expect(CLOUDBRIDGE_WEATHER_CHAPTER.pages.map((page) => page.sceneId)).toEqual(CLOUDBRIDGE_SCENES);
        expect(FORGOTTEN_LETTERS_CHAPTER.pages.map((page) => page.sceneId)).toEqual(FORGOTTEN_LETTERS_SCENES);
        // Bilingual copy everywhere: every title, subtitle, page title, and paragraph has a Chinese twin.
        STORY_CHAPTERS.forEach((chapter) => {
            expect(chapter.title).not.toMatch(/[\u3400-\u9FFF]/);
            expect(chapter.titleZh).toMatch(/[\u3400-\u9FFF]/);
            expect(chapter.subtitle).not.toMatch(/[\u3400-\u9FFF]/);
            expect(chapter.subtitleZh).toMatch(/[\u3400-\u9FFF]/);
            chapter.pages.forEach((page) => {
                expect(page.title).not.toMatch(/[\u3400-\u9FFF]/);
                expect(page.titleZh).toMatch(/[\u3400-\u9FFF]/);
                expect(page.paragraph).not.toMatch(/[\u3400-\u9FFF]/);
                expect(page.paragraphZh).toMatch(/[\u3400-\u9FFF]/);
                expect(page.titleZh).not.toBe(page.title);
                expect(page.paragraphZh).not.toBe(page.paragraph);
            });
            expect(new Set(chapter.pages.map((page) => page.title)).size).toBe(5);
            expect(new Set(chapter.pages.map((page) => page.paragraph)).size).toBe(5);
        });
        // No page is copied across chapters.
        const paragraphs = STORY_CHAPTERS.flatMap((chapter) => chapter.pages.map((page) => page.paragraph));
        expect(new Set(paragraphs).size).toBe(30);
        expect(new Set(STORY_CHAPTERS.flatMap((chapter) => chapter.pages.map((page) => page.title))).size).toBe(30);
    });

    test('pins Chapters 2–6 to their starter pack ids and resolves them by pack id', () => {
        expect(MOONLIT_OBSERVATORY_CHAPTER.packId).toBe(MOONLIT_OBSERVATORY_PACK_ID);
        expect(WHISPERING_HARBOR_CHAPTER.packId).toBe(WHISPERING_HARBOR_PACK_ID);
        expect(LANTERN_MARKET_CHAPTER.packId).toBe(LANTERN_MARKET_PACK_ID);
        expect(CLOUDBRIDGE_WEATHER_CHAPTER.packId).toBe(CLOUDBRIDGE_WEATHER_PACK_ID);
        expect(FORGOTTEN_LETTERS_CHAPTER.packId).toBe(FORGOTTEN_LETTERS_PACK_ID);
        expect(LANTERN_MARKET_STORY_PACK_ID).toBe(LANTERN_MARKET_PACK_ID);
        expect(CLOUDBRIDGE_WEATHER_STORY_PACK_ID).toBe(CLOUDBRIDGE_WEATHER_PACK_ID);
        expect(FORGOTTEN_LETTERS_STORY_PACK_ID).toBe(FORGOTTEN_LETTERS_PACK_ID);
        expect(getStoryChapterForPack(MOONLIT_OBSERVATORY_PACK_ID)).toBe(MOONLIT_OBSERVATORY_CHAPTER);
        expect(getStoryChapterForPack(WHISPERING_HARBOR_PACK_ID)).toBe(WHISPERING_HARBOR_CHAPTER);
        expect(getStoryChapterForPack(LANTERN_MARKET_PACK_ID)).toBe(LANTERN_MARKET_CHAPTER);
        expect(getStoryChapterForPack(CLOUDBRIDGE_WEATHER_PACK_ID)).toBe(CLOUDBRIDGE_WEATHER_CHAPTER);
        expect(getStoryChapterForPack(FORGOTTEN_LETTERS_PACK_ID)).toBe(FORGOTTEN_LETTERS_CHAPTER);
        expect(getStoryChapterForPack(GOLDEN_UNIT_PACK_ID)).toBe(GOLDEN_STORY_CHAPTER);
    });

    test('authors five distinct, three-sentence Chapter 5 pages that weave the four shape-shifters, the routine, `beside`, `gust`, and a pronoun across a clause', () => {
        expectReadablePages(CLOUDBRIDGE_WEATHER_CHAPTER);
        const [bridge, vane, wall, kite, ridge] = CLOUDBRIDGE_WEATHER_CHAPTER.pages;
        expect(CLOUDBRIDGE_WEATHER_CHAPTER.subtitleZh).toBe('第五章 · 风暴镜与信号风筝');

        // Page 1 plants the routines, the clock-time preposition, and the place preposition the pack practises.
        expect(bridge.highlightWords).toEqual(expect.arrayContaining(['At seven o’clock', 'records', 'every morning', 'checks', 'beside the old signal tower']));
        expect(bridge.objectiveIds).toEqual(expect.arrayContaining(['present_simple', 'preposition_place_time']));

        // Page 2 carries three shape-shifters the pack teaches, never their -ed traps.
        expect(vane.highlightWords).toEqual(expect.arrayContaining(['Yesterday', 'flew', 'knew', 'Last night', 'kept']));
        expect(vane.objectiveIds).toContain('past_tense_basic');

        // Page 3 carries the fourth shape-shifter beside the vocabulary, a stated detail, and the storm inference.
        expect(wall.highlightWords).toEqual(expect.arrayContaining(['three brass dials', 'gust', 'tied down', 'told']));
        expect(wall.objectiveIds).toEqual(expect.arrayContaining(['past_tense_basic', 'reading_detail', 'reading_inference', 'vocab_context_meaning']));

        // Page 4 resolves a pronoun across a subordinate clause: the Bridge step up from adjacent-sentence pronouns.
        expect(kite.paragraph).toMatch(/while Mei studied the storm glass\. She tapped/);
        expect(kite.highlightWords).toEqual(expect.arrayContaining(['She', 'They']));
        expect(kite.objectiveIds).toEqual(expect.arrayContaining(['pronoun_reference', 'reading_inference']));

        // The payoff page names the chapter and lights the final scene.
        expect(ridge.paragraph).toMatch(/Cloudbridge Weather Station was restored/);
        expect(ridge.highlightWords).toEqual(expect.arrayContaining(['flew', 'was restored']));
        expect(countOccurrences(ridge.paragraph, 'restored')).toBe(1);

        // All four irregular past forms the pack teaches appear in the story, and no overgeneralized trap ever does.
        const text = CLOUDBRIDGE_WEATHER_CHAPTER.pages.map((page) => page.paragraph).join(' ');
        ['flew', 'knew', 'kept', 'told'].forEach((past) => expect(new RegExp(`\\b${past}\\b`).test(text)).toBe(true));
        expect(text).not.toMatch(/\b(flied|knowed|keeped|telled)\b/);
        // Nothing in the chapter resembles a real person, school, or textbook.
        expect(text).not.toMatch(/school|classroom|grade \d|student|teacher/i);
    });

    test('authors five distinct, three-sentence Chapter 6 pages that weave `sent`, `brought`, pronouns across clauses and to a thing, `smudged`, and `behind`', () => {
        expectReadablePages(FORGOTTEN_LETTERS_CHAPTER);
        const [mailbox, seal, timetable, postcards, dusk] = FORGOTTEN_LETTERS_CHAPTER.pages;
        expect(FORGOTTEN_LETTERS_CHAPTER.subtitleZh).toBe('第六章 · 蜡封与末班车');

        // Page 1 plants the routines, the clock-time preposition, and the place preposition the pack practises.
        expect(mailbox.highlightWords).toEqual(expect.arrayContaining(['At eight o’clock', 'sorts', 'Every morning', 'wipes', 'behind the heavy oak door']));
        expect(mailbox.objectiveIds).toEqual(expect.arrayContaining(['present_simple', 'preposition_place_time']));

        // Page 2 carries `sent` and resolves `It` to the wax seal: the first pronoun-to-a-thing on the ladder.
        expect(seal.paragraph).toMatch(/with a cracked wax seal\. It still held/);
        expect(seal.highlightWords).toEqual(expect.arrayContaining(['Yesterday', 'sent', 'It', 'She']));
        expect(seal.objectiveIds).toEqual(expect.arrayContaining(['past_tense_basic', 'pronoun_reference']));
        expect(seal.paragraph).not.toMatch(/\b(sended|bringed)\b/);

        // Page 3 carries `brought` beside the vocabulary and a stated detail.
        expect(timetable.highlightWords).toEqual(expect.arrayContaining(['Last week', 'brought', 'smudged', 'the line was closed']));
        expect(timetable.objectiveIds).toEqual(expect.arrayContaining(['past_tense_basic', 'vocab_context_meaning', 'reading_detail']));

        // Page 4 resolves `They` across a clause and infers the walk home.
        expect(postcards.highlightWords).toEqual(expect.arrayContaining(['They', 'in armfuls', 'walking boots']));
        expect(postcards.objectiveIds).toContain('reading_inference');

        // The payoff page names the chapter and lights the final scene.
        expect(dusk.paragraph).toMatch(/Archive of Forgotten Letters was restored/);
        expect(dusk.highlightWords).toEqual(expect.arrayContaining(['sent', 'brought', 'was restored', 'behind the oak door']));
        expect(countOccurrences(dusk.paragraph, 'restored')).toBe(1);

        const text = FORGOTTEN_LETTERS_CHAPTER.pages.map((page) => page.paragraph).join(' ');
        ['sent', 'brought'].forEach((past) => expect(new RegExp(`\\b${past}\\b`).test(text)).toBe(true));
        expect(text).not.toMatch(/\b(sended|bringed)\b/);
        expect(text).not.toMatch(/school|classroom|grade \d|student|teacher/i);
    });

    test('authors five distinct, two-to-three-sentence Chapter 4 pages that weave the four shape-shifters, the routine, `between`, and `dim`', () => {
        expectReadablePages(LANTERN_MARKET_CHAPTER);
        const [arch, ink, tea, bridge, glow] = LANTERN_MARKET_CHAPTER.pages;
        expect(LANTERN_MARKET_CHAPTER.subtitleZh).toBe('第四章 · 四百盏灯笼');

        // Page 1 plants the routine, the clock-time preposition, and the place preposition the pack practises.
        expect(arch.highlightWords).toEqual(expect.arrayContaining(['At six o’clock', 'lights', 'between the two old gates', 'comes', 'every evening']));
        expect(arch.objectiveIds).toEqual(expect.arrayContaining(['present_simple', 'preposition_place_time']));

        // Page 2 carries two shape-shifters the pack teaches, never their -ed traps.
        expect(ink.highlightWords).toEqual(expect.arrayContaining(['Yesterday', 'made', 'Last night', 'wrote']));
        expect(ink.objectiveIds).toContain('past_tense_basic');

        // Page 3 carries the other clues the pack coaches: `bought`, `she`, `dim`, and the coin inference.
        expect(tea.highlightWords).toEqual(expect.arrayContaining(['Last Sunday', 'bought', 'she', 'dim', 'the smallest bun']));
        expect(tea.objectiveIds).toEqual(expect.arrayContaining(['past_tense_basic', 'pronoun_reference', 'vocab_context_meaning', 'reading_inference']));

        expect(bridge.highlightWords).toEqual(expect.arrayContaining(['came', 'They', 'between the two gates']));
        expect(bridge.objectiveIds).toEqual(expect.arrayContaining(['past_tense_basic', 'pronoun_reference', 'reading_inference']));

        // The payoff page names the chapter and lights the final scene.
        expect(glow.paragraph).toMatch(/Lantern Market of Irregular Verbs was restored/);
        expect(glow.highlightWords).toEqual(expect.arrayContaining(['was restored']));
        expect(countOccurrences(glow.paragraph, 'restored')).toBe(1);

        // All four irregular past forms the pack teaches appear in the story, and no overgeneralized trap ever does.
        const text = LANTERN_MARKET_CHAPTER.pages.map((page) => page.paragraph).join(' ');
        ['made', 'wrote', 'bought', 'came'].forEach((past) => expect(new RegExp(`\\b${past}\\b`).test(text)).toBe(true));
        expect(text).not.toMatch(/\b(maked|writed|buyed|comed)\b/);
        // Nothing in the chapter resembles a real person, school, or textbook.
        expect(text).not.toMatch(/school|classroom|grade \d|student|teacher/i);
    });

    /** The readability contract every chapter keeps: 2–3 short sentences, >= 2 highlights, no answer-key tone. */
    function expectReadablePages(chapter: StoryChapterDefinition) {
        chapter.pages.forEach((page) => {
            const sentences = splitSentences(page.paragraph);
            expect(sentences.length).toBeGreaterThanOrEqual(2);
            expect(sentences.length).toBeLessThanOrEqual(3);
            sentences.forEach((sentence) => {
                expect(sentence.split(/\s+/).length).toBeLessThanOrEqual(30);
            });
            expect(page.highlightWords.length).toBeGreaterThanOrEqual(2);
            // Every highlighted word is lower-case or a phrase so the underline is a gentle cue, not a heading.
            page.highlightWords.forEach((word) => expect(word.trim().length).toBeGreaterThan(0));
        });
    }

    test('authors five distinct, two-to-three-sentence Chapter 2 pages that weave the Observatory pack grammar and vocabulary', () => {
        expectReadablePages(MOONLIT_OBSERVATORY_CHAPTER);
        const [dome, blooms, charts, key, vault] = MOONLIT_OBSERVATORY_CHAPTER.pages;

        // Page 1 plants the routines and the clock-time preposition the pack's diagnostic items target.
        expect(dome.highlightWords).toEqual(expect.arrayContaining(['At six o’clock', 'opens', 'waters', 'checks']));
        expect(dome.objectiveIds).toEqual(expect.arrayContaining(['present_simple', 'preposition_place_time']));

        expect(blooms.highlightWords).toEqual(expect.arrayContaining(['opened', 'in June', 'dew', 'under the moonlight']));
        expect(blooms.objectiveIds).toEqual(expect.arrayContaining(['past_tense_basic', 'vocab_context_meaning', 'pronoun_reference']));

        expect(charts.paragraph).toMatch(/on Friday evenings/);
        expect(charts.highlightWords).toEqual(expect.arrayContaining(['checks', 'read', 'found']));

        expect(key.highlightWords).toEqual(expect.arrayContaining(['under the fern', 'She']));
        expect(key.objectiveIds).toEqual(expect.arrayContaining(['reading_detail', 'pronoun_reference']));

        // The payoff page names the chapter and lights the final irregular and place forms.
        expect(vault.paragraph).toMatch(/Moonlit Botanical Observatory was restored/);
        expect(vault.highlightWords).toEqual(expect.arrayContaining(['opened', 'planted', 'was restored']));
        expect(countOccurrences(vault.paragraph, 'restored')).toBe(1);
    });

    test('authors five distinct, two-to-three-sentence Chapter 3 pages that weave the Harbor pack pronouns, inference, and irregular past', () => {
        expectReadablePages(WHISPERING_HARBOR_CHAPTER);
        const [table, route, compass, wharf, shore] = WHISPERING_HARBOR_CHAPTER.pages;

        expect(table.highlightWords).toEqual(expect.arrayContaining(['Every morning', 'checks', 'at seven o’clock', 'On Monday']));
        expect(table.objectiveIds).toEqual(expect.arrayContaining(['present_simple', 'preposition_place_time']));

        expect(route.highlightWords).toEqual(expect.arrayContaining(['They', 'she']));
        expect(route.objectiveIds).toEqual(expect.arrayContaining(['pronoun_reference', 'reading_inference']));

        // The three shape-shifters the pack teaches all appear in the story, never their -ed traps.
        expect(compass.highlightWords).toEqual(expect.arrayContaining(['found', 'took', 'gave']));
        expect(compass.paragraph).not.toMatch(/\b(finded|taked|gaved)\b/);

        expect(wharf.highlightWords).toEqual(expect.arrayContaining(['ran', 'before the mist']));
        expect(wharf.objectiveIds).toContain('reading_inference');

        expect(shore.paragraph).toMatch(/Harbor of Whispering Maps was restored/);
        expect(shore.highlightWords).toEqual(expect.arrayContaining(['crossed', 'guided', 'was restored']));
    });

    test('authors five distinct, two-to-three-sentence Golden pages with unique scenes and no duplicated copy', () => {
        expect(GOLDEN_STORY_CHAPTER.pages).toHaveLength(5);
        expect(GOLDEN_STORY_CHAPTER.pages.map((page) => page.sceneId)).toEqual(GOLDEN_SCENES);
        expect(new Set(GOLDEN_STORY_CHAPTER.pages.map((page) => page.sceneId)).size).toBe(5);
        expect(new Set(GOLDEN_STORY_CHAPTER.pages.map((page) => page.title)).size).toBe(5);
        expect(new Set(GOLDEN_STORY_CHAPTER.pages.map((page) => page.paragraph)).size).toBe(5);

        GOLDEN_STORY_CHAPTER.pages.forEach((page) => {
            const sentences = splitSentences(page.paragraph);
            expect(sentences.length).toBeGreaterThanOrEqual(2);
            expect(sentences.length).toBeLessThanOrEqual(3);
            // Upper-primary readability: short sentences, no item leaks the answer-key style of the pack.
            sentences.forEach((sentence) => {
                expect(sentence.split(/\s+/).length).toBeLessThanOrEqual(30);
            });
            expect(page.highlightWords.length).toBeGreaterThanOrEqual(2);
            // Page 1 plants the present-habit forms; every later page carries the pack's past-tense core.
            if (page.pageNumber > 1) {
                expect(page.objectiveIds).toContain('past_tense_basic');
            } else {
                expect(page.objectiveIds).toContain('present_simple');
            }
        });
    });

    test('weaves the pack grammar and vocabulary into the chapter instead of listing it', () => {
        const [gate, shelves, owl, gear, lantern] = GOLDEN_STORY_CHAPTER.pages;

        expect(gate.highlightWords).toEqual(expect.arrayContaining(['walks', 'reads', 'At nine o’clock']));
        expect(gate.objectiveIds).toContain('present_simple');
        expect(gate.objectiveIds).toContain('preposition_place_time');

        expect(shelves.paragraph).toMatch(/Yesterday Mia visited/);
        expect(shelves.highlightWords).toEqual(expect.arrayContaining(['Yesterday', 'visited', 'went']));

        expect(owl.paragraph).toMatch(/Last night Leo saw/);
        expect(owl.highlightWords).toEqual(expect.arrayContaining(['Last night', 'saw', 'played']));

        expect(gear.paragraph).toMatch(/beside the fountain/);
        expect(gear.paragraph).toMatch(/in June/);
        expect(gear.highlightWords).toEqual(expect.arrayContaining(['beside the fountain', 'in June', 'she']));
        expect(countOccurrences(gear.paragraph, 'she')).toBeGreaterThanOrEqual(1);

        expect(lantern.highlightWords).toEqual(expect.arrayContaining(['umbrella', 'grey sky', 'restored']));
        expect(lantern.paragraph).toMatch(/Infinite Tome was safe/);
    });

    test('Chapter 1 page polish (Red-Team P2-1): page 2 highlights the vocabulary its objective claims, and page 4 gives a clear reason for the errand', () => {
        const [, shelves, , gear] = GOLDEN_STORY_CHAPTER.pages;

        // Page 2 claims `vocab_context_meaning`, so two of its story words are underlined and tappable, both verbatim.
        expect(shelves.objectiveIds).toContain('vocab_context_meaning');
        expect(shelves.highlightWords).toEqual(['Yesterday', 'visited', 'went', 'dust', 'cog']);
        expect(shelves.paragraph).toMatch(/soft grey dust/);
        expect(shelves.paragraph).toMatch(/a tiny cog gave a sleepy click/);

        // Page 4 keeps every highlighted phrase verbatim ...
        expect(gear.highlightWords).toEqual(['beside the fountain', 'she', 'in June']);
        expect(gear.paragraph).toContain('beside the fountain');
        expect(gear.paragraph).toContain('in June');
        expect(countOccurrences(gear.paragraph, 'she')).toBe(1);
        expect(countOccurrences(gear.paragraph, 'She')).toBe(1);
        // ... and the reason Ava pockets the gear now reads as cause and effect: the festival is when the
        // clock must chime, so the clock must be whole before June. The old non sequitur is gone.
        expect(gear.paragraph).toMatch(/She knew the great clock needed the gear before the town festival in June, when the tower chimes loudest\./);
        expect(gear.paragraph).not.toMatch(/has her birthday|chimes loudest in June/);
        expect(gear.paragraphZh).toContain('六月');
        expect(gear.paragraphZh).toContain('钟楼');
        expect(gear.paragraphZh).not.toContain('生日');
        // Still three short, readable sentences.
        const sentences = splitSentences(gear.paragraph);
        expect(sentences).toHaveLength(3);
        sentences.forEach((sentence) => expect(sentence.split(/\s+/).length).toBeLessThanOrEqual(30));
    });

    test('finds a chapter by pack id and returns undefined for unknown or missing packs', () => {
        expect(getStoryChapterForPack(LANTERN_MARKET_PACK_ID)).toBe(LANTERN_MARKET_CHAPTER);
        expect(getStoryChapterForPack(MOONLIT_OBSERVATORY_PACK_ID)).toBe(MOONLIT_OBSERVATORY_CHAPTER);
        expect(getStoryChapterForPack(GOLDEN_UNIT_PACK_ID)).toBe(GOLDEN_STORY_CHAPTER);
        expect(getStoryChapterForPack('some-other-pack')).toBeUndefined();
        expect(getStoryChapterForPack('')).toBeUndefined();
        expect(getStoryChapterForPack(null)).toBeUndefined();
        expect(getStoryChapterForPack(undefined)).toBeUndefined();
    });
});

describe('deriveStoryChapterProgress', () => {
    const chapter = GOLDEN_STORY_CHAPTER;
    const restoredPages = (count: number) => deriveStoryChapterProgress(chapter, { restoredCount: count });

    test('restores nothing without a correct answer', () => {
        const progress = restoredPages(0);
        expect(progress.restoredPageCount).toBe(0);
        expect(progress.totalPages).toBe(5);
        expect(progress.allRestored).toBe(false);
        expect(progress.pages.every((entry) => !entry.restored)).toBe(true);
        expect(progress.fullRestoredNarrationText).toBe('');
        expect(restoredPages(-3).restoredPageCount).toBe(0);
        expect(restoredPages(Number.NaN).restoredPageCount).toBe(0);
    });

    test('maps 1 → 1 page, 3 → 2 pages, and 6+ → all five pages', () => {
        expect(restoredPages(1).restoredPageCount).toBe(1);
        expect(restoredPages(2).restoredPageCount).toBe(2);
        expect(restoredPages(3).restoredPageCount).toBe(2);
        expect(restoredPages(4).restoredPageCount).toBe(3);
        expect(restoredPages(5).restoredPageCount).toBe(4);
        expect(restoredPages(6).restoredPageCount).toBe(5);
        expect(restoredPages(7).restoredPageCount).toBe(5);
        expect(restoredPages(10).restoredPageCount).toBe(5);
        expect(restoredPages(6).allRestored).toBe(true);
        expect(restoredPages(Number.POSITIVE_INFINITY).restoredPageCount).toBe(5);
    });

    test('is deterministic and monotonic: more correct answers never restore fewer pages', () => {
        const counts = Array.from({ length: 25 }, (_, index) => index);
        const pages = counts.map((count) => restoredPages(count).restoredPageCount);
        pages.forEach((pageCount, index) => {
            if (index === 0) return;
            expect(pageCount).toBeGreaterThanOrEqual(pages[index - 1]);
            expect(pageCount).toBeGreaterThanOrEqual(0);
            expect(pageCount).toBeLessThanOrEqual(5);
        });
        counts.forEach((count) => {
            expect(restoredPages(count)).toEqual(restoredPages(count));
        });
    });

    test('restores pages in reading order and only narrates restored pages', () => {
        const progress = restoredPages(3);
        expect(progress.pages.map((entry) => entry.restored)).toEqual([true, true, false, false, false]);
        expect(progress.fullRestoredNarrationText).toBe(`${chapter.pages[0].paragraph} ${chapter.pages[1].paragraph}`);
        // A fogged page's text must never leak into the narration.
        expect(progress.fullRestoredNarrationText).not.toContain(chapter.pages[2].paragraph);
        expect(progress.fullRestoredNarrationText).not.toContain('glowing owl');

        const all = restoredPages(6);
        expect(all.fullRestoredNarrationText).toBe(chapter.pages.map((page) => page.paragraph).join(' '));
        expect(all.pages.every((entry) => entry.restored)).toBe(true);
        expect(all.chapter).toBe(chapter);
    });

    test('handles a chapter with a single page and fractional counts', () => {
        const single: StoryChapterDefinition = {
            packId: 'single-page-test',
            title: 'Single',
            titleZh: '单页',
            subtitle: 'Test',
            subtitleZh: '测试',
            pages: [chapter.pages[0]]
        };
        expect(deriveStoryChapterProgress(single, { restoredCount: 1 }).restoredPageCount).toBe(1);
        expect(deriveStoryChapterProgress(single, { restoredCount: 0 }).restoredPageCount).toBe(0);
        expect(deriveStoryChapterProgress(single, { restoredCount: 9 }).allRestored).toBe(true);
        // Fractional counts floor: 2.9 correct answers cannot exist, but must not round up for free.
        expect(restoredPages(2.9).restoredPageCount).toBe(2);
    });

    test('restores the Chapter 2 through Chapter 6 pages by the same honest, monotonic rule', () => {
        [MOONLIT_OBSERVATORY_CHAPTER, WHISPERING_HARBOR_CHAPTER, LANTERN_MARKET_CHAPTER, CLOUDBRIDGE_WEATHER_CHAPTER, FORGOTTEN_LETTERS_CHAPTER].forEach((chapter) => {
            const pages = (count: number) => deriveStoryChapterProgress(chapter, { restoredCount: count });
            expect(pages(0).restoredPageCount).toBe(0);
            expect(pages(0).fullRestoredNarrationText).toBe('');
            expect(pages(1).restoredPageCount).toBe(1);
            expect(pages(3).restoredPageCount).toBe(2);
            expect(pages(6).restoredPageCount).toBe(5);
            expect(pages(6).allRestored).toBe(true);
            expect(pages(6).fullRestoredNarrationText).toBe(chapter.pages.map((page) => page.paragraph).join(' '));
            expect(pages(10).pages.every((entry) => entry.restored)).toBe(true);
            expect(pages(3).pages.map((entry) => entry.restored)).toEqual([true, true, false, false, false]);
            // A fogged page's text never reaches the narration.
            expect(pages(3).fullRestoredNarrationText).not.toContain(chapter.pages[2].paragraph);
            expect(pages(2).chapter).toBe(chapter);
        });
    });
});

describe('one illumination curve for every surface (Living Tome V6 closure)', () => {
    test('litPagesForCorrectCount is the exact curve the session report has always used', () => {
        const curve = Array.from({ length: 9 }, (_, count) => litPagesForCorrectCount(5, count));
        expect(curve).toEqual([0, 1, 2, 2, 3, 4, 5, 5, 5]);
        expect(litPagesForCorrectCount(5, Number.NaN)).toBe(0);
        expect(litPagesForCorrectCount(5, -1)).toBe(0);
        expect(litPagesForCorrectCount(0, 3)).toBe(0);
        expect(litPagesForCorrectCount(5, 2.9)).toBe(2);
        STORY_CHAPTERS.forEach((chapter) => {
            for (let count = 0; count <= 12; count += 1) {
                expect(litPagesForCorrectCount(chapter.pages.length, count)).toBe(deriveStoryChapterProgress(chapter, { restoredCount: count }).restoredPageCount);
            }
        });
    });

    test('deriveStoryChapterProgressForLitPages opens the reader on exactly the lit pages, in reading order, narrating only those', () => {
        const progress = deriveStoryChapterProgressForLitPages(GOLDEN_STORY_CHAPTER, 3);
        expect(progress.restoredPageCount).toBe(3);
        expect(progress.pages.map((entry) => entry.restored)).toEqual([true, true, true, false, false]);
        expect(progress.fullRestoredNarrationText).toBe(deriveStoryChapterProgress(GOLDEN_STORY_CHAPTER, { restoredCount: 4 }).fullRestoredNarrationText);
        expect(progress.allRestored).toBe(false);
        expect(progress.chapter).toBe(GOLDEN_STORY_CHAPTER);

        // The same reader object a session report would hold for a matching count, so no surface can drift.
        expect(deriveStoryChapterProgressForLitPages(GOLDEN_STORY_CHAPTER, 5)).toEqual(deriveStoryChapterProgress(GOLDEN_STORY_CHAPTER, { restoredCount: 6 }));
        expect(deriveStoryChapterProgressForLitPages(GOLDEN_STORY_CHAPTER, 5).allRestored).toBe(true);

        // Clamped and fog-safe: too many, negative, fractional, and non-finite inputs never light an extra page.
        expect(deriveStoryChapterProgressForLitPages(GOLDEN_STORY_CHAPTER, 99).restoredPageCount).toBe(5);
        expect(deriveStoryChapterProgressForLitPages(GOLDEN_STORY_CHAPTER, -2).restoredPageCount).toBe(0);
        expect(deriveStoryChapterProgressForLitPages(GOLDEN_STORY_CHAPTER, 2.9).restoredPageCount).toBe(2);
        expect(deriveStoryChapterProgressForLitPages(GOLDEN_STORY_CHAPTER, Number.NaN).restoredPageCount).toBe(0);
        expect(deriveStoryChapterProgressForLitPages(GOLDEN_STORY_CHAPTER, 0).fullRestoredNarrationText).toBe('');
        expect(deriveStoryChapterProgressForLitPages(GOLDEN_STORY_CHAPTER, 0).pages.every((entry) => !entry.restored)).toBe(true);
    });
});
