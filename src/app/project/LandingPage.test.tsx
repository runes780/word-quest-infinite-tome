import { fireEvent, render, screen, within } from '@testing-library/react';
import fs from 'fs';
import path from 'path';
import { LandingPage } from './LandingPage';
import { landingCopy } from './landingI18n';
import type { Language } from '@/store/settingsStore';

// ---------------------------------------------------------------------------
// Mocks
// ---------------------------------------------------------------------------
const mockStore: { language: Language; setLanguage: jest.Mock } = {
    language: 'en',
    setLanguage: jest.fn(),
};
let mockReduceMotion = false;

jest.mock('@/store/settingsStore', () => ({
    useSettingsStore: (selector: (state: typeof mockStore) => unknown) => selector(mockStore),
}));

jest.mock('next/image', () => ({
    __esModule: true,
    default: ({ src, alt }: { src: string; alt: string }) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={alt} />
    ),
}));

jest.mock('framer-motion', () => ({
    ...jest.requireActual('framer-motion'),
    useReducedMotion: jest.fn(() => mockReduceMotion),
}));

// framer-motion's `whileInView` needs an IntersectionObserver. The stub never
// reports anything as intersecting, so motion wrappers stay at their
// `initial` (opacity: 0) state — exactly what lets the reduced-motion test
// tell "motion applied" and "rendered instantly" apart.
class IntersectionObserverStub {
    observe = jest.fn();
    unobserve = jest.fn();
    disconnect = jest.fn();
    takeRecords = () => [];
    root = null;
    rootMargin = '';
    thresholds = [];
}
Object.defineProperty(window, 'IntersectionObserver', {
    writable: true,
    configurable: true,
    value: IntersectionObserverStub,
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const PROJECT_DIR = __dirname;
const REPO_ROOT = path.resolve(PROJECT_DIR, '..', '..', '..');

function readProjectSource(file: string): string {
    return fs.readFileSync(path.join(PROJECT_DIR, file), 'utf8');
}

function renderLanding(language: Language) {
    mockStore.language = language;
    const result = render(<LandingPage />);
    return { ...result, text: result.container.textContent ?? '' };
}

/** Flattens a copy tree into a sorted list of `path:type` leaves. */
function shapeOf(value: unknown, prefix = ''): string[] {
    if (typeof value === 'string') return [`${prefix}:string`];
    if (Array.isArray(value)) return value.flatMap((entry, i) => shapeOf(entry, `${prefix}[${i}]`));
    if (value && typeof value === 'object') {
        return Object.keys(value)
            .sort()
            .flatMap((key) => shapeOf((value as Record<string, unknown>)[key], `${prefix}.${key}`));
    }
    return [`${prefix}:${typeof value}`];
}

function collectStrings(value: unknown, out: string[] = []): string[] {
    if (typeof value === 'string') out.push(value);
    else if (Array.isArray(value)) value.forEach((entry) => collectStrings(entry, out));
    else if (value && typeof value === 'object') Object.values(value).forEach((entry) => collectStrings(entry, out));
    return out;
}

const CANONICAL_RECEIPT_KEYS = [
    'format',
    'version',
    'dateBucket',
    'packId',
    'totalAttempts',
    'hintUsedCount',
    'objectives',
    'causeTagCounts',
];

const STALE_PATTERN = /60-second|60 seconds|60 秒|60s\b|timed challenge|计时挑战|限时挑战|\b60\b/;

beforeEach(() => {
    mockStore.language = 'en';
    mockStore.setLanguage.mockClear();
    mockReduceMotion = false;
});

// ---------------------------------------------------------------------------
// Rendering — both languages
// ---------------------------------------------------------------------------
describe('LandingPage rendering', () => {
    test('renders cleanly in English with every image alt present and every image file real', () => {
        const { container, text } = renderLanding('en');

        expect(screen.getByRole('heading', { level: 1, name: 'Word Quest: Infinite Tome' })).toBeInTheDocument();
        expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(14);
        expect(text).not.toMatch(/undefined/);
        expect(text).not.toMatch(/\[object Object\]/);
        expect(text).not.toMatch(/\bNaN\b/);

        const images = Array.from(container.querySelectorAll('img'));
        expect(images.length).toBeGreaterThan(0);
        for (const img of images) {
            const src = img.getAttribute('src') ?? '';
            // Jest 30 `expect` takes one argument, so context rides inside the value.
            expect({ src, alt: (img.getAttribute('alt') ?? '').trim() !== '' }).toEqual({ src, alt: true });
            expect({ src, onDisk: fs.existsSync(path.join(REPO_ROOT, 'public', src)) }).toEqual({ src, onDisk: true });
            expect(src).toMatch(/^\/wordquest\/[a-z0-9-]+\.png$/);
        }
    });

    test('renders cleanly in Chinese and the language toggle writes to the store', () => {
        const { container, text } = renderLanding('zh');

        expect(screen.getByRole('heading', { level: 1, name: 'Word Quest: Infinite Tome' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 2, name: '四种真实的语言机制' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: '首页' })).toBeInTheDocument();
        expect(text).not.toMatch(/undefined/);

        // The toggles' accessible names lead with the visible shorthand (WCAG 2.5.3), so match the action suffix.
        fireEvent.click(screen.getByRole('button', { name: /Switch landing page to English$/ }));
        expect(mockStore.setLanguage).toHaveBeenCalledWith('en');

        fireEvent.click(screen.getByRole('button', { name: /Switch landing page to Chinese$/ }));
        expect(mockStore.setLanguage).toHaveBeenCalledWith('zh');

        // No English-only body copy leaks into the Chinese page.
        const englishOnly = container.textContent ?? '';
        for (const leaked of ['Four Authentic Language Mechanics', 'Tools That Teach How to Think', 'Current Status and Limitations']) {
            expect(englishOnly).not.toContain(leaked);
        }
    });

    test('keeps every navigation anchor and adds the new V3 section anchors', () => {
        renderLanding('en');
        for (const id of ['hero', 'problem', 'solution', 'learning-loop', 'preview', 'evidence', 'responsible-ai', 'status', 'feedback']) {
            expect({ id, present: document.getElementById(id) !== null }).toEqual({ id, present: true });
        }
        for (const id of ['strategy-pouch', 'gremlins', 'storybook']) {
            expect({ id, present: document.getElementById(id) !== null }).toEqual({ id, present: true });
        }
    });
});

// ---------------------------------------------------------------------------
// EN / ZH parity
// ---------------------------------------------------------------------------
describe('landingI18n EN/ZH parity', () => {
    test('has an identical key shape and identical array lengths in both languages', () => {
        expect(shapeOf(landingCopy.zh)).toEqual(shapeOf(landingCopy.en));
    });

    test('contains only non-empty strings — no undefined, null, or blank leaves', () => {
        for (const language of ['en', 'zh'] as const) {
            const strings = collectStrings(landingCopy[language]);
            expect(strings.length).toBeGreaterThan(100);
            for (const value of strings) {
                expect({ language, value, blank: value.trim() === '' }).toEqual({ language, value, blank: false });
                expect(`${language}: ${value}`).not.toMatch(/undefined|null/);
            }
        }
    });

    test('lists exactly the 8 allowlisted receipt keys in both languages — never 9', () => {
        for (const language of ['en', 'zh'] as const) {
            expect(landingCopy[language].evidence.receiptKeys).toEqual(CANONICAL_RECEIPT_KEYS);
            expect(landingCopy[language].evidence.receiptKeys).toHaveLength(8);
        }
        expect(landingCopy.en.evidence.receiptLabel).toMatch(/8 keys/);
        expect(landingCopy.en.evidence.receiptLabel).toMatch(/never 9/);
        expect(landingCopy.zh.evidence.receiptLabel).toMatch(/8 个字段/);
        expect(landingCopy.zh.evidence.receiptLabel).toMatch(/第 9 个/);
    });
});

// ---------------------------------------------------------------------------
// Accurate V3 copy
// ---------------------------------------------------------------------------
describe('accurate V3 copy', () => {
    test('English page names the six chapters on two tracks, the content counts, the four mechanics, the Strategy Pouch, the six Gremlins, Memory Echo, the untimed Daily Warm-Up, the 8-key receipt, and the research boundary', () => {
        const { container, text } = renderLanding('en');

        // 6 illustrated storybook chapters: four Foundations, two Bridge (V4 / R05)
        for (const chapter of ['Lost Clockwork Library', 'Moonlit Botanical Observatory', 'Harbor of Whispering Maps', 'Lantern Market of Irregular Verbs', 'Cloudbridge Weather Station', 'Archive of Forgotten Letters']) {
            expect(text).toContain(chapter);
        }
        expect(text).toMatch(/Bridge/);
        // 124 reviewed items, 30 illustrated pages, 28 / 28 slots
        expect(text).toMatch(/124/);
        expect(text).toMatch(/30/);
        expect(text).toContain('illustrated story pages');
        expect(text).toContain('28 / 28');
        // 4 mechanics
        for (const mechanic of ['Evidence Highlight', 'Spot & Fix', 'Sentence Builder', 'Listen First']) {
            expect(text).toContain(mechanic);
        }
        // Strategy Pouch + Twin Verification Check
        for (const tool of ['Time Lens', 'Subject Link', 'Eliminate One Trap', 'Echo Read', 'Strategy Pouch', 'Twin Verification Check']) {
            expect(text).toContain(tool);
        }
        expect(text).toMatch(/supported evidence, never independent/);
        // Lumi + 6 Gremlins + Casebook
        for (const gremlin of ['Clock-Thief', 'Echo-Skip', 'Signpost', 'Mirror-Trick', 'Fog-Clue', 'Word-Swap']) {
            expect(text).toContain(gremlin);
        }
        expect(text).toMatch(/Six Named Misconceptions|six Misconception Gremlins/);
        expect(text).toContain('Lumi the Tome Sprite');
        expect(text).toContain('Gremlin Casebook');
        expect(text).toContain('Counter-Attack Practice');
        // Memory Echo, untimed Daily Warm-Up, Read-Along
        expect(text).toContain('Memory Echo');
        expect(text).toContain('Daily Warm-Up');
        expect(text).toMatch(/untimed Daily Warm-Up/);
        expect(text).toContain('0.75× Slow Story');
        expect(text).toContain('Read-Along');
        // Educator Studio, matrix, worksheet, receipts
        expect(text).toContain('Educator Pack Studio');
        expect(text).toContain('answer-leak blocking');
        expect(text).toContain('.wqpack.json v1');
        expect(text).toContain('7-Objective Readiness Matrix');
        expect(text).toContain('Printable Classroom Worksheet');
        expect(text).toContain('Teacher Answer Key that is off by default');
        expect(text).toContain('Class Heatmap');
        expect(text).toMatch(/strict 8-key allowlist/);
        const receiptList = screen.getByRole('list', { name: /exactly these 8 keys/ });
        for (const key of CANONICAL_RECEIPT_KEYS) {
            expect(within(receiptList).getByText(key)).toBeInTheDocument();
            expect(container.querySelector(`code.break-all`)).toBeInTheDocument();
        }
        // Honest research boundary
        expect(text).toContain('500-seed simulations');
        expect(text).toMatch(/do not measure real-student learning gains/);
        expect(text).toMatch(/do not claim measured real-student learning gains/);
        expect(text).toMatch(/ethics-reviewed \(IRB\) classroom pilot/);
        expect(text).toMatch(/still await educator approval/);
    });

    test('Chinese page carries the same V3 facts in Chinese', () => {
        const { text } = renderLanding('zh');

        for (const chapter of ['失落的发条图书馆', '月光植物天文台', '低语海港地图集', '不规则动词灯笼集市', '云桥气象站', '遗忘信件档案馆']) {
            expect(text).toContain(chapter);
        }
        expect(text).toContain('初中衔接');
        expect(text).toMatch(/124/);
        expect(text).toContain('28 / 28');
        for (const mechanic of ['寻证高亮', '排雷修复', '语块组句', '听音先行']) {
            expect(text).toContain(mechanic);
        }
        for (const tool of ['时间放大镜', '主语连线器', '排雷透镜', '语感朗读器', '策略工具包', '规则复核']) {
            expect(text).toContain(tool);
        }
        for (const gremlin of ['时光偷词怪', '漏音小淘气', '迷路路标怪', '影子指代怪', '迷雾线索怪', '换词恶作剧怪']) {
            expect(text).toContain(gremlin);
        }
        expect(text).toContain('书灵 Lumi');
        expect(text).toContain('捣蛋鬼档案');
        expect(text).toContain('反击练习');
        expect(text).toContain('记忆回声');
        expect(text).toContain('每日热身');
        expect(text).toMatch(/不限时的每日热身/);
        expect(text).toContain('0.75× 慢速故事');
        expect(text).toContain('逐句跟读');
        expect(text).toContain('造包工坊');
        expect(text).toContain('就绪矩阵');
        expect(text).toContain('可打印课堂练习单');
        expect(text).toContain('教师答案页默认关闭');
        expect(text).toContain('班级热力图');
        expect(text).toMatch(/8 个字段/);
        expect(text).toContain('500 次种子仿真');
        expect(text).toMatch(/并不测量真实学生的学习收益/);
        expect(text).toMatch(/并不声称测得真实学生的学习收益/);
    });

    test('advertises V4/V5 classroom ecosystem, open standard CLI, CSV/Anki interop, and Evaluator Sandbox deep-link in both languages', () => {
        const en = renderLanding('en');
        const sandboxLinkEn = screen.getByRole('link', { name: /Try Evaluator Sandbox/ });
        expect(sandboxLinkEn).toHaveAttribute('href', '/demo?sandbox=open');
        for (const phrase of [
            'Offline-first PWA',
            '#wqpack=',
            'six anonymous shared-tablet seats',
            'Educator Sign-Off Queue',
            'Passage-to-Pack Drafter',
            'Family Learning Note',
            'IRB-ready anonymous cohort',
            'CSV & Anki TSV',
            'validate:pack',
            'audit:budgets',
            'Interactive Synthetic Evaluator Sandbox'
        ]) {
            expect(en.text).toContain(phrase);
        }
        en.unmount();

        const zh = renderLanding('zh');
        const sandboxLinkZh = screen.getByRole('link', { name: /体验合成评测沙箱/ });
        expect(sandboxLinkZh).toHaveAttribute('href', '/demo?sandbox=open');
        for (const phrase of [
            '离线优先 PWA',
            '#wqpack=',
            '匿名共用平板席位',
            '逐题教师签核队列',
            '文本转题草稿助手',
            '家庭学习单',
            'IRB 合规匿名队列',
            'CSV / Anki TSV',
            'validate:pack',
            'audit:budgets',
            '交互式合成评测沙箱'
        ]) {
            expect(zh.text).toContain(phrase);
        }
    });
});

// ---------------------------------------------------------------------------
// Stale claims
// ---------------------------------------------------------------------------
describe('stale pre-V3 claims are absent', () => {
    test('no 60-second / timed-challenge claim appears in either copy tree or on the rendered page', () => {
        for (const language of ['en', 'zh'] as const) {
            expect(JSON.stringify(landingCopy[language])).not.toMatch(STALE_PATTERN);
            const { text } = renderLanding(language);
            expect(text).not.toMatch(STALE_PATTERN);
        }
    });

    test('the Daily Warm-Up is described as untimed in both languages', () => {
        expect(landingCopy.en.storybook.memoryEcho.body).toMatch(/no countdown|no timer/);
        expect(landingCopy.zh.storybook.memoryEcho.body).toMatch(/没有倒计时|没有计时器/);
    });
});

// ---------------------------------------------------------------------------
// WCAG AA contrast & 44px targets
// ---------------------------------------------------------------------------
describe('WCAG AA contrast and touch targets', () => {
    const SOURCES = ['sections.tsx', 'components.tsx'];

    test('no low-contrast text-slate-400 or text-slate-500 classes remain', () => {
        const offenders = SOURCES.flatMap((file) =>
            readProjectSource(file)
                .split('\n')
                .map((line, i) => ({ file, line: i + 1, text: line.trim() }))
                .filter(({ text }) => /text-slate-400|text-slate-500\b/.test(text)),
        );
        expect(offenders).toEqual([]);
    });

    test('the main, nav, and footer are fixed-light islands (data-light-surface) with no dark: utility (R08)', () => {
        // With the class-based `dark` variant in place, a `dark:` utility would now follow the app theme.
        // This page is intentionally light in both themes, so its surfaces opt out of that variant.
        const { container } = renderLanding('en');

        for (const tag of ['main', 'nav', 'footer']) {
            const surface = container.querySelector(tag);
            expect(surface).not.toBeNull();
            expect(surface).toHaveAttribute('data-light-surface', 'true');
        }
        expect([...container.querySelectorAll('[class*="dark:"]')]).toEqual([]);
        // The hardcoded slate palette is what keeps the page AA in both themes; it must stay.
        expect(container.querySelector('main')?.className).toContain('bg-white');
        expect(container.querySelector('main')?.className).toContain('text-slate-900');
    });

    test('every link and button is at least 44px tall and shows a focus-visible ring', () => {
        const { container } = renderLanding('en');
        const interactive = Array.from(container.querySelectorAll<HTMLElement>('a, button'));
        expect(interactive.length).toBeGreaterThan(10);
        const labelled = interactive.map((el) => ({
            tag: el.tagName,
            label: (el.textContent ?? el.getAttribute('aria-label') ?? '').trim(),
            className: typeof el.className === 'string' ? el.className : el.className.baseVal,
        }));
        const missingHeight = labelled.filter((el) => !el.className.includes('min-h-[44px]')).map((el) => `${el.tag} "${el.label}"`);
        const missingRing = labelled
            .filter((el) => !el.className.includes('focus-visible:ring-2') || !el.className.includes('focus-visible:outline-none'))
            .map((el) => `${el.tag} "${el.label}"`);
        expect(missingHeight).toEqual([]);
        expect(missingRing).toEqual([]);
    });

    test('reduced motion renders every reveal wrapper instantly with no opacity:0 initial state', () => {
        const countHiddenByMotion = (root: HTMLElement) =>
            Array.from(root.querySelectorAll<HTMLElement>('*')).filter((el) => parseFloat(el.style.opacity) === 0).length;

        const withMotion = renderLanding('en');
        expect(countHiddenByMotion(withMotion.container)).toBeGreaterThan(0);
        withMotion.unmount();

        mockReduceMotion = true;
        const reduced = renderLanding('en');
        expect(countHiddenByMotion(reduced.container)).toBe(0);
        expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
        reduced.unmount();
    });

    test('long identifiers are breakable and grid/flex children can shrink (375px overflow guard)', () => {
        const { container } = renderLanding('en');
        const codes = Array.from(container.querySelectorAll('code'));
        expect(codes).toHaveLength(8);
        for (const code of codes) expect(code.className).toContain('break-all');

        const sections = readProjectSource('sections.tsx');
        const components = readProjectSource('components.tsx');
        expect(sections).toContain('min-w-0');
        expect(sections).toContain('break-words');
        expect(components).toContain('min-w-0');
        // The dark-band body text is slate-300 (13.59:1 on slate-950); the tech-stack note no longer uses slate-500 (4.24:1).
        expect(sections).toMatch(/const TEXT_SECONDARY_DARK = 'text-slate-300'/);
    });

    test('every section whose reveals slide in from the side clips its own overflow (390px horizontal-overflow guard)', () => {
        // Pedagogy V3 (Q10 follow-up, found by the V3 browser spec): a `ScrollReveal direction="left"` sits at
        // `translateX(+24px)` with `opacity: 0` until it scrolls into view. Inside a `px-4` section that is
        // 8px past a 390px viewport, and while it is still off-screen the page scrolls sideways. The
        // sections that use the slide already pair it with `overflow-x-hidden`; `#strategy-pouch` had missed it.
        const source = readProjectSource('sections.tsx');
        const blocks = source.split(/(?=<section\s+id=")/).filter((block) => block.startsWith('<section id="'));
        expect(blocks.length).toBeGreaterThanOrEqual(10);
        const sliding: string[] = [];
        for (const block of blocks) {
            const id = block.match(/^<section id="([^"]+)"/)?.[1] ?? '(unknown)';
            const openingTag = block.slice(0, block.indexOf('>') + 1);
            const reveals = block.match(/<ScrollReveal[\s\S]*?>/g) ?? [];
            const slidesSideways = reveals.some((tag) => /direction=(?:"(?:left|right)"|\{[^}]*'(?:left|right)'[^}]*\})/.test(tag));
            if (!slidesSideways) continue;
            sliding.push(id);
            // The id rides inside the compared value so a failure names the section (jest-dom's expect takes one argument).
            expect([id, openingTag.includes('overflow-x-hidden')]).toEqual([id, true]);
        }
        // The guard is real: the four sections that slide from the side are exactly the ones checked above.
        expect(sliding.sort()).toEqual(['evidence', 'learning-loop', 'solution', 'strategy-pouch']);
    });

    test('every list has only <li> element children in both motion modes (axe list / listitem guard)', () => {
        // Pedagogy V3 (Q10 follow-up, found by the V3 browser spec): a reveal wrapper between a <ul> and its
        // <li> is invalid HTML in either motion mode (the reduced-motion wrapper is a <div> too), and axe's
        // serious `list` / `listitem` rules strip the list semantics from screen readers.
        const listOffenders = (root: HTMLElement) =>
            Array.from(root.querySelectorAll('ul, ol'))
                .filter((list) => Array.from(list.children).some((child) => child.tagName !== 'LI'))
                .map((list) => `${list.tagName} class="${list.className}"`);

        const withMotion = renderLanding('en');
        expect(withMotion.container.querySelectorAll('li').length).toBeGreaterThan(6);
        expect(listOffenders(withMotion.container)).toEqual([]);
        withMotion.unmount();

        mockReduceMotion = true;
        const reduced = renderLanding('en');
        expect(listOffenders(reduced.container)).toEqual([]);
        reduced.unmount();
    });
});
