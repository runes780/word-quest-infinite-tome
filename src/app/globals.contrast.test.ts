import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * WCAG 2.1 AA contrast guard for the theme tokens in `globals.css` (Pedagogy V2 / P08).
 *
 * The legacy contrast debt this task paid off was a token problem: `--muted-foreground` was
 * too faint on the light surfaces it is used on (helper text on white cards and on the
 * `bg-secondary` practice-plan chips). axe can only see what a page happens to render, so
 * this test pins the token arithmetic itself: every `text-muted-foreground` surface pair
 * that the home, battle, and dashboard screens rely on must stay at or above 4.5:1.
 */

interface Rgb { r: number; g: number; b: number }

/** `hsl(215 19% 35%)` -> `[215, 19, 35]` */
function parseHsl(value: string): [number, number, number] {
    const match = value.trim().match(/^([\d.]+)\s+([\d.]+)%\s+([\d.]+)%$/);
    if (!match) throw new Error(`Unsupported colour format: "${value}" (expected "H S% L%")`);
    return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function hslToRgb([h, s, l]: [number, number, number]): Rgb {
    const sat = s / 100;
    const light = l / 100;
    const chroma = (1 - Math.abs(2 * light - 1)) * sat;
    const huePrime = h / 60;
    const x = chroma * (1 - Math.abs((huePrime % 2) - 1));
    const m = light - chroma / 2;
    const [r1, g1, b1] = huePrime < 1 ? [chroma, x, 0]
        : huePrime < 2 ? [x, chroma, 0]
            : huePrime < 3 ? [0, chroma, x]
                : huePrime < 4 ? [0, x, chroma]
                    : huePrime < 5 ? [x, 0, chroma]
                        : [chroma, 0, x];
    return {
        r: Math.round((r1 + m) * 255),
        g: Math.round((g1 + m) * 255),
        b: Math.round((b1 + m) * 255)
    };
}

function relativeLuminance({ r, g, b }: Rgb): number {
    const channel = (value: number) => {
        const srgb = value / 255;
        return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG 2.1 contrast ratio (1..21). */
export function contrastRatio(a: string, b: string): number {
    const la = relativeLuminance(hslToRgb(parseHsl(a)));
    const lb = relativeLuminance(hslToRgb(parseHsl(b)));
    const lighter = Math.max(la, lb);
    const darker = Math.min(la, lb);
    return (lighter + 0.05) / (darker + 0.05);
}

function themeTokens(block: string): Record<string, string> {
    const tokens: Record<string, string> = {};
    for (const [, name, value] of block.matchAll(/--([a-z-]+):\s*([^;]+);/g)) {
        tokens[name] = value.trim();
    }
    return tokens;
}

const css = readFileSync(join(__dirname, 'globals.css'), 'utf-8');
// One rule carries the light tokens for the page root AND for every fixed-light island
// (`[data-light-surface="true"]`, R08); parse that shared block, not just its first selector.
const LIGHT_TOKEN_BLOCK = /:root,\s*\n\[data-light-surface=["']true["']\]\s*\{([\s\S]*?)\n\}/;
const DARK_TOKEN_BLOCK = /\n\.dark\s*\{([\s\S]*?)\n\}/;
const lightMatch = css.match(LIGHT_TOKEN_BLOCK);
const darkMatch = css.match(DARK_TOKEN_BLOCK);
if (!lightMatch || !darkMatch) {
    throw new Error('globals.css must keep the `:root, [data-light-surface="true"] { … }` and `.dark { … }` token blocks');
}
const lightBlock = lightMatch[1];
const darkBlock = darkMatch[1];
const light = themeTokens(lightBlock);
const dark = themeTokens(darkBlock);

const AA_NORMAL_TEXT = 4.5;

// Token pairs that real screens render: helper/label text on the surfaces behind it.
const SURFACE_PAIRS: Array<[foreground: string, background: string, where: string]> = [
    ['muted-foreground', 'card', 'muted helper text on cards (home Mission Briefing, battle question panel)'],
    ['muted-foreground', 'background', 'muted helper text on the page background (header, footer)'],
    ['muted-foreground', 'secondary', 'muted labels on bg-secondary chips (Practice Plan step chips, HUD panel)'],
    ['muted-foreground', 'muted', 'muted labels on bg-muted (disabled buttons)'],
    ['foreground', 'card', 'body text on cards'],
    ['foreground', 'secondary', 'body text on bg-secondary panels'],
    ['primary-foreground', 'primary', 'text on primary buttons (Start Evidence Expedition, Next Level)'],
    ['secondary-foreground', 'secondary', 'text on secondary buttons']
];

/** Every pair below its ratio, as "<where>: <fg> on <bg> = <ratio>:1", so a failure names the exact token pair. */
function pairsBelow(theme: Record<string, string>, minimum: number): string[] {
    return SURFACE_PAIRS
        .map(([fg, bg, where]) => ({ fg, bg, where, ratio: contrastRatio(theme[fg], theme[bg]) }))
        .filter((entry) => !Number.isFinite(entry.ratio) || entry.ratio < minimum)
        .map((entry) => `${entry.where}: ${entry.fg} on ${entry.bg} = ${entry.ratio.toFixed(2)}:1`);
}

describe('theme tokens meet WCAG 2.1 AA contrast (4.5:1) in both modes', () => {
    test('light theme: muted labels, body text, and button text on every surface they are rendered on', () => {
        expect(light['muted-foreground']).toBeDefined();
        expect(pairsBelow(light, AA_NORMAL_TEXT)).toEqual([]);
    });

    test('dark theme: muted labels, body text, and button text on every surface they are rendered on', () => {
        expect(dark['muted-foreground']).toBeDefined();
        expect(pairsBelow(dark, AA_NORMAL_TEXT)).toEqual([]);
    });

    test('the contrast arithmetic itself is the WCAG formula (sanity anchors)', () => {
        expect(contrastRatio('0 0% 100%', '0 0% 0%')).toBeCloseTo(21, 1);
        expect(contrastRatio('0 0% 100%', '0 0% 100%')).toBeCloseTo(1, 5);
        // white on #767676 (the darkest gray that still passes AA against white) is the canonical 4.54:1 boundary.
        expect(contrastRatio('0 0% 100%', '222.2 0% 46.3%')).toBeCloseTo(4.54, 1);
    });

    test('the legacy debt stays paid: light muted-foreground is at least 4.5:1 on white and on bg-secondary', () => {
        expect(contrastRatio(light['muted-foreground'], '0 0% 100%')).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
        expect(contrastRatio(light['muted-foreground'], light.secondary)).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
        // Guard against the old faint token silently coming back (220 10% 50% measured about 4.2:1 on white).
        expect(parseHsl(light['muted-foreground'])[2]).toBeLessThanOrEqual(40);
        expect(parseHsl(dark['muted-foreground'])[2]).toBeGreaterThanOrEqual(55);
    });

    test('a fixed-light island keeps AA light tokens while the app is dark (R06: the dark --primary showed through the Guardian Dashboard)', () => {
        // The light tokens are declared once, for `:root` and for `[data-light-surface="true"]` together,
        // so a light island resolves exactly the values the tests above already proved for light mode.
        expect(lightMatch![0].startsWith(':root,')).toBe(true);
        expect(lightMatch![0]).toContain('[data-light-surface="true"]');
        // The dark `--primary` (a light violet meant for dark surfaces) is the value that leaked before.
        expect(dark.primary).not.toBe(light.primary);
        expect(pairsBelow(light, AA_NORMAL_TEXT)).toEqual([]);
        // `--primary` text on a white dashboard card: the light indigo clears AA, the dark violet did not.
        expect(contrastRatio(light.primary, '0 0% 100%')).toBeGreaterThanOrEqual(AA_NORMAL_TEXT);
    });
});
