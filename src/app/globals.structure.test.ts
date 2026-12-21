/**
 * @jest-environment node
 *
 * Structural CSS guards for `globals.css` (Classroom Ecosystem V4 / R08).
 *
 * `globals.contrast.test.ts` proves the token *arithmetic*; this file pins the *architecture* that
 * the R06 / Q07 audits found broken:
 *   1. Tailwind v4 ships no `dark` variant unless it is declared. Without `@custom-variant dark` every
 *      `dark:` utility in the app silently followed the OS `prefers-color-scheme` instead of the `.dark`
 *      class the settings store toggles. The variant is compiled here, from the real stylesheet, to
 *      prove it follows `.dark` and opts out inside a fixed-light island.
 *   2. A fixed-light island (`[data-light-surface="true"]`) shares one light-token rule with `:root`,
 *      so its `--primary`, `--foreground`, `--muted-foreground`, `--border`, and `--card` stay the
 *      WCAG AA light values while the app is dark.
 *   3. Reading Comfort (`.reading-comfort`) is declared cleanly: roomier line, letter, and word spacing,
 *      no web font, no global zoom, and delivered through the theme variables Tailwind really reads.
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { compile } from 'tailwindcss';

const css = readFileSync(join(__dirname, 'globals.css'), 'utf-8');
// Stylesheets are read straight from disk (not through jest's module resolver, which only knows JS).
const NODE_MODULES = join(__dirname, '..', '..', 'node_modules');

const DARK_VARIANT_DECLARATION =
    '@custom-variant dark (&:where(.dark, .dark *):not([data-light-surface="true"], [data-light-surface="true"] *));';
const LIGHT_ISLAND_EXCLUSION = ':not([data-light-surface="true"], [data-light-surface="true"] *)';

/** The section of the source between two marker comments, for scoping "no external font" checks. */
function section(startMarker: string, endMarker: string): string {
    const start = css.indexOf(startMarker);
    const end = css.indexOf(endMarker, start + startMarker.length);
    if (start < 0 || end < 0) throw new Error(`globals.css lost its "${startMarker}" section marker`);
    return css.slice(start, end);
}

/** Compiles the real stylesheet the way the build does: every `@import` is read from node_modules. */
async function compileGlobals(candidates: string[]): Promise<string> {
    const compiler = await compile(css, {
        base: __dirname,
        async loadStylesheet(id, base) {
            // `@import "tailwindcss"` is the library entry; `./theme.css`-style ids are relative to
            // the importing sheet; everything else (`@fontsource/...`) is a package sub-path.
            const path = id === 'tailwindcss'
                ? join(NODE_MODULES, 'tailwindcss', 'index.css')
                : id.startsWith('.')
                    ? resolve(base, id)
                    : join(NODE_MODULES, id);
            return { base: dirname(path), path, content: readFileSync(path, 'utf-8') };
        },
    });
    return compiler.build(candidates);
}

/** Declarations of one rule body, as `"line-height: 1.75"`. */
function declarations(ruleBody: string): string[] {
    return ruleBody
        .split(';')
        .map((entry) => entry.trim())
        .filter((entry) => entry !== '');
}

