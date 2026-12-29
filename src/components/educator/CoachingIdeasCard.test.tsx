import { fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CoachingIdeasCard, coachingReasonPhrases } from './CoachingIdeasCard';
import {
    EDUCATOR_COACHING_SCRIPTS,
    getCoachingScript,
    rankCoachingObjectives,
    selectPriorityCoachingScripts,
    type CoachingObjectiveSignal,
    type CoachingPrioritySummary,
    type EducatorCoachingScript
} from '@/lib/data/educatorCoachingScripts';

const NOW = Date.UTC(2026, 2, 29, 12, 0, 0);
const DAY = 24 * 60 * 60 * 1000;

/** One open notebook page and one slip this week on past tense: past_tense_basic is the evidence-backed pick. */
const SUMMARY: CoachingPrioritySummary = {
    mistakes: [{ skillTag: 'past_tense:regular_ed', mentorCauseTag: 'tense_confusion', questionText: 'SYNTHETIC-NOTEBOOK-TEXT' }],
    learningEvents: [
        { eventType: 'answer', learningObjectiveId: 'past_tense_basic', evidenceStrength: 'supported', result: 'wrong', timestamp: NOW - 2 * DAY },
        { eventType: 'answer', learningObjectiveId: 'past_tense_basic', evidenceStrength: 'independent', result: 'correct', timestamp: NOW - 9 * DAY }
    ]
};
const SCRIPTS = selectPriorityCoachingScripts(SUMMARY, 2, NOW);
const SIGNALS = rankCoachingObjectives(SUMMARY, NOW);

const pastTense = () => getCoachingScript('past_tense_basic') as EducatorCoachingScript;
const presentSimple = () => getCoachingScript('present_simple') as EducatorCoachingScript;

beforeEach(() => {
    expect(SCRIPTS.map((script) => script.objectiveId)).toEqual(['past_tense_basic', 'present_simple']);
    expect(SIGNALS.map((signal) => signal.objectiveId)).toEqual(['past_tense_basic']);
});

