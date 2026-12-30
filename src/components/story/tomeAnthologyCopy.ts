/**
 * Copy for "My Living Tome Anthology" (the whole-book viewer, its desk trigger, and the printable
 * storybook keepsake).
 *
 * One bilingual source for every string the anthology renders, so the trigger, the dialog, and the
 * paper can never drift apart. The anthology is shame-free by construction: no string here may match
 * the reader's `wrong|fail|locked|punish` guard (substrings included), and nothing names a score, a
 * grade, a level, or a student. Only the chrome is translated: the story itself is always English.
 */

export type TomeAnthologyLanguage = 'en' | 'zh';

export interface TomeAnthologyCopy {
    /** Desk trigger: its visible text is its accessible name. */
    trigger: string;
    /** `'{lit} of {total} pages lit'` */
    summaryLit: string;
    /** `'{count} page of your own'` */
    summaryMineOne: string;
    /** `'{count} pages of your own'` */
    summaryMineOther: string;
    /** Dialog title (its accessible name) and the title printed on the keepsake. */
    title: string;
    /** Dialog description: what the anthology is and that it changes nothing. */
    subtitle: string;
    close: string;
    /** The print button. */
    print: string;
    /** `<title>` of the print view. */
    printTitle: string;
    /** Eyebrow above the printed title. */
    printEyebrow: string;
    /** The explicit local-only notice, shown on screen and printed on every keepsake. */
    privacyNotice: string;
    /** Eyebrow above the on-screen book. */
    bookEyebrow: string;
    contentsLabel: string;
    /** `'{lit} of {total} pages lit'` on a chapter heading. */
    chapterProgress: string;
    /** Marks a chapter that carries the learner's own Page 6. */
    chapterMine: string;
    /** `'Page {n}'`. */
    pageLabel: string;
    myPageLabel: string;
    /** Forward-looking, never a rebuke: what is not here yet will come. */
    mistNote: string;
    emptyTitle: string;
    emptyBody: string;
}

export const TOME_ANTHOLOGY_COPY: Readonly<Record<TomeAnthologyLanguage, TomeAnthologyCopy>> = {
    en: {
        trigger: 'My Living Tome Anthology',
        summaryLit: '{lit} of {total} pages lit',
        summaryMineOne: '{count} page of your own',
        summaryMineOther: '{count} pages of your own',
        title: 'My Living Tome Anthology',
        subtitle: 'Every page you have lit, chapter by chapter, with your own Page 6 after each chapter. Reading here is never scored.',
        close: 'Close the anthology',
        print: 'Print My Storybook Keepsake',
        printTitle: 'My Living Tome Anthology · Storybook Keepsake',
        printEyebrow: 'Word Quest · The Infinite Tome',
        privacyNotice: 'Personal local storybook keepsake — no student name, no scores, never uploaded',
        bookEyebrow: 'The Infinite Tome',
        contentsLabel: 'Contents',
        chapterProgress: '{lit} of {total} pages lit',
        chapterMine: 'your Page 6',
        pageLabel: 'Page {n}',
        myPageLabel: 'My Page 6',
        mistNote: 'Pages still under mist will appear here as you light them.',
        emptyTitle: 'Your anthology is waiting for its first page',
        emptyBody: 'Light a page in any chapter, or write a Page 6, and it will appear here.'
    },
    zh: {
        trigger: '我的典籍选集',
        summaryLit: '已点亮 {lit}/{total} 页',
        summaryMineOne: '{count} 页续写',
        summaryMineOther: '{count} 页续写',
        title: '我的典籍选集',
        subtitle: '你点亮的每一页都按章节排好，每章后面是你自己写的第 6 页。这里阅读不计分。',
        close: '合上选集',
        print: '打印我的绘本纪念册',
        printTitle: '我的典籍选集 · 绘本纪念册',
        printEyebrow: 'Word Quest · 无限典籍',
        privacyNotice: '个人本地绘本纪念册——没有学生姓名、没有分数、绝不上传',
        bookEyebrow: '无限典籍',
        contentsLabel: '目录',
        chapterProgress: '已点亮 {lit}/{total} 页',
        chapterMine: '你的第 6 页',
        pageLabel: '第 {n} 页',
        myPageLabel: '我的第 6 页',
        mistNote: '还藏在薄雾里的书页，会在你点亮后出现在这里。',
        emptyTitle: '选集还在等第一页',
        emptyBody: '在任意章节点亮一页，或写下第 6 页，它就会出现在这里。'
    }
};

export function tomeAnthologyCopy(language: TomeAnthologyLanguage): TomeAnthologyCopy {
    return TOME_ANTHOLOGY_COPY[language];
}

/** Fills `{key}` placeholders; an unknown key is left as written so a typo is visible, never silent. */
export function fillAnthologyTemplate(template: string, values: Record<string, string | number>): string {
    return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

/** The one-line honest summary under the trigger and in the dialog header. */
export function tomeAnthologySummary(
    anthology: { totalLitPages: number; totalStoryPages: number; authoredPagesCount: number },
    copy: TomeAnthologyCopy
): string {
    const parts = [fillAnthologyTemplate(copy.summaryLit, { lit: anthology.totalLitPages, total: anthology.totalStoryPages })];
    if (anthology.authoredPagesCount > 0) {
        parts.push(fillAnthologyTemplate(
            anthology.authoredPagesCount === 1 ? copy.summaryMineOne : copy.summaryMineOther,
            { count: anthology.authoredPagesCount }
        ));
    }
    return parts.join(' · ');
}
