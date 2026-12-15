/**
 * Structural guard for the store decomposition (Pedagogy & Mastery V3 / Q08).
 *
 * `gameStore.ts` is the public entry point for the whole app, so this file pins
 * three things the behaviour tests cannot see:
 *   1. export parity — every public type and value is still exported from `./gameStore`,
 *      and the re-exported values are the canonical singletons (not copies);
 *   2. an acyclic store graph — no import cycle between `gameStore.ts`, `types.ts`,
 *      `modules/*` and `slices/*`, counting `import type` as an edge;
 *   3. the size budget that motivated the split.
 *
 * The type-parity block is checked by the compiler (`next build` type-checks test
 * files): a missing type fails the build, not just this test.
 */
import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';
import * as gameStore from './gameStore';
// Every public type, imported by name from the public entry point: a name that stops being
// exported fails this import with TS2305, which `next build` (it type-checks test files) rejects.
import type {
    MonsterDifficulty, QuestionMode, Verb, SupportLevel, AttemptKind, QuestionInteractionPayload,
    Monster, StartGameOptions, PlayerStats, ItemType, Item, Reward, KnowledgeCardReward,
    KnowledgeCard, UserAnswer, AnswerQuestionMeta, MasteryCelebration, RunObjectiveBonus, GameState,
    QuestionInput, RevengeEntry, LearningRunStartOptions, StoreGet, StoreSet, AnswerQuestionResult
} from './gameStore';
// The same names from the canonical module, so the two cannot drift apart silently.
import type {
    MonsterDifficulty as TypesMonsterDifficulty, QuestionMode as TypesQuestionMode, Verb as TypesVerb,
    SupportLevel as TypesSupportLevel, AttemptKind as TypesAttemptKind,
    QuestionInteractionPayload as TypesQuestionInteractionPayload, Monster as TypesMonster,
    StartGameOptions as TypesStartGameOptions, PlayerStats as TypesPlayerStats, ItemType as TypesItemType,
    Item as TypesItem, Reward as TypesReward, KnowledgeCardReward as TypesKnowledgeCardReward,
    KnowledgeCard as TypesKnowledgeCard, UserAnswer as TypesUserAnswer, AnswerQuestionMeta as TypesAnswerQuestionMeta,
    MasteryCelebration as TypesMasteryCelebration, RunObjectiveBonus as TypesRunObjectiveBonus,
    GameState as TypesGameState, QuestionInput as TypesQuestionInput, RevengeEntry as TypesRevengeEntry,
    LearningRunStartOptions as TypesLearningRunStartOptions, StoreGet as TypesStoreGet, StoreSet as TypesStoreSet,
    AnswerQuestionResult as TypesAnswerQuestionResult
} from './types';
import * as achievementBridge from '@/store/modules/achievementBridge';
import * as combatResolution from '@/store/modules/combatResolution';
import * as economyRewards from '@/store/modules/economyRewards';
import * as questionFlow from '@/store/modules/questionFlow';

// ---------------------------------------------------------------------------
// 1. Export parity
// ---------------------------------------------------------------------------

/** Every type `gameStore.ts` exported before the split, plus the ones it now shares. */
type PublicTypeParity = {
    MonsterDifficulty: MonsterDifficulty; QuestionMode: QuestionMode; Verb: Verb; SupportLevel: SupportLevel;
    AttemptKind: AttemptKind; QuestionInteractionPayload: QuestionInteractionPayload; Monster: Monster;
    StartGameOptions: StartGameOptions; PlayerStats: PlayerStats; ItemType: ItemType; Item: Item; Reward: Reward;
    KnowledgeCardReward: KnowledgeCardReward; KnowledgeCard: KnowledgeCard; UserAnswer: UserAnswer;
    AnswerQuestionMeta: AnswerQuestionMeta; MasteryCelebration: MasteryCelebration;
    RunObjectiveBonus: RunObjectiveBonus; GameState: GameState; QuestionInput: QuestionInput; RevengeEntry: RevengeEntry;
    LearningRunStartOptions: LearningRunStartOptions; StoreGet: StoreGet; StoreSet: StoreSet; AnswerQuestionResult: AnswerQuestionResult;
};
type TypesModuleParity = {
    MonsterDifficulty: TypesMonsterDifficulty; QuestionMode: TypesQuestionMode; Verb: TypesVerb; SupportLevel: TypesSupportLevel;
    AttemptKind: TypesAttemptKind; QuestionInteractionPayload: TypesQuestionInteractionPayload; Monster: TypesMonster;
    StartGameOptions: TypesStartGameOptions; PlayerStats: TypesPlayerStats; ItemType: TypesItemType; Item: TypesItem; Reward: TypesReward;
    KnowledgeCardReward: TypesKnowledgeCardReward; KnowledgeCard: TypesKnowledgeCard; UserAnswer: TypesUserAnswer;
    AnswerQuestionMeta: TypesAnswerQuestionMeta; MasteryCelebration: TypesMasteryCelebration;
    RunObjectiveBonus: TypesRunObjectiveBonus; GameState: TypesGameState; QuestionInput: TypesQuestionInput; RevengeEntry: TypesRevengeEntry;
    LearningRunStartOptions: TypesLearningRunStartOptions; StoreGet: TypesStoreGet; StoreSet: TypesStoreSet; AnswerQuestionResult: TypesAnswerQuestionResult;
};
// Derived from the type map, so the runtime list and the compile-time list cannot drift.
const PUBLIC_TYPES = [
    'MonsterDifficulty', 'QuestionMode', 'Verb', 'SupportLevel', 'AttemptKind', 'QuestionInteractionPayload',
    'Monster', 'StartGameOptions', 'PlayerStats', 'ItemType', 'Item', 'Reward', 'KnowledgeCardReward',
    'KnowledgeCard', 'UserAnswer', 'AnswerQuestionMeta', 'MasteryCelebration', 'RunObjectiveBonus', 'GameState',
    'QuestionInput', 'RevengeEntry', 'LearningRunStartOptions', 'StoreGet', 'StoreSet', 'AnswerQuestionResult'
] as const;
// The literal list must name every key of the type map exactly once: no missing, no extra.
type ListedType = typeof PUBLIC_TYPES[number];
type UnlistedType = Exclude<keyof PublicTypeParity, ListedType>;
type UnknownListedType = Exclude<ListedType, keyof PublicTypeParity>;
const listMatchesTypeMap: [UnlistedType] extends [never]
    ? ([UnknownListedType] extends [never] ? true : false)
    : false = true;

