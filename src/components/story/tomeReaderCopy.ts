/**
 * Copy for the Read My Tome entry points and dialog (Living Tome V6 closure).
 *
 * One bilingual source for the desk's secondary "Read My Tome / 翻阅书页" button (on the Storybook Shelf
 * and the Continue card) and the reader dialog itself, so the three can never drift apart. Every string
 * is shame-free: no word here (or in the dialog chrome) may match the reader's `wrong|fail|locked|punish`
 * guard, which also rules out substrings such as "unlocked".
 */

export type TomeReaderLanguage = 'en' | 'zh';

export interface TomeReaderCopy {
    /** Secondary action beside the primary chapter play / continue button. */
    readAction: string;
    /** The same action where space is tight. */
    readActionShort: string;
    /** Dialog title (its accessible name). */
    title: string;
    /** Dialog description: what the reader is and that it changes nothing. */
    subtitle: string;
    close: string;
}

export const TOME_READER_COPY: Readonly<Record<TomeReaderLanguage, TomeReaderCopy>> = {
    en: {
        readAction: 'Read My Tome',
        readActionShort: 'Read',
        title: 'Read My Tome',
        subtitle: 'The pages you have lit so far, with your own Page 6 below them. Reading here is never scored.',
        close: 'Close the reader'
    },
    zh: {
        readAction: '翻阅书页',
        readActionShort: '翻阅',
        title: '翻阅我的典籍',
        subtitle: '这里是你已点亮的书页，下面是你的第 6 页。阅读不会被计分。',
        close: '合上书页'
    }
};

export function tomeReaderCopy(language: TomeReaderLanguage): TomeReaderCopy {
    return TOME_READER_COPY[language];
}