describe('CoachingIdeasCard', () => {
    test('is calm by default: collapsed, with a one-line summary of what the evidence picked', () => {
        render(<CoachingIdeasCard scripts={SCRIPTS} signals={SIGNALS} />);
        const card = screen.getByTestId('coaching-ideas');
        expect(card).toHaveAccessibleName('2-Minute Home & Classroom Coaching Ideas');
        expect(card).toHaveAttribute('data-expanded', 'false');
        expect(card).toHaveAttribute('data-picked-count', '1');
        expect(screen.getByRole('heading', { level: 2, name: '2-Minute Home & Classroom Coaching Ideas' })).toBeInTheDocument();
        expect(screen.getByText('Short, screen-free things to say and do together, chosen from what came up in recent practice. One clue at a time — never a label.')).toBeInTheDocument();
        // The summary names only the evidence-backed pick; the calm starter waits behind the toggle.
        expect(screen.getByTestId('coaching-ideas-summary')).toHaveTextContent('Chosen from recent practice: Basic Past Tense.');
        expect(screen.getByTestId('coaching-ideas-summary')).not.toHaveTextContent('Present Simple');
        const panel = screen.getByTestId('coaching-ideas-panel');
        expect(panel).not.toBeVisible();
        expect(panel).toHaveAttribute('hidden');
    });

    test('one 44px button named by its visible text opens and closes the ideas (WCAG 2.5.3, 4.1.2)', () => {
        render(<CoachingIdeasCard scripts={SCRIPTS} signals={SIGNALS} />);
        const toggle = screen.getByRole('button', { name: 'Show the 2-minute ideas' });
        expect(toggle).toHaveAttribute('data-testid', 'coaching-ideas-toggle');
        expect(toggle).not.toHaveAttribute('aria-label');
        expect(toggle.className).toContain('min-h-[44px]');
        expect(toggle.className).toContain('focus-visible:ring-2');
        expect(toggle).toHaveAttribute('aria-expanded', 'false');
        const panelId = toggle.getAttribute('aria-controls');
        expect(panelId).toBeTruthy();
        expect(document.getElementById(panelId as string)).toBe(screen.getByTestId('coaching-ideas-panel'));

        fireEvent.click(toggle);
        expect(toggle).toHaveAttribute('aria-expanded', 'true');
        expect(toggle).toHaveAccessibleName('Hide the 2-minute ideas');
        const panel = screen.getByTestId('coaching-ideas-panel');
        expect(panel).toBeVisible();
        expect(panel).not.toHaveAttribute('hidden');
        expect(panel).toHaveAccessibleName('2-minute coaching ideas');
        expect(screen.getByTestId('coaching-ideas')).toHaveAttribute('data-expanded', 'true');

        fireEvent.click(toggle);
        expect(toggle).toHaveAttribute('aria-expanded', 'false');
        expect(screen.getByTestId('coaching-ideas-panel')).not.toBeVisible();
    });

    test('expanded, it shows the 2-minute activity, the steps, the one gentle question and the clue for each script, with its Gremlin', () => {
        render(<CoachingIdeasCard scripts={SCRIPTS} signals={SIGNALS} defaultExpanded />);
        const picked = screen.getByTestId('coaching-script-past_tense_basic');
        expect(picked).toHaveAttribute('data-signal', 'evidence');
        expect(within(picked).getByRole('heading', { level: 3 })).toHaveTextContent('Basic Past Tense · Clock-Thief Gremlin');
        expect(screen.getByTestId('coaching-glyph-past_tense_basic')).toHaveTextContent('-ed');
        expect(screen.getByTestId('coaching-pick-tag-past_tense_basic')).toHaveTextContent('Chosen from practice');
        expect(screen.getByTestId('coaching-reasons-past_tense_basic')).toHaveTextContent('Why this one: 1 notebook page(s) still to revisit · 1 slip(s) in the last 4 weeks (1 this week).');
        expect(picked).toHaveTextContent('Two-Column Yesterday · about 2 minutes');
        expect(picked).toHaveTextContent(pastTense().twoMinuteActivityEn);
        expect(picked).toHaveTextContent(`You need: ${pastTense().materialsEn}`);
        const steps = within(picked).getAllByRole('listitem');
        expect(steps.map((step) => step.textContent)).toEqual([...pastTense().stepsEn]);
        expect(within(picked).getByTestId('coaching-ask-past_tense_basic')).toHaveTextContent('Instead of correcting, ask');
        expect(within(picked).getByTestId('coaching-ask-past_tense_basic')).toHaveTextContent(`“${pastTense().sayThisInsteadEn}”`);
        expect(within(picked).getByTestId('coaching-watch-for-past_tense_basic')).toHaveTextContent(pastTense().watchForEn);

        // The second slot is a calm starter and says so: it is never presented as evidence-based.
        const starter = screen.getByTestId('coaching-script-present_simple');
        expect(starter).toHaveAttribute('data-signal', 'starter');
        expect(screen.getByTestId('coaching-pick-tag-present_simple')).toHaveAttribute('data-pick', 'starter');
        expect(screen.getByTestId('coaching-pick-tag-present_simple')).toHaveTextContent('Calm starter');
        expect(screen.queryByTestId('coaching-reasons-present_simple')).not.toBeInTheDocument();
        expect(within(starter).getByRole('heading', { level: 3 })).toHaveTextContent('Present Simple · Echo-Skip Gremlin');
        expect(starter).toHaveTextContent(presentSimple().sayThisInsteadEn);

        // The honest boundary note closes the panel.
        expect(screen.getByTestId('coaching-ideas-evidence-note')).toHaveTextContent('no AI, and nothing about the learner leaves this device');
        // Question text from the notebook never reaches the card.
        expect(screen.getByTestId('coaching-ideas').textContent).not.toContain('SYNTHETIC-NOTEBOOK-TEXT');
    });

    test('with no signal at all, both ideas are calm starters and the summary says so', () => {
        const empty: CoachingPrioritySummary = {};
        render(<CoachingIdeasCard scripts={selectPriorityCoachingScripts(empty, 2, NOW)} signals={rankCoachingObjectives(empty, NOW)} defaultExpanded />);
        const card = screen.getByTestId('coaching-ideas');
        expect(card).toHaveAttribute('data-picked-count', '0');
        expect(screen.getByTestId('coaching-ideas-summary')).toHaveTextContent('Not much practice recorded yet — these conversation starters work for anyone: Present Simple · Basic Past Tense.');
        screen.getAllByTestId(/^coaching-pick-tag-/).forEach((tag) => {
            expect(tag).toHaveAttribute('data-pick', 'starter');
            expect(tag).toHaveTextContent('Calm starter');
        });
        expect(screen.queryAllByTestId(/^coaching-reasons-/)).toEqual([]);
    });

    test('renders fully in Chinese', () => {
        render(<CoachingIdeasCard language="zh" scripts={SCRIPTS} signals={SIGNALS} defaultExpanded />);
        expect(screen.getByRole('heading', { level: 2, name: '2 分钟家庭与课堂引导建议' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: '收起 2 分钟建议' })).toHaveAttribute('aria-expanded', 'true');
        expect(screen.getByTestId('coaching-ideas-summary')).toHaveTextContent('根据近期练习挑选：基础过去时。');
        const picked = screen.getByTestId('coaching-script-past_tense_basic');
        expect(within(picked).getByRole('heading', { level: 3 })).toHaveTextContent('基础过去时 · 时光偷词怪');
        expect(screen.getByTestId('coaching-pick-tag-past_tense_basic')).toHaveTextContent('来自近期练习');
        expect(screen.getByTestId('coaching-reasons-past_tense_basic')).toHaveTextContent('为什么选它：笔记本里还有 1 页待复习；最近 4 周有 1 次失误（本周 1 次）。');
        expect(picked).toHaveTextContent('昨天两栏表 · 约 2 分钟');
        expect(picked).toHaveTextContent(`需要准备： ${pastTense().materialsZh}`);
        expect(within(picked).getAllByRole('listitem').map((step) => step.textContent)).toEqual([...pastTense().stepsZh]);
        expect(within(picked).getByTestId('coaching-ask-past_tense_basic')).toHaveTextContent('先别急着纠正，试着问');
        expect(within(picked).getByTestId('coaching-ask-past_tense_basic')).toHaveTextContent(`“${pastTense().sayThisInsteadZh}”`);
        expect(screen.getByTestId('coaching-pick-tag-present_simple')).toHaveTextContent('从容入门');
        expect(screen.getByTestId('coaching-ideas-evidence-note')).toHaveTextContent('不经过 AI');
    });

    test('has no input, no label, no name field, and no dark: utility (it lives on the fixed-light island)', () => {
        const { container } = render(<CoachingIdeasCard scripts={EDUCATOR_COACHING_SCRIPTS} signals={SIGNALS} defaultExpanded />);
        const card = screen.getByTestId('coaching-ideas');
        expect(card.querySelectorAll('input, textarea, select, [contenteditable="true"], label')).toHaveLength(0);
        expect(container.querySelectorAll('[class*="dark:"]')).toHaveLength(0);
        expect(card.textContent).not.toMatch(/\{[a-z]+\}/);
    });

    test('an empty script list shows an honest empty line instead of throwing', () => {
        render(<CoachingIdeasCard scripts={[]} signals={[]} defaultExpanded />);
        expect(screen.getByTestId('coaching-ideas-empty')).toHaveTextContent('Not much practice recorded yet');
        expect(screen.queryAllByTestId(/^coaching-script-/)).toEqual([]);
    });

    test('coachingReasonPhrases fills every reason template with the signal counts', () => {
        const signal: CoachingObjectiveSignal = {
            objectiveId: 'past_tense_basic',
            score: 11,
            reasons: ['open-mistakes', 'needs-practice', 'low-accuracy', 'low-independent-accuracy', 'recent-slips'],
            openMistakes: 2,
            recentSlips: 5,
            recentSlipsThisWeek: 4,
            accuracy: 0.5,
            accuracyCorrect: 3,
            accuracyAttempts: 6,
            independentAccuracy: 1 / 3,
            independentCorrect: 1,
            independentAttempts: 3
        };
        expect(coachingReasonPhrases(signal)).toEqual([
            '2 notebook page(s) still to revisit',
            'still being practised',
            '3 of 6 answers correct so far',
            '1 of 3 no-hint answers correct in the last 4 weeks',
            '5 slip(s) in the last 4 weeks (4 this week)'
        ]);
        expect(coachingReasonPhrases(signal, 'zh')).toEqual([
            '笔记本里还有 2 页待复习',
            '仍在练习中',
            '目前答对 3 题，共 6 题',
            '最近 4 周不看提示的作答中，答对 1 题，共 3 题',
            '最近 4 周有 5 次失误（本周 4 次）'
        ]);
    });
});