// Structurally-identical re-exports are mutually assignable both ways; any drift fails here.
const typesAgree: PublicTypeParity extends TypesModuleParity ? true : false = true;
const typesAgreeBack: TypesModuleParity extends PublicTypeParity ? true : false = true;

type GameStoreModule = typeof gameStore;
const PUBLIC_VALUES = [
    'useGameStore', 'getPendingAchievements', 'computeSkillPriority', 'RELICS', 'BOSS_COMBO_THRESHOLD', 'CRAFT_THRESHOLD'
] as const satisfies readonly (keyof GameStoreModule)[];

describe('gameStore export parity', () => {
    test('every public type is still exported (compile-time, via the named imports above) and matches ./types', () => {
        // Runtime no-ops that keep the compile-time checks above from being elided as unused.
        expect([typesAgree, typesAgreeBack, listMatchesTypeMap]).toEqual([true, true, true]);
        expect(new Set(PUBLIC_TYPES).size).toBe(25);
    });

    test('every public runtime value is still exported with the same shape', () => {
        // A zustand store is a callable hook that also carries the store API.
        expect(typeof gameStore.useGameStore).toBe('function');
        expect(typeof gameStore.useGameStore.getState).toBe('function');
        expect(typeof gameStore.useGameStore.setState).toBe('function');
        expect(typeof gameStore.useGameStore.subscribe).toBe('function');
        expect(typeof gameStore.getPendingAchievements).toBe('function');
        expect(typeof gameStore.computeSkillPriority).toBe('function');
        expect(Array.isArray(gameStore.RELICS)).toBe(true);
        expect(gameStore.BOSS_COMBO_THRESHOLD).toBe(2);
        expect(gameStore.CRAFT_THRESHOLD).toBe(5);

        for (const name of PUBLIC_VALUES) {
            expect(gameStore).toHaveProperty(name);
        }
    });

    test('re-exported values are the canonical singletons, not copies', () => {
        // The pending-achievement queue only works if the UI drains the very queue the bridge fills.
        expect(gameStore.getPendingAchievements).toBe(achievementBridge.getPendingAchievements);
        expect(gameStore.computeSkillPriority).toBe(questionFlow.computeSkillPriority);
        expect(gameStore.RELICS).toBe(economyRewards.RELICS);
        expect(gameStore.BOSS_COMBO_THRESHOLD).toBe(combatResolution.BOSS_COMBO_THRESHOLD);
    });

    test('gameStore.ts stays below the 650-line budget', () => {
        const lines = fs.readFileSync(path.join(__dirname, 'gameStore.ts'), 'utf8').split('\n').length;
        expect(lines).toBeLessThan(650);
    });
});

// ---------------------------------------------------------------------------
// 2. Store dependency graph
// ---------------------------------------------------------------------------

const STORE_DIR = __dirname;
// `@/x` maps to `src/x` (see tsconfig `paths`); `__dirname` is `src/store`.
const SRC_DIR = path.resolve(STORE_DIR, '..');

