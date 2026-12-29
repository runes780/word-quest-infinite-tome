import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { STORY_CHAPTERS } from './storyChapter';
import { buildHighlightPattern, splitStorySentences } from './storyReadAlong';
import {
    STORY_WORD_GLOSSARY,
    lookupStoryWordNote,
    normalizeStoryWordKey,
    storyWordPartOfSpeechZh,
    type StoryWordNote,
    type StoryWordPartOfSpeech
} from './storyWordGlossary';

/** Copy that blames or punishes the learner never belongs in a word note. */
const SHAME_FREE = /wrong|fail|locked|punish/i;
/** Every text field of a note. */
const TEXT_FIELDS: ReadonlyArray<keyof StoryWordNote> = ['term', 'meaningEn', 'meaningZh', 'grammarTipEn', 'grammarTipZh'];
/** Every tag the type allows; a new one must also get a Chinese label (asserted below). */
const EVERY_TAG: readonly StoryWordPartOfSpeech[] = [
    'verb · past', 'verb · 3rd-person -s', 'pronoun', 'preposition · time', 'preposition · place',
    'time phrase', 'clue phrase', 'noun', 'adjective', 'vocabulary'
];

/** Every `highlightWords` entry of all 30 pages, in reading order, with its page. */
function allHighlightEntries(): Array<{ chapter: number; page: number; word: string }> {
    return STORY_CHAPTERS.flatMap((chapter, chapterIndex) =>
        chapter.pages.flatMap((page) => page.highlightWords.map((word) => ({ chapter: chapterIndex + 1, page: page.pageNumber, word })))
    );
}

/** Every highlighted fragment the reader actually renders as a `<mark>`, with the casing of the story text. */
function allRenderedMarks(): Array<{ chapter: number; page: number; text: string; authored: readonly string[] }> {
    return STORY_CHAPTERS.flatMap((chapter, chapterIndex) =>
        chapter.pages.flatMap((page) => {
            const pattern = buildHighlightPattern(page.highlightWords);
            if (!pattern) return [];
            return splitStorySentences(page.paragraph).flatMap((sentence) =>
                sentence.split(pattern).filter((_part, index) => index % 2 === 1).map((text) => ({
                    chapter: chapterIndex + 1,
                    page: page.pageNumber,
                    text,
                    authored: page.highlightWords
                }))
            );
        })
    );
}

