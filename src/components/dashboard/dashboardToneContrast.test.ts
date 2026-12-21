/**
 * @jest-environment node
 *
 * Tone maps of the Guardian Dashboard against the real Tailwind v4 palette (Classroom Ecosystem V4 / R10).
 *
 * The dashboard paints status with palette utilities (`text-emerald-700`, `bg-amber-50`, ...) rather than
 * with the theme tokens `globals.contrast.test.ts` checks. Its status ink used the 600 shades, which are
 * 3.0–3.7:1 on the light surfaces: the browser spec's tall-viewport axe scan flagged "Operational"
 * (emerald-600 on a slate-50 tile, 3.50:1), "Watch" (amber-600, 3.05:1) and the trend deltas (3.50:1) in
 * sections that sit below the dashboard's fold, where no earlier scan had looked.
 *
 * This file recomputes every text and meaningful-icon pair of those maps from `tailwindcss/theme.css`
 * itself (the oklch values the browser really renders), so a future "just one shade brighter" edit fails
 * here instead of in a learner's screenshot. Text must clear WCAG AA 4.5:1 on every surface it is placed
 * on; an icon that repeats the status written beside it must clear 3:1 (WCAG 1.4.11).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
    contentReviewStatusClass,
    iconToneClass,
    metricStatusClass,
    priorityToneClass,
    progressToneClass,
    serviceRowToneClasses,
    statusIconClass,
    statusPanelClass,
    statusTextClass,
    trendDeltaToneClass,
    type Tone
} from './dashboardFormatters';

const theme = readFileSync(join(__dirname, '..', '..', '..', 'node_modules', 'tailwindcss', 'theme.css'), 'utf-8');

// ---- The palette, as the browser resolves it -------------------------------------------------------

/** sRGB channels (0–1, gamma-encoded) of a Tailwind palette entry: `oklch(L% C H)` or `#rgb` / `#rrggbb`. */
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
    const sRoot = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const linear = [
        +4.0767416621 * lRoot - 3.3077115913 * mRoot + 0.2309699292 * sRoot,
        -1.2684380046 * lRoot + 2.6097574011 * mRoot - 0.3413193965 * sRoot,
        -0.0041960863 * lRoot - 0.7034186147 * mRoot + 1.707614701 * sRoot
    ];
    const gamma = (channel: number) => (channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055);
    const clip = (channel: number) => Math.min(1, Math.max(0, channel));
    return linear.map((channel) => gamma(clip(channel))) as [number, number, number];
}