// ---- Contrast, recomputed from the real Tailwind palette (the dashboard is a fixed light surface) ------------

const theme = readFileSync(join(__dirname, '..', '..', '..', 'node_modules', 'tailwindcss', 'theme.css'), 'utf-8');

/** sRGB channels (0–1) of a Tailwind palette entry: `oklch(L% C H)` or `#rgb` / `#rrggbb`. */
function paletteChannels(name: string): [number, number, number] {
    if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`unexpected palette name ${name}`);
    const declared = theme.match(new RegExp(`--color-${name}:\\s*([^;]+);`));
    if (!declared) throw new Error(`tailwindcss/theme.css has no --color-${name}`);
    const value = declared[1].trim();
    const oklch = value.match(/^oklch\(([\d.]+)%\s+([\d.]+)\s+([\d.]+)\)$/);
    if (oklch) return oklchToSrgb(Number(oklch[1]) / 100, Number(oklch[2]), Number(oklch[3]));
    const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (hex) {
        const digits = hex[1].length === 3 ? hex[1].split('').map((digit) => digit + digit).join('') : hex[1];
        return [0, 2, 4].map((offset) => parseInt(digits.slice(offset, offset + 2), 16) / 255) as [number, number, number];
    }
    throw new Error(`--color-${name} is ${value}; this test reads oklch() and hex entries only`);
}

