import { STORY_CHAPTERS, type StoryChapterDefinition, type StoryChapterPage } from './storyChapter';
import { STORY_READ_SPEEDS, buildHighlightPattern, escapeRegExp, splitStorySentences } from './storyReadAlong';

/** Every sentence must be a trimmed, non-empty run of words ending in terminal punctuation, and together they are the paragraph again. */
function expectCleanSentences(sentences: string[], paragraph: string): void {
    expect(sentences.length).toBeGreaterThanOrEqual(1);
    sentences.forEach((sentence) => {
        expect(sentence).toMatch(/\S/);
        expect(sentence).toBe(sentence.trim());
        expect(sentence).toMatch(/[.!?]["'”’)\]]*$/);
    });
    // Joined with single spaces, the sentences are the paragraph again: no word dropped, none duplicated.
    expect(sentences.join(' ')).toBe(paragraph.trim().split(/\s+/).join(' '));
    expect(sentences.flatMap((sentence) => sentence.split(/\s+/))).toEqual(paragraph.trim().split(/\s+/));
}

describe('splitStorySentences', () => {
    test('splits on periods and keeps the terminal punctuation attached to its sentence', () => {
        expect(splitStorySentences('The sun climbs. Mia walks. The gate is stuck.')).toEqual([
            'The sun climbs.',
            'Mia walks.',
            'The gate is stuck.'
        ]);
    });

    test('splits on question and exclamation marks', () => {
        expect(splitStorySentences('Where is the key? There! Found it.')).toEqual(['Where is the key?', 'There!', 'Found it.']);
    });

    test('keeps closing quotes and brackets with the sentence they end (." ?" !") and splits cleanly after them', () => {
        expect(splitStorySentences('He said "Run!" Then he left.')).toEqual(['He said "Run!"', 'Then he left.']);
        // The one known limit: a quoted question followed by a capitalised name splits after the quote.
        expect(splitStorySentences('“Is it here?” Ava nodded. “Yes.”')).toEqual(['“Is it here?”', 'Ava nodded.', '“Yes.”']);
        expect(splitStorySentences('“It belongs to the tower.” Ava smiled.')).toEqual(['“It belongs to the tower.”', 'Ava smiled.']);
        expect(splitStorySentences('He whispered ‘go.’ She smiled.’')).toEqual(['He whispered ‘go.’', 'She smiled.’']);
        expect(splitStorySentences('(The End.)')).toEqual(['(The End.)']);
    });

    test('keeps a quoted question or exclamation with its lowercase reporting clause', () => {
        expect(splitStorySentences('“Where?” she asked. He pointed.')).toEqual(['“Where?” she asked.', 'He pointed.']);
        expect(splitStorySentences('“Stop!” shouted the sailor. They stopped.')).toEqual(['“Stop!” shouted the sailor.', 'They stopped.']);
    });

    test('returns a single sentence whole and trims surrounding whitespace', () => {
        expect(splitStorySentences('Only one sentence here.')).toEqual(['Only one sentence here.']);
        expect(splitStorySentences('  Only one sentence here.  ')).toEqual(['Only one sentence here.']);
        expect(splitStorySentences('\nOnly one sentence here.\t')).toEqual(['Only one sentence here.']);
        expect(splitStorySentences('No full stop here')).toEqual(['No full stop here']);
    });

    test('returns nothing for empty or whitespace-only input instead of an empty fragment', () => {
        expect(splitStorySentences('')).toEqual([]);
        expect(splitStorySentences('   ')).toEqual([]);
        expect(splitStorySentences('\n\t ')).toEqual([]);
    });

    test('never leaves an empty fragment between sentences, even with odd spacing', () => {
        const sentences = splitStorySentences('First.   Second.     Third.  ');
        expect(sentences).toEqual(['First.', 'Second.', 'Third.']);
        expectCleanSentences(sentences, 'First.   Second.     Third.  ');
    });

    test('never cuts a sentence at an abbreviation, a decimal point, or an ellipsis', () => {
        expect(splitStorySentences('Old Mr. Bo smiled. Then he left.')).toEqual(['Old Mr. Bo smiled.', 'Then he left.']);
        expect(splitStorySentences('Mrs. Lee and Dr. Finn arrived. It was 3.5 miles.')).toEqual([
            'Mrs. Lee and Dr. Finn arrived.',
            'It was 3.5 miles.'
        ]);
        expect(splitStorySentences('Kai left at 5 p.m. and walked home.')).toEqual(['Kai left at 5 p.m. and walked home.']);
        // Lowercase text after an ellipsis or abbreviation continues the sentence.
        expect(splitStorySentences('Wait... then he left.')).toEqual(['Wait... then he left.']);
        expect(splitStorySentences('She packed e.g. a map. It helped.')).toEqual(['She packed e.g. a map.', 'It helped.']);
        expect(splitStorySentences('Wait... Then he left.')).toEqual(['Wait...', 'Then he left.']);
    });

    test('keeps trailing text without punctuation as its own last sentence', () => {
        expect(splitStorySentences('He left. Then silence')).toEqual(['He left.', 'Then silence']);
    });

    test('reconstructs a tricky mixed paragraph word for word', () => {
        const paragraph = '“Where?” she asked. Old Mr. Bo smiled at 3.5 past… no, at 3.5 o’clock. He said "Run!" Then he left.';
        expect(splitStorySentences(paragraph)).toEqual([
            '“Where?” she asked.',
            'Old Mr. Bo smiled at 3.5 past… no, at 3.5 o’clock.',
            'He said "Run!"',
            'Then he left.'
        ]);
        expectCleanSentences(splitStorySentences(paragraph), paragraph);
    });
});

describe('STORY_READ_SPEEDS', () => {
    test('offers the normal pace and one calm Slow Story pace', () => {
        expect(STORY_READ_SPEEDS).toEqual({ normal: 1, slow: 0.75 });
        expect(Object.keys(STORY_READ_SPEEDS)).toEqual(['normal', 'slow']);
    });
});

describe('buildHighlightPattern', () => {
    test('matches the longest phrase first, on word boundaries, case-insensitively', () => {
        const pattern = buildHighlightPattern(['she', 'beside the fountain', 'the']);
        expect(pattern).toBeInstanceOf(RegExp);
        expect('Ava sat beside the fountain.'.split(pattern as RegExp)).toEqual(['Ava sat ', 'beside the fountain', '.']);
        // "she" is bounded, so it never underlines the "she" inside "shelves".
        expect('the shelves'.match(pattern as RegExp)).toEqual(['the']);
        expect('She knew.'.match(pattern as RegExp)).toEqual(['She']);
    });

    test('returns null when there is nothing to underline', () => {
        expect(buildHighlightPattern([])).toBeNull();
        expect(buildHighlightPattern(['', '   '])).toBeNull();
    });

    test('escapes regular-expression metacharacters inside a phrase', () => {
        expect(escapeRegExp('three.o’clock (past) [one]')).toBe('three\\.o’clock \\(past\\) \\[one\\]');
        const pattern = buildHighlightPattern(['three.o’clock']) as RegExp;
        expect('at three.o’clock.'.split(pattern)).toEqual(['at ', 'three.o’clock', '.']);
        expect('at threeXo’clock.'.split(pattern)).toEqual(['at threeXo’clock.']);
    });
});

describe('every story page splits cleanly for Read-Along', () => {
    const pages: Array<{ chapter: StoryChapterDefinition; page: StoryChapterPage }> = STORY_CHAPTERS.flatMap((chapter) =>
        chapter.pages.map((page) => ({ chapter, page }))
    );
    const table = pages.map(({ chapter, page }) => [`${chapter.packId} · page ${page.pageNumber}`, page] as const);

    test('covers all 6 chapters (Foundations and Bridge) and all 30 pages', () => {
        expect(STORY_CHAPTERS).toHaveLength(6);
        expect(pages).toHaveLength(30);
    });

    test.each(table)('%s', (_label, page) => {
        const sentences = splitStorySentences(page.paragraph);
        expectCleanSentences(sentences, page.paragraph);
        // Authored single-spaced prose, so the reconstruction is exact, character for character.
        expect(sentences.join(' ')).toBe(page.paragraph);
        // Each page is "two or three sentences", so there is always more than one sentence to highlight.
        expect(sentences.length).toBeGreaterThanOrEqual(2);
        // No sentence starts or ends inside a word, and the first words survive in order.
        expect(sentences[0]).toBe(page.paragraph.trim().slice(0, sentences[0].length));
    });

    test.each(table)('%s · underlining each sentence equals underlining the whole paragraph', (_label, page) => {
        const pattern = buildHighlightPattern(page.highlightWords);
        expect(pattern).not.toBeNull();
        const whole = page.paragraph.split(pattern as RegExp).filter((_part, index) => index % 2 === 1);
        const perSentence = splitStorySentences(page.paragraph).flatMap((sentence) => sentence.split(pattern as RegExp).filter((_part, index) => index % 2 === 1));
        expect(perSentence).toEqual(whole);
        expect(whole.length).toBeGreaterThan(0);
    });
});