describe('Story Word Glossary · 100% offline coverage of every highlighted story word', () => {
    test('has exactly the 30 pages, 137 highlight entries and 102 unique terms the six chapters define', () => {
        expect(STORY_CHAPTERS).toHaveLength(6);
        expect(STORY_CHAPTERS.flatMap((chapter) => chapter.pages)).toHaveLength(30);
        const entries = allHighlightEntries();
        expect(entries).toHaveLength(137);
        const unique = new Set(entries.map((entry) => normalizeStoryWordKey(entry.word)));
        expect(unique.size).toBe(102);
        // One note per unique term, and no note without a term.
        expect(Object.keys(STORY_WORD_GLOSSARY)).toHaveLength(102);
        expect([...Object.keys(STORY_WORD_GLOSSARY)].sort()).toEqual([...unique].sort());
    });

    test('Chapter 1 page 2 (Red-Team P2-1): the page that claims the vocabulary objective highlights its two story words, and both resolve', () => {
        const shelves = STORY_CHAPTERS[0].pages[1];
        expect(shelves.title).toBe('The Brass Shelves');
        expect(shelves.objectiveIds).toContain('vocab_context_meaning');
        expect(shelves.highlightWords).toEqual(['Yesterday', 'visited', 'went', 'dust', 'cog']);
        // Both words are verbatim in the paragraph, so the reader underlines them and the tap opens a note.
        expect(shelves.paragraph).toContain('grey dust');
        expect(shelves.paragraph).toContain('tiny cog');
        const dust = lookupStoryWordNote('dust');
        const cog = lookupStoryWordNote('cog');
        expect(dust).toEqual(expect.objectContaining({ term: 'dust', partOfSpeech: 'noun' }));
        expect(cog).toEqual(expect.objectContaining({ term: 'cog', partOfSpeech: 'noun' }));
        // Rendered in the sentence's own casing, both marks still find their note.
        const pattern = buildHighlightPattern(shelves.highlightWords) as RegExp;
        const marks = splitStorySentences(shelves.paragraph).flatMap((sentence) => sentence.split(pattern).filter((_part, index) => index % 2 === 1));
        expect(marks).toEqual(expect.arrayContaining(['Yesterday', 'visited', 'went', 'dust', 'cog']));
        marks.forEach((mark) => expect(lookupStoryWordNote(mark)).toBeDefined());
    });

    test('resolves every highlightWords entry on every page of every chapter to a note (100% coverage)', () => {
        const missing = allHighlightEntries()
            .map(({ chapter, page, word }) => ({ chapter, page, word, note: lookupStoryWordNote(word) }))
            .filter((entry) => !entry.note)
            .map(({ chapter, page, word }) => `Chapter ${chapter} page ${page}: "${word}"`);
        expect({ uncoveredCount: missing.length, missing }).toEqual({ uncoveredCount: 0, missing: [] });

        STORY_CHAPTERS.forEach((chapter) => {
            chapter.pages.forEach((page) => {
                page.highlightWords.forEach((word) => {
                    const note = lookupStoryWordNote(word) as StoryWordNote;
                    // The note speaks and displays the canonical form of exactly the word that was tapped.
                    expect(normalizeStoryWordKey(note.term)).toBe(normalizeStoryWordKey(word));
                });
            });
        });
    });

    test('resolves every rendered mark variant too (She / she, It / it, Every morning / every morning)', () => {
        const marks = allRenderedMarks();
        // More marks than highlight entries: some words occur more than once, in different casings.
        expect(marks.length).toBeGreaterThan(137);
        const rendered = marks.map((mark) => mark.text);
        expect(rendered).toContain('She');
        expect(rendered).toContain('she');
        expect(rendered).toContain('It');
        expect(rendered).toContain('it');
        expect(rendered).toContain('Every morning');
        expect(rendered).toContain('every morning');
        expect(rendered).toContain('At seven o’clock');
        expect(rendered).toContain('at seven o’clock');

        marks.forEach(({ chapter, page, text, authored }) => {
            const note = lookupStoryWordNote(text);
            expect({ where: `Chapter ${chapter} page ${page} "${text}"`, note }).toMatchObject({ note: expect.any(Object) });
            // Whatever its casing in the sentence, the mark opens the note of the word its page highlights.
            const authoredKeys = authored.map((word) => normalizeStoryWordKey(word));
            expect(authoredKeys).toContain(normalizeStoryWordKey((note as StoryWordNote).term));
        });
    });

    test('gives every note complete bilingual fields that are shame-free and in the right language', () => {
        const violations: string[] = [];
        Object.entries(STORY_WORD_GLOSSARY).forEach(([key, note]) => {
            // The registry key is the normalised term, so the lookup and the display can never drift.
            if (normalizeStoryWordKey(note.term) !== key) violations.push(`${key}: the key is not the normalised term`);
            if (!EVERY_TAG.includes(note.partOfSpeech)) violations.push(`${key}: unknown tag "${note.partOfSpeech}"`);
            if (!/[\u3400-\u9FFF]/.test(storyWordPartOfSpeechZh(note.partOfSpeech))) violations.push(`${key}: tag has no Chinese label`);
            for (const field of TEXT_FIELDS) {
                const value = note[field] as string;
                if (!value || value !== value.trim()) violations.push(`${key}.${field}: empty or untrimmed`);
                if (SHAME_FREE.test(value)) violations.push(`${key}.${field}: shaming copy "${value}"`);
            }
            // The English lines stay English (readable by an English voice); the Chinese lines stay Chinese
            // for the peek. Each meaning and hook is a real sentence, not a stub.
            if (!/^[A-Za-z][A-Za-z’' .-]*[A-Za-z.]$/.test(note.term) || !/[A-Za-z]{2}/.test(note.term)) violations.push(`${key}.term: not an English word or phrase`);
            if (!/[\u3400-\u9FFF]/.test(note.meaningZh)) violations.push(`${key}.meaningZh: no Chinese`);
            if (!/[\u3400-\u9FFF]/.test(note.grammarTipZh)) violations.push(`${key}.grammarTipZh: no Chinese`);
            if (/[\u3400-\u9FFF]/.test(note.meaningEn)) violations.push(`${key}.meaningEn: contains Chinese`);
            if (/[\u3400-\u9FFF]/.test(note.grammarTipEn)) violations.push(`${key}.grammarTipEn: contains Chinese`);
            // Each meaning and hook stays to about one calm line on a phone.
            if (note.meaningEn.length > 160) violations.push(`${key}.meaningEn: longer than one calm line (${note.meaningEn.length})`);
            if (note.grammarTipEn.length > 160) violations.push(`${key}.grammarTipEn: longer than one calm line (${note.grammarTipEn.length})`);
            if (note.grammarTipZh.length > 80) violations.push(`${key}.grammarTipZh: longer than one calm line (${note.grammarTipZh.length})`);
        });
        expect(violations).toEqual([]);
    });

    test('labels every part-of-speech tag in Chinese', () => {
        EVERY_TAG.forEach((tag) => expect(storyWordPartOfSpeechZh(tag)).toMatch(/[\u3400-\u9FFF]/));
        const used = new Set(Object.values(STORY_WORD_GLOSSARY).map((note) => note.partOfSpeech));
        expect([...used].sort()).toEqual([...EVERY_TAG].sort());
    });

    test('looks words up case-insensitively and apostrophe-normalised, with trimmed, single-spaced keys', () => {
        const canonical = lookupStoryWordNote('at nine o’clock');
        expect(canonical?.term).toBe('at nine o’clock');
        expect(lookupStoryWordNote('At nine o’clock')).toBe(canonical);
        expect(lookupStoryWordNote("AT NINE O'CLOCK")).toBe(canonical);
        expect(lookupStoryWordNote('  at   nine   o’clock  ')).toBe(canonical);
        expect(lookupStoryWordNote('“At nine o’clock,”')).toBe(canonical);
        expect(lookupStoryWordNote('at nine ｏ’clock')).toBe(canonical);

        expect(lookupStoryWordNote('She')?.term).toBe('she');
        expect(lookupStoryWordNote('SHE')).toBe(lookupStoryWordNote('she'));
        expect(lookupStoryWordNote('in Kai’s pocket')).toBe(lookupStoryWordNote("in Kai's pocket"));
        expect(lookupStoryWordNote('ｉｎ Ｋａｉ’ｓ ｐｏｃｋｅｔ')?.term).toBe('in Kai’s pocket');
        expect(lookupStoryWordNote('Last Night')?.term).toBe('last night');
        expect(lookupStoryWordNote('WAS RESTORED')).toBe(lookupStoryWordNote('was restored'));
    });

    test('is pure: normalisation is a total, idempotent function on any string', () => {
        const normalize = normalizeStoryWordKey;
        expect(normalize('  ')).toBe('');
        expect(normalize('…')).toBe('');
        expect(normalize('Hello,   World! ')).toBe('hello, world');
        expect(normalize(normalize('At  Six O’Clock'))).toBe(normalize('At  Six O’Clock'));
        expect(normalize('ｗａｌｋｓ')).toBe('walks');
        // Internal apostrophes and punctuation survive; only the edges are trimmed.
        expect(normalize("'walks'")).toBe('walks');
        expect(normalize('(in June.)')).toBe('in june');
    });

    test('returns undefined for unknown, empty, punctuation-only and prototype-named words', () => {
        expect(lookupStoryWordNote('wibble')).toBeUndefined();
        expect(lookupStoryWordNote('')).toBeUndefined();
        expect(lookupStoryWordNote('   ')).toBeUndefined();
        expect(lookupStoryWordNote('…?!')).toBeUndefined();
        expect(lookupStoryWordNote('constructor')).toBeUndefined();
        expect(lookupStoryWordNote('toString')).toBeUndefined();
        expect(lookupStoryWordNote('__proto__')).toBeUndefined();
        expect(lookupStoryWordNote('hasOwnProperty')).toBeUndefined();
    });

    test('is a leaf module with no runtime dependency of any kind', () => {
        const source = readFileSync(join(__dirname, 'storyWordGlossary.ts'), 'utf8');
        expect(source).not.toMatch(/^\s*import\b/m);
        expect(source).not.toMatch(/\brequire\(/);
        expect(source).not.toMatch(/\bfrom\s+['"]/);
        // No storage, speech, network, or AI surface: the notes are static reviewed text.
        expect(source).not.toMatch(/\b(localStorage|indexedDB|fetch\(|speechSynthesis|XMLHttpRequest|navigator\.)\b/);
    });
});