/** CSS Color 4 oklch → sRGB, each out-of-gamut channel clipped as a browser clips it. */
function oklchToSrgb(lightness: number, chroma: number, hueDegrees: number): [number, number, number] {
    const hue = (hueDegrees * Math.PI) / 180;
    const a = chroma * Math.cos(hue);
    const b = chroma * Math.sin(hue);
    const lRoot = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const mRoot = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const sRoot = (lightness - 0.0894841775 * a - 1.2914855489 * b) ** 3;
    const linear = [
        +4.0767416621 * lRoot - 3.3077115913 * mRoot + 0.2309699292 * sRoot,
        -1.2684380046 * lRoot + 2.6097574011 * mRoot - 0.3413193969 * sRoot,
        -0.0041960863 * lRoot - 0.7034186143 * mRoot + 1.707614701 * sRoot
    ];
    const gamma = (channel: number) => (channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055);
    const clip = (channel: number) => Math.min(1, Math.max(0, channel));
    return linear.map((channel) => gamma(clip(channel))) as [number, number, number];
}

function relativeLuminance([red, green, blue]: [number, number, number]): number {
    const linear = (channel: number) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
}

function contrastRatio(ink: string, surface: string): number {
    const inkLuminance = relativeLuminance(paletteChannels(ink));
    const surfaceLuminance = relativeLuminance(paletteChannels(surface));
    return (Math.max(inkLuminance, surfaceLuminance) + 0.05) / (Math.min(inkLuminance, surfaceLuminance) + 0.05);
}