describe('globals.css: class-based dark variant (R08)', () => {
    test('declares @custom-variant dark exactly once, right after the Tailwind import', () => {
        const occurrences = css.match(/@custom-variant dark/g) ?? [];
        expect(occurrences).toHaveLength(1);

        const importIndex = css.indexOf('@import "tailwindcss";');
        const variantIndex = css.indexOf(DARK_VARIANT_DECLARATION);
        expect(importIndex).toBeGreaterThanOrEqual(0);
        expect(variantIndex).toBeGreaterThan(importIndex);
        // Between the import and the variant there is only the explanatory comment: no other rule.
        const between = css.slice(importIndex + '@import "tailwindcss";'.length, variantIndex);
        expect(between.replace(/\/\*[\s\S]*?\*\//g, '').trim()).toBe('');
    });

    test('the variant selector follows the .dark class and opts out inside a fixed-light island', () => {
        expect(css).toContain(DARK_VARIANT_DECLARATION);
        // No OS media query in any rule of the source: the app theme, not the OS, decides dark mode.
        // (Comments may name the media query while explaining this fix, so they are stripped first.)
        const rulesOnly = css.replace(new RegExp('/\\*[\\s\\S]*?\\*/', 'g'), '');
        expect(rulesOnly).not.toMatch(/@media\s*\([^)]*prefers-color-scheme/);
        expect(rulesOnly).not.toContain('light-dark(');
    });

    test('compiled dark: utilities test for .dark and never match inside [data-light-surface="true"]', async () => {
        const output = await compileGlobals(['dark:text-emerald-300', 'dark:bg-slate-800', 'bg-slate-800']);

        expect(output).toContain('.dark\\:text-emerald-300');
        expect(output).toContain('&:where(.dark, .dark *)');
        expect(output).toContain(LIGHT_ISLAND_EXCLUSION);
        expect(output).not.toContain('prefers-color-scheme');
        // Every dark: rule carries the exclusion (two candidates were compiled).
        expect(output.split(LIGHT_ISLAND_EXCLUSION).length - 1).toBe(2);
    });
});

describe('globals.css: fixed-light islands keep the light tokens (R08)', () => {
    const lightBlock = css.match(/:root,\s*\n\[data-light-surface=["']true["']\]\s*\{([\s\S]*?)\n\}/);

    test('one rule carries the light tokens for :root and for [data-light-surface="true"] together', () => {
        expect(lightBlock).not.toBeNull();
        expect(lightBlock![0].startsWith(':root,\n[data-light-surface="true"] {')).toBe(true);
    });

    test('the shared block resets every token a light card reads, including the R06 --primary', () => {
        for (const token of [
            '--primary', '--foreground', '--muted-foreground', '--border', '--card',
            '--primary-foreground', '--secondary', '--muted', '--accent', '--destructive', '--input', '--ring'
        ]) {
            expect(lightBlock![1]).toMatch(new RegExp(`${token.replace(/-/g, '\\-')}:\\s*[\\d.]+\\s+[\\d.]+%\\s+[\\d.]+%;`));
        }
    });

    test('the light tokens are declared once only: no second drifting copy of the :root block', () => {
        const primaryDeclarations = css.match(/--primary:\s*[^;]+;/g) ?? [];
        // light block + dark block: exactly two declarations of --primary in the whole stylesheet.
        expect(primaryDeclarations).toHaveLength(2);
        expect(css.match(/--muted-foreground:\s*[^;]+;/g)).toHaveLength(2);
    });
});

describe('globals.css: Reading Comfort mode (R08)', () => {
    const comfortSection = section('Reading Comfort mode (Classroom Ecosystem V4 / R08)', 'Storybook scene palette');

    test('declares the preset on .reading-comfort with the agreed spacing metrics', () => {
        const rootRule = css.match(/\n\.reading-comfort\s*\{([^}]*)\}/);
        expect(rootRule).not.toBeNull();
        // The root rule changes only the inherited line-height: no font swap and no global zoom.
        expect(declarations(rootRule![1])).toEqual(['line-height: 1.75']);
        expect(comfortSection).toContain('line-height: 1.75;');
        expect(comfortSection).toContain('letter-spacing: 0.03em;');
        expect(comfortSection).toContain('word-spacing: 0.12em;');
    });

    test('loads no font and changes no global size: the metrics ride on the local system sans', () => {
        expect(comfortSection).not.toMatch(/font-family/);
        expect(comfortSection).not.toMatch(/@font-face/);
        expect(comfortSection).not.toMatch(/url\(/);
        expect(comfortSection).not.toMatch(/@import/);
        // A larger root font-size would rescale every rem in the app (a zoom, not a reading preset).
        expect(comfortSection).not.toMatch(/(?:html|body|:root)[^{]*\{[^}]*font-size/);
        expect(comfortSection).not.toMatch(/^\s*font-size:/m);
    });

    test('the whole stylesheet still loads fonts only from local packages, never a CDN', () => {
        expect(css).not.toMatch(/@import\s+url\(/);
        expect(css).not.toContain('fonts.googleapis.com');
        expect(css).not.toContain('fonts.gstatic.com');
        expect(css).not.toContain('@font-face');
        expect(css).toMatch(/@import "@fontsource\//);
    });

    test('the text-sm / text-base floor rides on the theme variables Tailwind actually reads', async () => {
        const output = await compileGlobals(['text-sm', 'text-base', 'text-lg']);

        // Contract the `.reading-comfort [data-reading-comfort='text']` override depends on.
        expect(output).toMatch(/\.text-sm\s*\{[^}]*font-size:\s*var\(--text-sm\)/);
        expect(output).toMatch(/\.text-base\s*\{[^}]*font-size:\s*var\(--text-base\)/);
        expect(comfortSection).toContain('--text-sm: 1rem;');
        expect(comfortSection).toContain('--text-base: 1.0625rem;');
        // Sizes above the floor are untouched, so a heading or a large option never shrinks.
        expect(comfortSection).not.toMatch(/--text-(lg|xl|2xl|3xl)/);
    });

    test('the reading rules compile, are unlayered (so they beat leading-* / tracking-* utilities), and stay opt-in', async () => {
        const output = await compileGlobals(['text-sm', 'leading-relaxed', 'tracking-wide']);

        const comfortStart = output.indexOf('.reading-comfort {');
        expect(comfortStart).toBeGreaterThan(-1);
        const comfortOutput = output.slice(comfortStart, output.indexOf('.story-scene', comfortStart));
        expect(comfortOutput).toContain("line-height: 1.75");
        expect(comfortOutput).toContain("letter-spacing: 0.03em");
        expect(comfortOutput).toContain("word-spacing: 0.12em");

        // Tailwind's utilities are wrapped in `@layer utilities { ... }`; the preset must sit outside it.
        const utilitiesStart = output.indexOf('@layer utilities {');
        const utilitiesEnd = output.indexOf('\n}\n', utilitiesStart);
        expect(utilitiesStart).toBeGreaterThan(-1);
        expect(comfortStart).toBeGreaterThan(utilitiesEnd);
    });
});