function listStoreSourceFiles(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return listStoreSourceFiles(full);
        if (!/\.tsx?$/.test(entry.name) || /\.test\.tsx?$/.test(entry.name) || entry.name.endsWith('.d.ts')) return [];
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

/** All store-internal imports of one file, `import type` and `export … from` included. */
function storeImports(fromFile: string): string[] {
    const source = fs.readFileSync(fromFile, 'utf8');
    const info = ts.preProcessFile(source, true, true);
    const resolved = info.importedFiles
        .map((imported) => resolveSpecifier(fromFile, imported.fileName))
        .filter((target): target is string => target !== null && target.startsWith(STORE_DIR + path.sep));
    return Array.from(new Set(resolved)).filter((target) => target !== fromFile);
}

function relative(file: string): string {
    return path.relative(STORE_DIR, file).split(path.sep).join('/');
}

function buildStoreGraph(): Map<string, string[]> {
    const graph = new Map<string, string[]>();
    for (const file of listStoreSourceFiles(STORE_DIR)) {
        graph.set(file, storeImports(file));
    }
    return graph;
}

/** Every elementary cycle in the graph, as a list of node paths (one per cycle found). */
function findCycles(graph: Map<string, string[]>): string[][] {
    const cycles: string[][] = [];
    const state = new Map<string, 'visiting' | 'done'>();
    const stack: string[] = [];
    const visit = (node: string) => {
        state.set(node, 'visiting');
        stack.push(node);
        for (const next of graph.get(node) ?? []) {
            if (state.get(next) === 'visiting') {
                cycles.push([...stack.slice(stack.indexOf(next)), next]);
            } else if (!state.has(next)) {
                visit(next);
            }
        }
        stack.pop();
        state.set(node, 'done');
    };
    for (const node of graph.keys()) {
        if (!state.has(node)) visit(node);
    }
    return cycles;
}

describe('store dependency graph', () => {
    const graph = buildStoreGraph();
    const gameStoreFile = path.join(STORE_DIR, 'gameStore.ts');
    const typesFile = path.join(STORE_DIR, 'types.ts');

    test('the graph covers the store, and the split actually happened', () => {
        const files = Array.from(graph.keys()).map(relative).sort();
        expect(files).toEqual(expect.arrayContaining([
            'gameStore.ts',
            'types.ts',
            'modules/achievementBridge.ts',
            'modules/answerPersistence.ts',
            'modules/answerSubmission.ts',
            'modules/sessionLifecycle.ts',
            'slices/combatSlice.ts',
            'slices/learningSlice.ts',
            'slices/learningRunSlice.ts',
            'slices/economySlice.ts'
        ]));
    });

    test('the graph really resolves `@/` and relative imports (so the checks below are not vacuous)', () => {
        const gameStoreEdges = (graph.get(gameStoreFile) ?? []).map(relative);
        // gameStore.ts depends on every layer below it, through both alias and relative specifiers.
        expect(gameStoreEdges).toEqual(expect.arrayContaining([
            'types.ts',
            'modules/achievementBridge.ts',
            'modules/answerSubmission.ts',
            'modules/answerPersistence.ts',
            'modules/sessionLifecycle.ts',
            'slices/combatSlice.ts',
            'slices/learningSlice.ts',
            'slices/learningRunSlice.ts',
            'slices/economySlice.ts'
        ]));
        // A same-layer edge through a relative specifier.
        expect((graph.get(path.join(STORE_DIR, 'modules', 'questionFlow.ts')) ?? []).map(relative)).toContain('modules/bossGateVariants.ts');
        // A type-only import is an edge too.
        expect((graph.get(path.join(STORE_DIR, 'slices', 'combatSlice.ts')) ?? []).map(relative)).toEqual(['types.ts']);
        const edgeCount = Array.from(graph.values()).reduce((sum, targets) => sum + targets.length, 0);
        expect(edgeCount).toBeGreaterThan(20);
    });

    test('is acyclic between gameStore, types, modules and slices (import type counts as an edge)', () => {
        expect(findCycles(graph).map((cycle) => cycle.map(relative))).toEqual([]);
    });

    test('types.ts is the leaf: it imports nothing from the store', () => {
        expect(graph.get(typesFile) ?? []).toEqual([]);
    });

    test('only gameStore.ts is imported by nothing it depends on: no module or slice imports it back', () => {
        const backEdges = Array.from(graph.entries())
            .filter(([from, targets]) => from !== gameStoreFile && targets.includes(gameStoreFile))
            .map(([from]) => relative(from));
        expect(backEdges).toEqual([]);
    });

    test('every module and slice resolves its store types through ./types, never through gameStore', () => {
        const offenders: string[] = [];
        for (const file of graph.keys()) {
            if (file === gameStoreFile) continue;
            const source = fs.readFileSync(file, 'utf8');
            if (/from\s+['"]@\/store\/gameStore['"]|from\s+['"]\.\.\/(?:\.\.\/)?gameStore['"]/.test(source)) {
                offenders.push(relative(file));
            }
        }
        expect(offenders).toEqual([]);
    });

    test('the dependency direction is strictly top-down across layers', () => {
        // types (0) <- modules (1) <- slices (2) <- gameStore (3). Modules may import sibling
        // modules (acyclicity is proven above); nothing may import upwards.
        const layer = (file: string) =>
            file === typesFile ? 0 : relative(file).startsWith('modules/') ? 1 : relative(file).startsWith('slices/') ? 2 : 3;
        const upward: string[] = [];
        for (const [from, targets] of graph.entries()) {
            for (const to of targets) {
                if (layer(to) > layer(from)) upward.push(`${relative(from)} -> ${relative(to)}`);
            }
        }
        expect(upward).toEqual([]);
    });
});
