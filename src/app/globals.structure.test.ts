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
 *   4. (R10) A fixed-light island also re-declares the `@theme` aliases (`--color-foreground`, ...).
 *      Tailwind emits them on `:root` only and they inherit as finished colours, so without the second
 *      rule every token utility inside the island kept painting dark-theme colours on the light surface.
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
        // Counted at the start of a declaration, so the island's `--color-primary:` alias below is not mistaken
        // for a second value of `--primary`.
        const primaryDeclarations = css.match(/^[ \t]*--primary:\s*[^;]+;/gm) ?? [];
        // light block + dark block: exactly two declarations of --primary in the whole stylesheet.
        expect(primaryDeclarations).toHaveLength(2);
        expect(css.match(/^[ \t]*--muted-foreground:\s*[^;]+;/gm)).toHaveLength(2);
    });
});

describe('globals.css: fixed-light islands re-declare the Tailwind aliases too (R10)', () => {
    // `@theme` emits these aliases on :root only. A custom property resolves its own `var()` references on the
    // element that declares it and inherits below as a finished value, so `--color-foreground` carries the
    // ROOT's (dark) answer into the island however `--foreground` is reset there. The R08 dashboard kept its
    // light ink only where it used palette utilities (`text-slate-600`); every token utility inside the Pack
    // Studio and the Class Heatmap painted dark-theme colours on the light surface while the app was dark
    // (both tab headings rendered 1:1). The browser spec's tall-viewport axe scan found it; this keeps the fix.
    const themeBlock = css.match(/@theme\s*\{([\s\S]*?)\n\}/);
    // The shared light-token rule (`:root, [data-light-surface="true"] { … }`) also contains the island
    // selector, so the alias rule is looked for only AFTER that whole rule.
    const sharedBlock = css.match(/:root,\s*\n\[data-light-surface=["']true["']\]\s*\{([\s\S]*?)\n\}/)!;
    const afterSharedBlock = css.slice(css.indexOf(sharedBlock[0]) + sharedBlock[0].length);
    const aliasRule = afterSharedBlock.match(/\n\[data-light-surface=["']true["']\]\s*\{([^}]*?)\n\}/);
    const aliasBlock = aliasRule ? ([aliasRule[0], aliasRule[1]] as RegExpMatchArray) : null;

    /** `"--color-foreground: hsl(var(--foreground))"` entries of a block whose value reads another variable. */
    function aliasDeclarations(block: string): Record<string, string> {
        const entries: Record<string, string> = {};
        for (const [, name, value] of block.matchAll(/^\s*(--[a-z0-9-]+):\s*([^;]+);/gm)) {
            if (!value.includes('var(')) continue;
            entries[name] = value.trim();
        }
        return entries;
    }

    test('every @theme alias that reads a runtime token is re-declared on the island with the same value', () => {
        expect(themeBlock).not.toBeNull();
        expect(aliasBlock).not.toBeNull();
        const themeAliases = aliasDeclarations(themeBlock![1]);
        const islandAliases = aliasDeclarations(aliasBlock![1]);
        // The aliases exist at all (a renamed token must not silently drop out of the fix).
        expect(Object.keys(themeAliases)).toEqual(expect.arrayContaining(['--color-foreground', '--color-background', '--color-primary', '--color-muted-foreground', '--color-border']));
        // Exactly the same set, exactly the same values: nothing in @theme is left resolving against the root.
        expect(islandAliases).toEqual(themeAliases);
    });

    test('the alias rule is its own island-only rule, outside the shared light-token block and after it', () => {
        // The aliases are not jammed into the shared block (that would hand them to :root a second time).
        expect(sharedBlock[1]).not.toContain('--color-');
        expect(aliasRule).not.toBeNull();
        // Nothing but comments and whitespace sit between the shared block and the alias rule.
        const between = afterSharedBlock.slice(0, aliasRule!.index);
        expect(between.replace(/\/\*[\s\S]*?\*\//g, '').trim()).toBe('');
    });

    test('compiled token utilities go through the alias, which is why resetting the token alone never reached them', async () => {
        const output = await compileGlobals(['text-foreground', 'bg-background', 'border-border', 'text-muted-foreground']);
        expect(output).toMatch(/\.text-foreground\s*\{[^}]*color:\s*var\(--color-foreground\)/);
        expect(output).toMatch(/\.bg-background\s*\{[^}]*background-color:\s*var\(--color-background\)/);
        expect(output).toMatch(/\.border-border\s*\{[^}]*border-color:\s*var\(--color-border\)/);
        // Tailwind itself declares the alias for :root only (no island selector), so the island block above is
        // the only thing that gives the alias a light answer inside a dark app.
        const rootAlias = output.match(/:root,\s*:host\s*\{[\s\S]*?--color-foreground:\s*hsl\(var\(--foreground\)\);/);
        expect(rootAlias).not.toBeNull();
        expect(output).toContain('[data-light-surface="true"] {');
        expect(output.match(/--color-foreground:\s*hsl\(var\(--foreground\)\);/g)).toHaveLength(2);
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
