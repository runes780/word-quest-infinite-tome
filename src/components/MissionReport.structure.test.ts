/**
 * Structural guard for the Mission Report decomposition (Pedagogy & Mastery V3 / Q09).
 *
 * Behaviour parity is covered by `MissionReport.test.tsx`, the learning-flow e2e test and the Playwright
 * specs. This file pins what those cannot see:
 *   1. the size budget that motivated the split (`MissionReport.tsx` below 400 lines);
 *   2. `report/missionReportLogic.ts` is pure: its transitive runtime imports never reach React, the DOM,
 *      IndexedDB (`src/db`), the stores (`src/store`) or any npm package, so every helper stays
 *      unit-testable without rendering anything or opening a database;
 *   3. the report cards never talk to the AI provider or read the API key: that boundary stays in the shell.
 *
 * Runtime imports are read from the TypeScript AST, so `import type` (and type-only specifiers) do not
 * count as edges.
 */
import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';

const SRC_DIR = path.resolve(__dirname, '..');
const SHELL_FILE = path.join(__dirname, 'MissionReport.tsx');
const REPORT_DIR = path.join(__dirname, 'report');
const LOGIC_FILE = path.join(REPORT_DIR, 'missionReportLogic.ts');

function listReportSourceFiles(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return listReportSourceFiles(full);
        if (!/\.tsx?$/.test(entry.name) || /\.test\.tsx?$/.test(entry.name)) return [];
        return [path.normalize(full)];
    });
}

/** Resolves an import specifier to a file on disk, or null for packages / unresolved paths. */
function resolveSpecifier(fromFile: string, specifier: string): string | null {
    let base: string;
    if (specifier.startsWith('@/')) base = path.join(SRC_DIR, specifier.slice(2));
    else if (specifier.startsWith('.')) base = path.resolve(path.dirname(fromFile), specifier);
    else return null;
    for (const candidate of [`${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')]) {
        if (fs.existsSync(candidate)) return path.normalize(candidate);
    }
    return null;
}

/** Import specifiers of one file that exist at runtime: `import type` and type-only named specifiers do not. */
function runtimeImportSpecifiers(fromFile: string): string[] {
    const source = ts.createSourceFile(fromFile, fs.readFileSync(fromFile, 'utf8'), ts.ScriptTarget.Latest, true);
    const specifiers: string[] = [];
    const record = (node: ts.Node) => {
        const moduleSpecifier = ts.isImportDeclaration(node) || ts.isExportDeclaration(node)
            ? node.moduleSpecifier
            : undefined;
        if (!moduleSpecifier || !ts.isStringLiteral(moduleSpecifier)) return;
        if (ts.isImportDeclaration(node) && node.importClause && !node.importClause.isTypeOnly) {
            const clause = node.importClause;
            const named = clause.namedBindings;
            const runtimeNamed = named !== undefined && ts.isNamedImports(named) &&
                named.elements.some((element) => !element.isTypeOnly);
            const namespaceImport = named !== undefined && ts.isNamespaceImport(named);
            if (clause.name || namespaceImport || runtimeNamed) specifiers.push(moduleSpecifier.text);
        }
        if (ts.isExportDeclaration(node) && !node.isTypeOnly) {
            specifiers.push(moduleSpecifier.text);
        }
    };
    ts.forEachChild(source, record);
    return Array.from(new Set(specifiers));
}

/** Every file the entry pulls in at runtime, transitively. Package imports are returned separately. */
function runtimeClosure(entry: string): { files: string[]; packages: string[] } {
    const files = new Set<string>();
    const packages = new Set<string>();
    const visit = (file: string) => {
        if (files.has(file)) return;
        files.add(file);
        for (const specifier of runtimeImportSpecifiers(file)) {
            const resolved = resolveSpecifier(file, specifier);
            if (resolved) visit(resolved);
            else packages.add(specifier);
        }
    };
    visit(path.normalize(entry));
    return { files: Array.from(files), packages: Array.from(packages) };
}

const relative = (file: string) => path.relative(SRC_DIR, file).split(path.sep).join('/');

describe('MissionReport decomposition structure', () => {
    test('MissionReport.tsx stays below the 400-line budget', () => {
        const lines = fs.readFileSync(SHELL_FILE, 'utf8').split('\n').length;
        expect(lines).toBeLessThan(400);
    });

    test('missionReportLogic.ts is pure: no React, DOM, IndexedDB, store or npm runtime dependency, even transitively', () => {
        const closure = runtimeClosure(LOGIC_FILE);
        const reached = closure.files.filter((file) => file !== path.normalize(LOGIC_FILE)).map(relative);

        expect(closure.packages).toEqual([]);
        for (const file of reached) {
            expect(file).toMatch(/^lib\/data\//);
        }
        expect(reached).toContain('lib/data/learningObjectives.ts');
        expect(reached).toContain('lib/data/storyChapter.ts');
    });

    test('the logic module never imports the report cards or anything else from the component tree', () => {
        const specifiers = runtimeImportSpecifiers(LOGIC_FILE);

        expect(specifiers.filter((specifier) => specifier.startsWith('@/components/') || specifier.startsWith('.'))).toEqual([]);
    });

    test('report cards leave the AI request boundary, the API key, store subscriptions and database writes to the shell', () => {
        for (const file of listReportSourceFiles(REPORT_DIR)) {
            const specifiers = runtimeImportSpecifiers(file);

            expect(specifiers.filter((specifier) => specifier.startsWith('@/lib/ai/'))).toEqual([]);
            // Store types (`Monster`, `UserAnswer`, `Language`) are type-only imports and already excluded;
            // any runtime store import here would mean a card subscribes to state itself.
            expect(specifiers.filter((specifier) => specifier.startsWith('@/store/'))).toEqual([]);
            expect(specifiers).not.toContain('@/db/db');
        }
    });
});