/** Font-size and family utilities share the `text-` prefix with colour utilities; they are never colours. */
const NOT_A_COLOUR = /^text-(?:xs|sm|base|lg|xl|2xl|3xl|4xl|5xl|6xl|7xl|8xl|9xl|left|center|right|justify|start|end|nowrap|truncate|balance|pretty|sans|serif|mono|\[[\d.]+(?:px|rem|em)\])$/;

/** The palette name of the colour utility an element declares itself, or `undefined`. */
function ownColour(element: Element, prefix: 'bg' | 'text'): string | undefined {
    for (const entry of Array.from(element.classList)) {
        if (!entry.startsWith(`${prefix}-`)) continue;
        if (prefix === 'text' && NOT_A_COLOUR.test(entry)) continue;
        if (entry.includes('/')) throw new Error(`translucent tint "${entry}" is not supported by this check; use a solid surface`);
        return entry.slice(prefix.length + 1);
    }
    return undefined;
}

/** The text colour an element inherits: the nearest `text-<colour>` up the tree. */
function inheritedInk(element: Element): string {
    for (let node: Element | null = element; node; node = node.parentElement) {
        const ink = ownColour(node, 'text');
        if (ink) return ink;
    }
    throw new Error(`no text-<colour> utility above <${element.tagName.toLowerCase()}>`);
}

/** The surface an element sits on: the nearest `bg-<colour>` up the tree, else the white card. */
function inheritedSurface(element: Element): string {
    for (let node: Element | null = element; node; node = node.parentElement) {
        const surface = ownColour(node, 'bg');
        if (surface) return surface;
    }
    return 'white';
}

describe('CoachingIdeasCard ink clears WCAG AA (4.5:1) on the light surfaces it is written on', () => {
    test('every text node in the expanded card, in both languages and for every Gremlin', () => {
        const shortfalls: string[] = [];
        let checked = 0;
        (['en', 'zh'] as const).forEach((language) => {
            const { container, unmount } = render(
                <CoachingIdeasCard language={language} scripts={EDUCATOR_COACHING_SCRIPTS} signals={SIGNALS} defaultExpanded />
            );
            container.querySelectorAll('*').forEach((element) => {
                const hasDirectText = Array.from(element.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim());
                if (!hasDirectText) return;
                checked += 1;
                const ink = inheritedInk(element);
                const surface = inheritedSurface(element);
                const ratio = contrastRatio(ink, surface);
                if (!(ratio >= 4.5)) shortfalls.push(`${language} <${element.tagName.toLowerCase()}> "${(element.textContent ?? '').slice(0, 40)}": ${ink} on ${surface} = ${ratio.toFixed(2)}:1`);
            });
            unmount();
        });
        // The scan really looked at the expanded card: headings, chips, the glyph, steps, the question and the clue.
        expect(checked).toBeGreaterThan(120);
        expect([...new Set(shortfalls)]).toEqual([]);
    });

    test('the palette reader is honest (anchors from the dashboard tone-contrast test)', () => {
        expect(contrastRatio('slate-600', 'white')).toBeGreaterThan(7);
        expect(contrastRatio('slate-600', 'slate-50')).toBeGreaterThan(7);
        expect(contrastRatio('slate-700', 'slate-50')).toBeGreaterThan(7);
        expect(contrastRatio('blue-900', 'blue-50')).toBeGreaterThan(7);
        expect(contrastRatio('blue-950', 'blue-50')).toBeGreaterThan(7);
        expect(contrastRatio('white', 'black')).toBeCloseTo(21, 0);
    });
});