function relativeLuminance([red, green, blue]: [number, number, number]): number {
    const linear = (channel: number) => (channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
    return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
}

/** WCAG contrast ratio of two palette entries, e.g. `contrastRatio('emerald-700', 'slate-50')`. */
function contrastRatio(ink: string, surface: string): number {
    const inkLuminance = relativeLuminance(paletteChannels(ink));
    const surfaceLuminance = relativeLuminance(paletteChannels(surface));
    return (Math.max(inkLuminance, surfaceLuminance) + 0.05) / (Math.min(inkLuminance, surfaceLuminance) + 0.05);
}

/** Font-size and family utilities share the `text-` prefix with colour utilities; they are never colours. */
const NOT_A_COLOUR = /^text-(xs|sm|base|lg|xl|2xl|3xl|4xl|5xl|6xl|7xl|8xl|9xl|left|center|right|justify|start|end|nowrap|truncate|balance|pretty|sans|serif|mono)$/;

/** Palette name of the colour utility in a class string: `bg-red-50 text-red-700` → `red-700` for `text`. */
function paletteOf(classString: string, prefix: 'bg' | 'text'): string {
    const match = classString.split(/\s+/).find((entry) => entry.startsWith(`${prefix}-`) && !NOT_A_COLOUR.test(entry));
    if (!match) throw new Error(`"${classString}" has no ${prefix}- colour utility`);
    return match.slice(prefix.length + 1);
}

const AA_TEXT = 4.5;
const NON_TEXT = 3;

/** Flat light surfaces a status text is rendered on in the dashboard: panel white, slate-50 tiles, slate-100 chips. */
const LIGHT_SURFACES = ['white', 'slate-50', 'slate-100'];

const HEALTHY_STATUSES = ['met', 'passed', 'healthy', 'operational', 'ok'];
const CRITICAL_STATUSES = ['not_met', 'critical'];
const PANEL_STATUSES = ['healthy', 'critical', 'warning', 'insufficient'];
const SERVICE_STATUSES = ['healthy', 'operational', 'ok', 'insufficient', 'warning', 'error'];
const TONES: Tone[] = ['blue', 'green', 'amber', 'purple', 'red', 'slate'];

// Jest's `expect` takes no custom message, so every pair of a test reports itself in one list.
let shortfalls: string[] = [];

/** Records `${where}: ${ink} on ${surface} = r:1` unless the pair clears `minimum`. */
function expectContrast(ink: string, surface: string, minimum: number, where: string) {
    const ratio = contrastRatio(ink, surface);
    if (!(ratio >= minimum)) shortfalls.push(`${where}: ${ink} on ${surface} = ${ratio.toFixed(2)}:1 (needs ${minimum}:1)`);
}

function expectNoShortfalls() {
    expect(shortfalls).toEqual([]);
}

describe('dashboard status ink clears WCAG AA (4.5:1) on every light surface it is written on', () => {
    beforeEach(() => {
        shortfalls = [];
    });

    test('metric status ink (status pills, metric tiles, stability metrics, the report export)', () => {
        for (const status of [...HEALTHY_STATUSES, ...CRITICAL_STATUSES, 'warning', 'insufficient', undefined]) {
            for (const surface of LIGHT_SURFACES) {
                expectContrast(paletteOf(metricStatusClass(status), 'text'), surface, AA_TEXT, `metricStatusClass(${status})`);
            }
        }
        // The honest mapping: every healthy word is the healthy ink, every critical word the critical ink.
        expect(metricStatusClass('not_met')).toBe(metricStatusClass('critical'));
        expect(metricStatusClass('warning')).not.toBe(metricStatusClass('insufficient'));
        expectNoShortfalls();
    });

    test('the system-status tile: its status text on its own tinted panel, for every panel state', () => {
        for (const status of [...PANEL_STATUSES, undefined]) {
            const surface = paletteOf(statusPanelClass(status), 'bg');
            expectContrast(paletteOf(statusTextClass(status), 'text'), surface, AA_TEXT, `statusTextClass(${status})`);
            // The big icon repeats the status spelled out beneath it: a meaningful graphic, so 3:1.
            expectContrast(paletteOf(statusIconClass(status), 'text'), surface, NON_TEXT, `statusIconClass(${status})`);
        }
        expectNoShortfalls();
    });

    test('the "System status" rows: text and icon on the white panel', () => {
        for (const status of SERVICE_STATUSES) {
            const { icon, text } = serviceRowToneClasses(status);
            expectContrast(paletteOf(text, 'text'), 'white', AA_TEXT, `service row text for ${status}`);
            expectContrast(paletteOf(icon, 'text'), 'white', NON_TEXT, `service row icon for ${status}`);
        }
        expect(serviceRowToneClasses('operational').text).toBe(serviceRowToneClasses('ok').text);
        expect(serviceRowToneClasses('warning').text).not.toBe(serviceRowToneClasses('error').text);
        expect(serviceRowToneClasses('insufficient').text).toBe('text-slate-600');
        expectNoShortfalls();
    });

    test('repeated-cause trend deltas on their slate-50 rows: falling is the healthy ink, rising the critical one', () => {
        expectContrast(paletteOf(trendDeltaToneClass(-0.12), 'text'), 'slate-50', AA_TEXT, 'trend delta, falling');
        expectContrast(paletteOf(trendDeltaToneClass(0), 'text'), 'slate-50', AA_TEXT, 'trend delta, unchanged');
        expectContrast(paletteOf(trendDeltaToneClass(0.12), 'text'), 'slate-50', AA_TEXT, 'trend delta, rising');
        expect(trendDeltaToneClass(0)).toBe(trendDeltaToneClass(-1));
        expect(trendDeltaToneClass(0.12)).not.toBe(trendDeltaToneClass(-0.12));
        expectNoShortfalls();
    });

    test('priority pills, content-review pills and progress rows: text on its own tinted background', () => {
        for (const priority of ['High', 'Medium', 'Low']) {
            const classes = priorityToneClass(priority);
            expectContrast(paletteOf(classes, 'text'), paletteOf(classes, 'bg'), AA_TEXT, `priority ${priority}`);
        }
        for (const status of ['educator-approved', 'educator-edited', 'system-reviewed', 'rejected', 'unreviewed']) {
            const classes = contentReviewStatusClass(status);
            expectContrast(paletteOf(classes, 'text'), paletteOf(classes, 'bg'), AA_TEXT, `content review ${status}`);
        }
        for (const tone of TONES) {
            const classes = progressToneClass(tone);
            expectContrast(paletteOf(classes.text, 'text'), paletteOf(classes.bg, 'bg'), AA_TEXT, `progress row ${tone}`);
        }
        expectNoShortfalls();
    });
});

describe('the palette reader is honest (anchors)', () => {
    test('resolves oklch and hex entries and reproduces the ratios axe measured in the real browser', () => {
        // Sanity anchors against the values axe reported for the old 600 shades (3.65, 3.19 and 3.49–3.50).
        expect(contrastRatio('emerald-600', 'white')).toBeCloseTo(3.65, 1);
        expect(contrastRatio('amber-600', 'white')).toBeCloseTo(3.19, 1);
        expect(contrastRatio('emerald-600', 'slate-50')).toBeCloseTo(3.49, 1);
        expect(contrastRatio('white', 'black')).toBeCloseTo(21, 0);
        // Font-size utilities are never taken for a colour.
        expect(paletteOf('text-xs font-black text-emerald-700', 'text')).toBe('emerald-700');
        // The decorative KPI icon tiles (iconToneClass) are `aria-hidden` and named by the card's text, so they
        // are not status text and are not asserted above.
        expect(paletteOf(iconToneClass('amber').text, 'text')).toBe('amber-600');
    });
});

// ---- Translucent tints: the Pack Studio sign-off pills (EducatorPackStudio) ---------------------------

const globalsCss = readFileSync(join(__dirname, '..', '..', 'app', 'globals.css'), 'utf-8');

/** A colour at an alpha (`bg-emerald-500/10`) over a backdrop: channels blended in sRGB, where the browser blends them. */
function blend(top: [number, number, number], alphaPercent: number, backdrop: [number, number, number]): [number, number, number] {
    const alpha = alphaPercent / 100;
    return top.map((channel, index) => alpha * channel + (1 - alpha) * backdrop[index]) as [number, number, number];
}

/** A light theme token of `globals.css` (`--background: 45 30% 97%`) as sRGB channels, read from the stylesheet itself. */
function lightTokenChannels(token: string): [number, number, number] {
    const lightBlock = globalsCss.match(/:root,\s*\n\[data-light-surface=["']true["']\]\s*\{([\s\S]*?)\n\}/);
    const declared = lightBlock?.[1].match(new RegExp(`${token}:\\s*(\\d+)\\s+([\\d.]+)%\\s+([\\d.]+)%`));
    if (!declared) throw new Error(`globals.css lost its light ${token} token`);
    const hue = Number(declared[1]) / 360;
    const saturation = Number(declared[2]) / 100;
    const lightness = Number(declared[3]) / 100;
    const q = lightness < 0.5 ? lightness * (1 + saturation) : lightness + saturation - lightness * saturation;
    const p = 2 * lightness - q;
    const channel = (offset: number) => {
        const t = (((hue + (offset + 1) / 3) % 1) + 1) % 1;
        if (t < 1 / 6) return p + (q - p) * 6 * t;
        if (t < 1 / 2) return q;
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
        return p;
    };
    return [channel(2), channel(0), channel(1)];
}

function contrastOfChannels(ink: [number, number, number], surface: [number, number, number]): number {
    const inkLuminance = relativeLuminance(ink);
    const surfaceLuminance = relativeLuminance(surface);
    return (Math.max(inkLuminance, surfaceLuminance) + 0.05) / (Math.min(inkLuminance, surfaceLuminance) + 0.05);
}

function expectChannelContrast(ink: [number, number, number], surface: [number, number, number], minimum: number, where: string) {
    const ratio = contrastOfChannels(ink, surface);
    if (!(ratio >= minimum)) shortfalls.push(`${where}: ${ratio.toFixed(2)}:1 (needs ${minimum}:1)`);
}

describe('Pack Studio sign-off pills: ink on a translucent tint over the row tint clears WCAG AA (R10)', () => {
    // `EducatorPackStudio` paints its sign-off pills as `bg-emerald-500/10` over an item row that is itself
    // `bg-primary/5` over the slate-50 dashboard panel. The browser spec's whole-panel axe scan measured the
    // approved pill at 4.37:1 there while its ink was `text-emerald-700`. The ink is `text-emerald-800` since
    // (`EducatorPackStudio.test.tsx` pins the class); this recomputes the same arithmetic from the palette.
    const panel = paletteChannels('slate-50');
    const enabledRow = blend(lightTokenChannels('--primary'), 5, panel);

    test('reproduces the ratio axe measured in the real browser for the old approved pill', () => {
        const approvedPill = blend(paletteChannels('emerald-500'), 10, enabledRow);
        expect(contrastOfChannels(paletteChannels('emerald-700'), approvedPill)).toBeCloseTo(4.37, 1);
    });

    test('the emerald, amber, sky and slate pills clear 4.5:1 on an enabled row, a deselected row and the bare panel', () => {
        shortfalls = [];
        // A deselected row is never dimmed (no `opacity-*`): its text keeps the same ink on a neutral tint.
        const deselectedRow = blend(lightTokenChannels('--secondary'), 30, panel);
        for (const [row, rowName] of [[panel, 'the bare slate-50 panel'], [enabledRow, 'an enabled row (primary/5)'], [deselectedRow, 'a deselected row (secondary/30)']] as const) {
            expectChannelContrast(paletteChannels('emerald-800'), blend(paletteChannels('emerald-500'), 10, row), AA_TEXT, `approved pill on ${rowName}`);
            expectChannelContrast(paletteChannels('amber-800'), blend(paletteChannels('amber-500'), 10, row), AA_TEXT, `partial sign-off pill on ${rowName}`);
            expectChannelContrast(paletteChannels('sky-700'), blend(paletteChannels('sky-500'), 10, row), AA_TEXT, `mechanic chip on ${rowName}`);
            expectChannelContrast(paletteChannels('slate-600'), blend(lightTokenChannels('--background'), 70, row), AA_TEXT, `pending pill on ${rowName}`);
        }
        expectNoShortfalls();
    });
});
