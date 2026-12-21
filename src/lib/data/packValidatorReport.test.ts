import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import schemaJson from '../../../schemas/wqpack.v1.schema.json';
import {
    UnsupportedJsonSchemaKeywordError,
    evaluateJsonSchemaSubset,
    findUnsupportedJsonSchemaKeywords,
    jsonValuesEqual,
    type JsonSchema
} from '../jsonSchemaSubset';
import { GREMLINS } from './gremlins';
import { ITEM_QUALITY_CHECK_IDS, isBlockingSignOffCheck } from './educatorSignOff';
import { LEARNING_OBJECTIVES } from './learningObjectives';
import { MEASUREMENT_SLOTS } from './retentionProbeResolver';
import {
    PACK_MEASUREMENT_SLOT_TOTAL,
    PACK_VALIDATION_FORMAT,
    PACK_VALIDATION_VERSION,
    builtinStarterPackInputs,
    collectPackTextSlots,
    formatPackValidationMarkdown,
    hintForLoaderError,
    summarizePackValidation,
    validateBuiltinStarterLibrary,
    validatePackDocument,
    validatePackDocuments,
    type PackValidationReport
} from './packValidatorReport';
import { INTERACTION_KINDS } from './questionInteractions';
import { BRIDGE_UNIT_PACKS, FOUNDATIONS_UNIT_PACKS, STARTER_UNIT_PACK_ITEM_COUNT, STARTER_UNIT_PACKS } from './starterUnitPacks';
import { GOLD_SEAL_SLOT_TOTAL } from './syntheticCohortCalibration';
import {
    FORBIDDEN_PACK_KEYS,
    MAX_PACK_ITEMS,
    MAX_UNIT_PACK_JSON_CHARS,
    MIN_PACK_ITEMS,
    UNIT_PACK_FORMAT,
    UNIT_PACK_VERSION,
    parseUnitPackJson,
    serializeUnitPack,
    type ReviewedUnitPack
} from './unitPack';

/**
 * Open Pedagogy Standards V5 / S01 — the `.wqpack.json` open standard: the published JSON Schema,
 * the pure pack-audit engine, and the `npm run validate:pack` CLI.
 *
 * The schema-conformance tests use a structural evaluator (not a schema library: the repository
 * must not add dependencies) that throws on any keyword it does not implement, so a schema edit
 * can never silently weaken the check.
 */

/** The schema as a recursive JSON value, so structural assertions need no `any` and no blind casts. */
type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };

const SCHEMA: JsonSchema = schemaJson;
const SCHEMA_DOCUMENT = schemaJson as unknown as JsonObject;
const TOP_LEVEL_PROPERTIES = at(SCHEMA_DOCUMENT, 'properties');
const DEFS = at(SCHEMA_DOCUMENT, '$defs');
const ITEM = at(DEFS, 'item');
const ITEM_PROPERTIES = at(ITEM, 'properties');
const ROOT = process.cwd();
const SPEC_PATH = path.join(ROOT, 'docs', 'WQPACK_SPEC.md');

type Loose = Record<string, unknown>;
interface LoosePack extends Loose {
    items: Loose[];
}

function parseLoosePack(json: string): LoosePack {
    return JSON.parse(json) as LoosePack;
}

/** Runtime-checked navigation into a JSON object: throws on a wrong path instead of returning `undefined`. */
function at(source: Json, ...segments: string[]): JsonObject {
    let current = source;
    segments.forEach((segment) => {
        current = jsonObject(current, segments.join('/'))[segment];
    });
    return jsonObject(current, segments.join('/'));
}

function jsonObject(value: Json, label: string): JsonObject {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} is not a JSON object in the schema`);
    return value as JsonObject;
}

/** The single ```json block of the spec that holds the example pack. */
function readSpecExample(): string {
    const markdown = readFileSync(SPEC_PATH, 'utf8');
    const blocks = Array.from(markdown.matchAll(/```json\n([\s\S]*?)\n```/g)).map((match) => match[1]);
    const example = blocks.find((block) => block.includes('"word-quest-unit-pack"'));
    if (!example) throw new Error('docs/WQPACK_SPEC.md has no example pack block');
    return `${example}\n`;
}

const zeroFindings = {
    errors: [] as string[],
    schemaErrors: [] as string[],
    warnings: [] as string[],
    quarantined: [] as unknown[],
    blockingSignOffIssues: [] as unknown[],
    advisorySignOffWarnings: [] as unknown[],
    privacyWarnings: [] as unknown[]
};

// --- schemas/wqpack.v1.schema.json ---------------------------------------------------------

describe('schemas/wqpack.v1.schema.json', () => {
    test('is a Draft 2020-12 document that pins the format, version, pack shape and size exactly as the loader does', () => {
        expect(SCHEMA_DOCUMENT).toEqual(expect.objectContaining({
            $schema: 'https://json-schema.org/draft/2020-12/schema',
            $id: expect.any(String),
            type: 'object',
            additionalProperties: false,
            required: ['format', 'version', 'packId', 'title', 'createdAt', 'reviewerStatus', 'items'],
            properties: expect.objectContaining({
                format: expect.objectContaining({ const: UNIT_PACK_FORMAT }),
                version: expect.objectContaining({ const: UNIT_PACK_VERSION }),
                packId: expect.objectContaining({ $ref: '#/$defs/slug' }),
                reviewerStatus: expect.objectContaining({ $ref: '#/$defs/reviewerStatus' }),
                createdAt: expect.objectContaining({ type: 'string', format: 'date-time' }),
                items: expect.objectContaining({ type: 'array', minItems: MIN_PACK_ITEMS, maxItems: MAX_PACK_ITEMS, items: { $ref: '#/$defs/item' } })
            })
        }));
        expect(MIN_PACK_ITEMS).toBe(3);
        expect(MAX_PACK_ITEMS).toBe(60);
        // Optional pack fields exist but are not required.
        ['titleZh', 'description', 'gradeBand'].forEach((field) => {
            expect(TOP_LEVEL_PROPERTIES[field]).toEqual(expect.objectContaining({ $ref: '#/$defs/text' }));
        });
        // The id rule is the loader's ID_REGEX.
        expect(DEFS.slug).toEqual({ type: 'string', minLength: 2, maxLength: 64, pattern: '^[a-z0-9][a-z0-9-]{1,63}$' });
        // Exactly the fields the loader always normalises are required on an item; the optional ones stay optional.
        expect([...(ITEM.required as string[])].sort()).toEqual([
            'assessmentRole', 'attemptKind', 'contextId', 'correctAnswer', 'correctIndex', 'difficulty', 'explanation', 'id',
            'itemFamilyId', 'learningObjectiveId', 'options', 'question', 'questionMode', 'reviewerStatus', 'skillTag',
            'sourceContextSpan', 'supportLevel', 'transferDistance', 'type'
        ].sort());
        ['hint', 'equivalenceGroup', 'interactionPayload', 'distractorFeedback', 'gremlinId', 'probeStage'].forEach((field) => {
            expect(ITEM_PROPERTIES[field]).toBeDefined();
            expect(ITEM.required).not.toContain(field);
        });
        expect(ITEM.additionalProperties).toBe(false);
    });

    test('declares every enum from the live registries: 7 objectives, 6 Gremlins, and every item enum', () => {
        expect(DEFS.learningObjectiveId).toEqual(expect.objectContaining({ enum: LEARNING_OBJECTIVES.map((objective) => objective.objectiveId) }));
        expect(LEARNING_OBJECTIVES).toHaveLength(7);
        expect(DEFS.gremlinId).toEqual(expect.objectContaining({ enum: GREMLINS.map((gremlin) => gremlin.id) }));
        expect(GREMLINS).toHaveLength(6);
        expect(DEFS.reviewerStatus).toEqual(expect.objectContaining({ enum: ['unreviewed', 'system-reviewed', 'educator-approved', 'educator-edited'] }));
        expect(DEFS.reviewerStatus).not.toEqual(expect.objectContaining({ enum: expect.arrayContaining(['rejected']) }));
        expect(ITEM_PROPERTIES).toEqual(expect.objectContaining({
            type: expect.objectContaining({ enum: ['vocab', 'grammar', 'reading'] }),
            difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
            questionMode: expect.objectContaining({ enum: ['choice', 'typing', 'fill-blank'] }),
            assessmentRole: expect.objectContaining({ enum: ['practice', 'delayed-probe', 'transfer'] }),
            transferDistance: expect.objectContaining({ enum: ['same-context', 'near', 'far'] }),
            probeStage: expect.objectContaining({ enum: ['day-1', 'day-7'] }),
            attemptKind: expect.objectContaining({ enum: ['practice', 'review', 'transfer'] }),
            reviewerStatus: expect.objectContaining({ $ref: '#/$defs/reviewerStatus' }),
            supportLevel: expect.objectContaining({ type: 'integer', minimum: 0, maximum: 3 }),
            options: expect.objectContaining({ minItems: 4, maxItems: 4, uniqueItems: true }),
            correctIndex: expect.objectContaining({ type: 'integer', minimum: 0, maximum: 3 }),
            learningObjectiveId: expect.objectContaining({ $ref: '#/$defs/learningObjectiveId' }),
            gremlinId: expect.objectContaining({ $ref: '#/$defs/gremlinId' })
        }));
    });

    test('models all four interaction payloads as a kind-discriminated oneOf with the loader bounds', () => {
        expect(DEFS.interactionPayload).toEqual(expect.objectContaining({
            oneOf: [
                { $ref: '#/$defs/evidenceHighlightPayload' },
                { $ref: '#/$defs/spotFixPayload' },
                { $ref: '#/$defs/sentenceBuildPayload' },
                { $ref: '#/$defs/listenFirstPayload' }
            ]
        }));
        const payloadDefs = ['evidenceHighlightPayload', 'spotFixPayload', 'sentenceBuildPayload', 'listenFirstPayload'] as const;
        expect(payloadDefs.map((name) => at(DEFS, name, 'properties').kind)).toEqual(INTERACTION_KINDS.map((kind) => ({ const: kind })));
        payloadDefs.forEach((name) => expect(at(DEFS, name).additionalProperties).toBe(false));
        expect(at(DEFS, 'evidenceHighlightPayload').required).toEqual(['kind', 'passageSegments', 'evidenceIndices']);
        expect(at(DEFS, 'evidenceHighlightPayload', 'properties').passageSegments).toEqual(expect.objectContaining({ minItems: 3, maxItems: 16 }));
        expect(at(DEFS, 'spotFixPayload').required).toEqual(['kind', 'tokens', 'bugIndex', 'correctFix', 'fixOptions']);
        expect(at(DEFS, 'spotFixPayload', 'properties').tokens).toEqual(expect.objectContaining({ minItems: 3, maxItems: 18 }));
        expect(at(DEFS, 'spotFixPayload', 'properties').fixOptions).toEqual(expect.objectContaining({ minItems: 2, maxItems: 4, uniqueItems: true }));
        expect(at(DEFS, 'sentenceBuildPayload').required).toEqual(['kind', 'tiles', 'correctOrder']);
        expect(at(DEFS, 'sentenceBuildPayload', 'properties').tiles).toEqual(expect.objectContaining({ minItems: 3, maxItems: 12 }));
        expect(at(DEFS, 'sentenceBuildPayload', 'properties').distractorTiles).toEqual(expect.objectContaining({ minItems: 1, maxItems: 2, uniqueItems: true }));
        expect(at(DEFS, 'listenFirstPayload').required).toEqual(['kind', 'spokenText', 'transcriptHint', 'hideTextByDefault']);
        // Payload text is English: no CJK; coaching tips may carry Chinese and are single-line.
        expect(String(at(DEFS, 'payloadText').pattern)).toContain('\\u3400-\\u9FFF');
        expect(String(at(DEFS, 'text').pattern)).not.toContain('\\u3400-\\u9FFF');
        expect(String(at(DEFS, 'tipText').pattern)).toContain('\\u0000-\\u001F');
        expect(at(DEFS, 'distractorFeedbackEntry').additionalProperties).toBe(false);
        expect(at(DEFS, 'distractorFeedbackEntry').required).toEqual(['tip']);
        expect(at(DEFS, 'distractorFeedback')).toEqual(expect.objectContaining({ minProperties: 1 }));
    });

    test('encodes the measurement role gates as if/then rules (role-consistent fields and reviewed measurement items)', () => {
        expect(ITEM.allOf).toEqual([
            {
                if: { required: ['assessmentRole'], properties: { assessmentRole: { const: 'practice' } } },
                then: { properties: { transferDistance: { const: 'same-context' }, attemptKind: { const: 'practice' } }, not: { required: ['probeStage'] } }
            },
            {
                if: { required: ['assessmentRole'], properties: { assessmentRole: { const: 'delayed-probe' } } },
                then: { required: ['probeStage'], properties: { transferDistance: { const: 'same-context' }, attemptKind: { const: 'review' } } }
            },
            {
                if: { required: ['assessmentRole'], properties: { assessmentRole: { const: 'transfer' } } },
                then: { properties: { transferDistance: { enum: ['near', 'far'] }, attemptKind: { const: 'transfer' } }, not: { required: ['probeStage'] } }
            },
            {
                if: { required: ['assessmentRole'], properties: { assessmentRole: { enum: ['delayed-probe', 'transfer'] } } },
                then: { properties: { reviewerStatus: { enum: ['system-reviewed', 'educator-approved', 'educator-edited'] } } }
            }
        ]);
    });

    test('uses only keywords the zero-dependency evaluator implements', () => {
        expect(findUnsupportedJsonSchemaKeywords(SCHEMA)).toEqual([]);
    });

    test('every one of the 6 serialized built-in starter chapters conforms 100% to the schema', () => {
        expect(STARTER_UNIT_PACKS).toHaveLength(6);
        STARTER_UNIT_PACKS.forEach((meta) => {
            const serialized = serializeUnitPack(meta.pack);
            const document = JSON.parse(serialized) as unknown;
            expect(evaluateJsonSchemaSubset(document, SCHEMA)).toEqual([]);
            // The same document is exactly what the loader accepts, item for item.
            const parsed = parseUnitPackJson(serialized);
            expect(parsed.valid).toBe(true);
            expect(parsed.quarantined).toEqual([]);
            expect(parsed.warnings).toEqual([]);
            expect(parsed.pack?.items).toHaveLength(meta.pack.items.length);
        });
    });

    test('rejects each structural mutation of a built-in pack at the exact JSON Pointer', () => {
        const probeIndex = STARTER_UNIT_PACKS[0].pack.items.findIndex((item) => item.assessmentRole === 'delayed-probe');
        expect(probeIndex).toBeGreaterThan(-1);
        const mutations: ReadonlyArray<{ name: string; mutate: (pack: LoosePack) => void; expectedPath: string }> = [
            { name: 'unknown top-level key', mutate: (pack) => { pack.locale = 'en'; }, expectedPath: '/locale' },
            { name: 'wrong format', mutate: (pack) => { pack.format = 'other'; }, expectedPath: '/format' },
            { name: 'missing required item field', mutate: (pack) => { delete pack.items[0].skillTag; }, expectedPath: '/items/0' },
            { name: 'unknown item field', mutate: (pack) => { pack.items[0].notes = 'x'; }, expectedPath: '/items/0/notes' },
            { name: 'three options', mutate: (pack) => { pack.items[0].options = ['a', 'b', 'c']; }, expectedPath: '/items/0/options' },
            { name: 'duplicate options', mutate: (pack) => { pack.items[0].options = ['a', 'b', 'a', 'c']; }, expectedPath: '/items/0/options' },
            { name: 'out-of-range correctIndex', mutate: (pack) => { pack.items[0].correctIndex = 4; }, expectedPath: '/items/0/correctIndex' },
            { name: 'unknown objective', mutate: (pack) => { pack.items[0].learningObjectiveId = 'typing'; }, expectedPath: '/items/0/learningObjectiveId' },
            { name: 'unknown gremlin', mutate: (pack) => { pack.items[0].gremlinId = 'typo-gremlin'; }, expectedPath: '/items/0/gremlinId' },
            { name: 'rejected status', mutate: (pack) => { pack.items[0].reviewerStatus = 'rejected'; }, expectedPath: '/items/0/reviewerStatus' },
            { name: 'extra payload key', mutate: (pack) => { (pack.items[0].interactionPayload as Loose).volume = 3; }, expectedPath: '/items/0/interactionPayload' },
            { name: 'wrong payload kind', mutate: (pack) => { (pack.items[0].interactionPayload as Loose).kind = 'listen-first'; }, expectedPath: '/items/0/interactionPayload' },
            { name: 'payload bugIndex out of range', mutate: (pack) => { (pack.items[0].interactionPayload as Loose).bugIndex = 18; }, expectedPath: '/items/0/interactionPayload' },
            { name: 'CJK in payload text', mutate: (pack) => { ((pack.items[0].interactionPayload as Loose).tokens as string[])[0] = '昨天'; }, expectedPath: '/items/0/interactionPayload' },
            { name: 'control character in stem', mutate: (pack) => { pack.items[0].question = `bad\u0007stem`; }, expectedPath: '/items/0/question' },
            { name: 'probeStage on a practice item', mutate: (pack) => { pack.items[0].probeStage = 'day-7'; }, expectedPath: '/items/0' },
            { name: 'far distance on a practice item', mutate: (pack) => { pack.items[0].transferDistance = 'far'; }, expectedPath: '/items/0/transferDistance' },
            { name: 'coaching entry with an extra key', mutate: (pack) => { (Object.values(pack.items[0].distractorFeedback as Loose)[0] as Loose).score = 1; }, expectedPath: 'REGEX:^\\/items\\/0\\/distractorFeedback\\/[^/]+\\/score$' },
            { name: 'unreviewed measurement item', mutate: (pack) => { pack.items[probeIndex].reviewerStatus = 'unreviewed'; }, expectedPath: `/items/${probeIndex}/reviewerStatus` },
            { name: 'delayed-probe without probeStage', mutate: (pack) => { delete pack.items[probeIndex].probeStage; }, expectedPath: `/items/${probeIndex}` },
            { name: 'date-only createdAt', mutate: (pack) => { pack.createdAt = '2026-12-08'; }, expectedPath: '/createdAt' }
        ];
        mutations.forEach(({ mutate, expectedPath }) => {
            const pack = parseLoosePack(serializeUnitPack(STARTER_UNIT_PACKS[0].pack));
            mutate(pack);
            const issues = evaluateJsonSchemaSubset(pack, SCHEMA);
            expect(issues.length).toBeGreaterThan(0);
            if (expectedPath.startsWith('REGEX:')) {
                const pattern = new RegExp(expectedPath.slice('REGEX:'.length));
                expect(issues.some((issue) => pattern.test(issue.path))).toBe(true);
            } else {
                expect(issues.map((issue) => issue.path)).toContain(expectedPath);
            }
        });
    });
});

// --- Structural evaluator ------------------------------------------------------------------

describe('JSON Schema subset evaluator', () => {
    test('evaluates the validation keywords the pack schema relies on', () => {
        const schema: JsonSchema = {
            type: 'object',
            additionalProperties: false,
            required: ['name'],
            properties: {
                name: { type: 'string', minLength: 2, maxLength: 4, pattern: '^[a-z]+$' },
                count: { type: 'integer', minimum: 1, exclusiveMaximum: 10 },
                tags: { type: 'array', minItems: 1, uniqueItems: true, items: { type: 'string' } }
            }
        };
        expect(evaluateJsonSchemaSubset({ name: 'ab', count: 1, tags: ['x'] }, schema)).toEqual([]);
        expect(evaluateJsonSchemaSubset({ name: 'ab', count: 10, tags: ['x', 'x'], extra: 1 }, schema).map((issue) => issue.keyword).sort()).toEqual(['additionalProperties', 'exclusiveMaximum', 'uniqueItems']);
        expect(evaluateJsonSchemaSubset({ count: 1 }, schema)).toEqual([expect.objectContaining({ path: '', keyword: 'required', message: 'missing required property "name"' })]);
        expect(evaluateJsonSchemaSubset({ name: 'ab', count: 1.5 }, schema).map((issue) => issue.keyword)).toEqual(['type']);
        expect(evaluateJsonSchemaSubset({ name: 'ab', count: 1, tags: [] }, schema).map((issue) => issue.keyword)).toEqual(['minItems']);
    });

    test('counts string length in code points, applies $ref with siblings, oneOf, not and if/then/else', () => {
        const schema: JsonSchema = {
            $defs: { text: { type: 'string' }, kind: { enum: ['a', 'b'] } },
            type: 'object',
            properties: {
                label: { $ref: '#/$defs/text', maxLength: 2 },
                kind: { $ref: '#/$defs/kind' }
            },
            required: ['kind'],
            allOf: [
                { if: { properties: { kind: { const: 'a' } }, required: ['kind'] }, then: { required: ['label'] }, else: { not: { required: ['label'] } } }
            ],
            oneOf: [{ properties: { kind: { const: 'a' } } }, { properties: { kind: { const: 'b' } } }]
        };
        // Two emoji are two code points (four UTF-16 units): JSON Schema counts code points, so this passes …
        expect(evaluateJsonSchemaSubset({ kind: 'a', label: '\u{1F600}\u{1F600}' }, schema)).toEqual([]);
        // … and three are one too many.
        expect(evaluateJsonSchemaSubset({ kind: 'a', label: '\u{1F600}\u{1F600}\u{1F600}' }, schema).map((issue) => issue.keyword)).toEqual(['maxLength']);
        expect(evaluateJsonSchemaSubset({ kind: 'a' }, schema).map((issue) => issue.keyword)).toEqual(['required']);
        expect(evaluateJsonSchemaSubset({ kind: 'b', label: 'x' }, schema).map((issue) => issue.keyword)).toEqual(['not']);
        expect(evaluateJsonSchemaSubset({ kind: 'c' }, schema).map((issue) => issue.keyword)).toEqual(['enum', 'oneOf']);
    });

    test('treats annotation keywords (including format) as non-asserting, but throws on a keyword it does not implement', () => {
        expect(evaluateJsonSchemaSubset('not a date', { type: 'string', format: 'date-time', title: 'x', description: 'y', examples: ['z'] })).toEqual([]);
        expect(() => evaluateJsonSchemaSubset(1, { type: 'number', unevaluatedProperties: false })).toThrow(UnsupportedJsonSchemaKeywordError);
        expect(findUnsupportedJsonSchemaKeywords({ type: 'object', properties: { a: { prefixItems: [] } } })).toEqual([{ keyword: 'prefixItems', schemaPath: '#/properties/a/prefixItems' }]);
        expect(findUnsupportedJsonSchemaKeywords({ $defs: { x: { dependentRequired: {} } } })).toEqual([{ keyword: 'dependentRequired', schemaPath: '#/$defs/x/dependentRequired' }]);
    });

    test('jsonValuesEqual is structural (key order and object identity do not matter)', () => {
        expect(jsonValuesEqual({ a: 1, b: [1, { c: 'x' }] }, { b: [1, { c: 'x' }], a: 1 })).toBe(true);
        expect(jsonValuesEqual({ a: 1 }, { a: 1, b: undefined })).toBe(false);
        expect(jsonValuesEqual([1, 2], [2, 1])).toBe(false);
        expect(jsonValuesEqual('1', 1)).toBe(false);
    });
});

// --- validatePackDocument ------------------------------------------------------------------

describe('validatePackDocument', () => {
    test('passes the spec example with zero findings of any kind, with and without the schema', () => {
        const withSchema = validatePackDocument(readSpecExample(), 'example.wqpack.json', { schema: SCHEMA });
        expect(withSchema).toEqual({
            sourceLabel: 'example.wqpack.json',
            valid: true,
            packId: 'example-synthetic-lesson',
            title: 'Weekend Past Tense: A Minimal Example',
            itemCount: 3,
            ...zeroFindings,
            measurement: expect.objectContaining({ packCount: 1, itemCount: 3, complete: false }),
            filledMeasurementSlots: 3,
            totalMeasurementSlots: 28,
            reviewerStatus: 'educator-approved',
            schemaChecked: true
        });
        expect(withSchema.measurement.objectives).toHaveLength(7);
        expect(withSchema.measurement.objectives.map((entry) => entry.missingSlots.length)).toEqual([3, 2, 4, 4, 4, 4, 4]);
        const withoutSchema = validatePackDocument(readSpecExample(), 'example.wqpack.json');
        expect(withoutSchema.schemaChecked).toBe(false);
        expect(withoutSchema.schemaErrors).toEqual([]);
        expect(withoutSchema.valid).toBe(true);
        expect(PACK_MEASUREMENT_SLOT_TOTAL).toBe(28);
        expect(PACK_MEASUREMENT_SLOT_TOTAL).toBe(GOLD_SEAL_SLOT_TOTAL);
        expect(PACK_MEASUREMENT_SLOT_TOTAL).toBe(LEARNING_OBJECTIVES.length * MEASUREMENT_SLOTS.length);
    });

    test('is deterministic and JSON-round-trips (no undefined keys, Sets or timestamps leak into the report)', () => {
        const first = validatePackDocument(readSpecExample(), 'x', { schema: SCHEMA });
        expect(JSON.stringify(validatePackDocument(readSpecExample(), 'x', { schema: SCHEMA }))).toBe(JSON.stringify(first));
        expect(JSON.parse(JSON.stringify(first))).toEqual(first);
        const broken = validatePackDocument('{', 'x', { schema: SCHEMA });
        expect(JSON.parse(JSON.stringify(broken))).toEqual(broken);
    });

    test('rejects malformed JSON, oversized input, wrong format/version and too few items with the loader error codes', () => {
        expect(validatePackDocument('{ not json', 'bad.wqpack.json', { schema: SCHEMA })).toEqual(expect.objectContaining({ valid: false, itemCount: 0, errors: ['invalid-json'], schemaErrors: [], filledMeasurementSlots: 0 }));
        const oversized = `${' '.repeat(MAX_UNIT_PACK_JSON_CHARS + 1)}{"format":"${UNIT_PACK_FORMAT}"}`;
        expect(validatePackDocument(oversized, 'big.wqpack.json').errors).toEqual([`too-large:${oversized.length}`]);
        const wrongVersion = parseLoosePack(readSpecExample());
        wrongVersion.format = 'something-else';
        wrongVersion.version = 2;
        expect(validatePackDocument(JSON.stringify(wrongVersion), 'v.wqpack.json').errors).toEqual(['unsupported-format', 'unsupported-version']);
        const twoItems = parseLoosePack(readSpecExample());
        twoItems.items = twoItems.items.slice(0, 2);
        const twoItemsReport = validatePackDocument(JSON.stringify(twoItems), 'two.wqpack.json', { schema: SCHEMA });
        expect(twoItemsReport.errors).toEqual(['too-few-items:2']);
        expect(twoItemsReport.schemaErrors).toEqual(['/items: must have at least 3 items (found 2)']);
        expect(twoItemsReport.valid).toBe(false);
        expect(hintForLoaderError('too-few-items:2')).toBe('A pack needs at least 3 items.');
        expect(hintForLoaderError('invalid-json')).toBe('The file is not valid JSON.');
    });

    test('rejects an answer-leaking grammar stem: the item is quarantined and the report fails even when enough items survive', () => {
        const three = parseLoosePack(readSpecExample());
        three.items[0].question = 'Yesterday, Mia visited the museum. Choose the correct past-tense verb.';
        const threeReport = validatePackDocument(JSON.stringify(three), 'leak.wqpack.json', { schema: SCHEMA });
        expect(threeReport.valid).toBe(false);
        expect(threeReport.errors).toEqual(['too-few-valid-items:2']);
        expect(threeReport.quarantined).toEqual([{ index: 0, itemId: 'past-visit-choice', reason: 'answer-leaking-stem' }]);

        // With a fourth item the loader still accepts the pack, but an authoring validator must not
        // call a file that silently loses an item "valid".
        const four = parseLoosePack(readSpecExample());
        four.items.push({ ...four.items[0], id: 'past-visit-second', itemFamilyId: 'family_past_regular_visit_2', contextId: 'example_past_visit_context_2' });
        four.items[0].question = 'Yesterday, Mia visited the museum. Choose the correct past-tense verb.';
        const fourReport = validatePackDocument(JSON.stringify(four), 'leak.wqpack.json', { schema: SCHEMA });
        expect(fourReport.errors).toEqual([]);
        expect(fourReport.schemaErrors).toEqual([]);
        expect(fourReport.quarantined).toEqual([{ index: 0, itemId: 'past-visit-choice', reason: 'answer-leaking-stem' }]);
        expect(fourReport.itemCount).toBe(3);
        expect(fourReport.valid).toBe(false);
    });

    test('rejects a hint that prints the answer (a leak the loader does not see) and a supported measurement item as blocking sign-off issues', () => {
        const leakyHint = parseLoosePack(readSpecExample());
        leakyHint.items[0].hint = 'The answer is visited.';
        const hintReport = validatePackDocument(JSON.stringify(leakyHint), 'hint.wqpack.json', { schema: SCHEMA });
        expect(hintReport.errors).toEqual([]);
        expect(hintReport.quarantined).toEqual([]);
        expect(hintReport.blockingSignOffIssues).toEqual([
            { itemId: 'past-visit-choice', checkId: 'no-hint-leak', detail: expect.stringContaining('visited') }
        ]);
        expect(hintReport.valid).toBe(false);

        const supported = parseLoosePack(readSpecExample());
        supported.items[2].supportLevel = 1;
        const measurementReport = validatePackDocument(JSON.stringify(supported), 'supported.wqpack.json', { schema: SCHEMA });
        expect(measurementReport.blockingSignOffIssues.map((issue) => issue.checkId)).toEqual(['measurement-context']);
        expect(measurementReport.valid).toBe(false);
        expect(isBlockingSignOffCheck('measurement-context')).toBe(true);
        expect(ITEM_QUALITY_CHECK_IDS.filter((id) => !isBlockingSignOffCheck(id))).toEqual(['distractor-coaching', 'gremlin-tagged']);
    });

    test('rejects an unreviewed measurement item as a pack-level error and a schema violation', () => {
        const pack = parseLoosePack(readSpecExample());
        pack.items[2].reviewerStatus = 'unreviewed';
        const report = validatePackDocument(JSON.stringify(pack), 'unreviewed.wqpack.json', { schema: SCHEMA });
        expect(report.errors).toEqual(['unreviewed-measurement-item:2:past-play-day-1']);
        expect(report.schemaErrors).toEqual(['/items/2/reviewerStatus: must be one of "system-reviewed", "educator-approved", "educator-edited"']);
        expect(report.valid).toBe(false);
        expect(report.itemCount).toBe(0);
        expect(hintForLoaderError('unreviewed-measurement-item:2:past-play-day-1')).toBe('A Memory Echo (delayed-probe) or Transfer item must be system-reviewed, educator-approved or educator-edited.');
    });

    test('rejects a forbidden PII/secret key anywhere in the document', () => {
        FORBIDDEN_PACK_KEYS.forEach((key) => {
            const pack = parseLoosePack(readSpecExample());
            (pack.items[1].interactionPayload as Loose)[key] = 'x';
            const report = validatePackDocument(JSON.stringify(pack), 'pii.wqpack.json');
            expect(report.valid).toBe(false);
            expect(report.errors).toEqual([`forbidden-key:${key}@$.items[1].interactionPayload`]);
        });
    });

    test('catches e-mail addresses and phone numbers in item text, pack text and payload text with their JSON Pointer, without blocking', () => {
        const pack = parseLoosePack(readSpecExample());
        pack.items[0].explanation = 'Ask mia@example.com if unsure.';
        pack.title = 'Call 138 0013 8000 for help';
        pack.items[1].sourceContextSpan = 'Ring +44 20 7946 0958 at noon.';
        (pack.items[1].interactionPayload as Loose).correctFix = '555-123-4567';
        pack.items[0].distractorFeedback = { visits: { tip: 'leo@example.org wrote this.', tipZh: 'x' } };
        const report = validatePackDocument(JSON.stringify(pack), 'pii-text.wqpack.json', { schema: SCHEMA });
        expect(report.privacyWarnings).toEqual([
            { path: '/title', field: 'title', reasons: ['phone'] },
            { path: '/items/0/explanation', field: 'explanation', reasons: ['email'] },
            { path: '/items/0/distractorFeedback/visits/tip', field: 'distractorFeedback.tip', reasons: ['email'] },
            { path: '/items/1/sourceContextSpan', field: 'sourceContextSpan', reasons: ['phone'] },
            { path: '/items/1/interactionPayload/correctFix', field: 'interactionPayload.correctFix', reasons: ['phone'] }
        ]);
        expect(report.valid).toBe(true);
        expect(summarizePackValidation([report], { strict: true }).passed).toBe(false);
        expect(summarizePackValidation([report]).passed).toBe(true);
    });

    test('collectPackTextSlots scans only author- or learner-facing text (never ids, enums or timestamps), in document order', () => {
        const slots = collectPackTextSlots(parseLoosePack(readSpecExample()));
        expect(slots.map((slot) => slot.path)).toEqual([
            '/title',
            '/titleZh',
            '/description',
            '/items/0/question',
            '/items/0/hint',
            '/items/0/explanation',
            '/items/0/sourceContextSpan',
            '/items/0/correctAnswer',
            '/items/0/options/0',
            '/items/0/options/1',
            '/items/0/options/2',
            '/items/0/options/3',
            '/items/0/distractorFeedback/visits/tip',
            '/items/0/distractorFeedback/visits/tipZh',
            '/items/0/distractorFeedback/visit/tip',
            '/items/0/distractorFeedback/visit/tipZh',
            '/items/0/distractorFeedback/visiting/tip',
            '/items/0/distractorFeedback/visiting/tipZh',
            '/items/1/question',
            '/items/1/hint',
            '/items/1/explanation',
            '/items/1/sourceContextSpan',
            '/items/1/correctAnswer',
            '/items/1/options/0',
            '/items/1/options/1',
            '/items/1/options/2',
            '/items/1/options/3',
            '/items/1/distractorFeedback/walk/tip',
            '/items/1/distractorFeedback/walk/tipZh',
            '/items/1/distractorFeedback/walked/tip',
            '/items/1/distractorFeedback/walked/tipZh',
            '/items/1/distractorFeedback/walking/tip',
            '/items/1/distractorFeedback/walking/tipZh',
            '/items/1/interactionPayload/tokens/0',
            '/items/1/interactionPayload/tokens/1',
            '/items/1/interactionPayload/tokens/2',
            '/items/1/interactionPayload/tokens/3',
            '/items/1/interactionPayload/tokens/4',
            '/items/1/interactionPayload/tokens/5',
            '/items/1/interactionPayload/tokens/6',
            '/items/1/interactionPayload/tokens/7',
            '/items/1/interactionPayload/correctFix',
            '/items/1/interactionPayload/fixOptions/0',
            '/items/1/interactionPayload/fixOptions/1',
            '/items/1/interactionPayload/fixOptions/2',
            '/items/2/question',
            '/items/2/explanation',
            '/items/2/sourceContextSpan',
            '/items/2/correctAnswer',
            '/items/2/options/0',
            '/items/2/options/1',
            '/items/2/options/2',
            '/items/2/options/3',
            '/items/2/distractorFeedback/plays/tip',
            '/items/2/distractorFeedback/plays/tipZh',
            '/items/2/distractorFeedback/play/tip',
            '/items/2/distractorFeedback/play/tipZh',
            '/items/2/distractorFeedback/playing/tip',
            '/items/2/distractorFeedback/playing/tipZh'
        ]);
        expect(slots.some((slot) => slot.path.includes('createdAt') || slot.path.includes('contextId') || slot.path.includes('skillTag'))).toBe(false);
        expect(slots.every((slot) => slot.text.length > 0)).toBe(true);
        // A school year is a known false positive of the phone pattern; a date-time never reaches the scan.
        expect(collectPackTextSlots({ createdAt: '2026-12-08T00:00:00.000Z', items: [] })).toEqual([]);
        const year = parseLoosePack(readSpecExample());
        year.items[0].hint = 'School year 2024-2025.';
        expect(validatePackDocument(JSON.stringify(year), 'year.wqpack.json').privacyWarnings).toEqual([
            { path: '/items/0/hint', field: 'hint', reasons: ['phone'] }
        ]);
    });

    test('reports missing or partial bilingual coaching as an advisory (never a veto) and resolves a missing Gremlin from the objective', () => {
        const pack = parseLoosePack(readSpecExample());
        delete pack.items[0].distractorFeedback;
        delete pack.items[0].gremlinId;
        const report = validatePackDocument(JSON.stringify(pack), 'advisory.wqpack.json', { schema: SCHEMA });
        expect(report.valid).toBe(true);
        expect(report.blockingSignOffIssues).toEqual([]);
        expect(report.advisorySignOffWarnings).toEqual([
            expect.objectContaining({ itemId: 'past-visit-choice', checkId: 'distractor-coaching', detail: expect.stringContaining('0 of 3') })
        ]);
        expect(summarizePackValidation([report]).passed).toBe(true);
        expect(summarizePackValidation([report], { strict: true }).passed).toBe(false);

        const partial = parseLoosePack(readSpecExample());
        delete ((partial.items[0].distractorFeedback as Loose).visits as Loose).tipZh;
        const partialReport = validatePackDocument(JSON.stringify(partial), 'partial.wqpack.json');
        expect(partialReport.advisorySignOffWarnings).toEqual([
            expect.objectContaining({ itemId: 'past-visit-choice', checkId: 'distractor-coaching', detail: expect.stringContaining('2 of 3') })
        ]);
        expect(partialReport.valid).toBe(true);
    });

    test('a malformed interaction payload is a loader fallback without the schema and a hard schema violation with it', () => {
        const pack = parseLoosePack(readSpecExample());
        (pack.items[1].interactionPayload as Loose).bugIndex = 99;
        const json = JSON.stringify(pack);
        const withoutSchema = validatePackDocument(json, 'payload.wqpack.json');
        expect(withoutSchema.valid).toBe(true);
        expect(withoutSchema.warnings).toEqual(['item present-walk-spot-fix: malformed interactionPayload dropped']);
        expect(summarizePackValidation([withoutSchema], { strict: true }).passed).toBe(false);
        const withSchema = validatePackDocument(json, 'payload.wqpack.json', { schema: SCHEMA });
        expect(withSchema.valid).toBe(false);
        expect(withSchema.schemaErrors).toEqual([expect.stringMatching(/^\/items\/1\/interactionPayload: must match exactly one of 4 branches/)]);
    });

    test('a reduced authoring form that relies on loader defaults is reported as a schema violation, item by item', () => {
        const pack = parseLoosePack(readSpecExample());
        delete pack.items[0].skillTag;
        delete pack.items[0].contextId;
        delete pack.items[1].attemptKind;
        const report = validatePackDocument(JSON.stringify(pack), 'reduced.wqpack.json', { schema: SCHEMA });
        expect(report.errors).toEqual([]);
        expect(report.quarantined).toEqual([]);
        expect(report.schemaErrors).toEqual([
            '/items/0: missing required property "skillTag"',
            '/items/0: missing required property "contextId"',
            '/items/1: missing required property "attemptKind"'
        ]);
        expect(report.valid).toBe(false);
    });

    test('quarantines a broken answer key and a duplicate item id, naming the item and the reason', () => {
        const uniqueFourth = (pack: LoosePack): void => {
            pack.items.push({ ...pack.items[0], id: 'past-visit-second', itemFamilyId: 'family_past_regular_visit_2', contextId: 'example_past_visit_context_2' });
        };
        const brokenKey = parseLoosePack(readSpecExample());
        uniqueFourth(brokenKey);
        // correctIndex names "walk" while correctAnswer says "walks": a key the learner could never match.
        brokenKey.items[1].correctIndex = 1;
        const brokenReport = validatePackDocument(JSON.stringify(brokenKey), 'key.wqpack.json', { schema: SCHEMA });
        expect(brokenReport.valid).toBe(false);
        expect(brokenReport.errors).toEqual([]);
        expect(brokenReport.schemaErrors).toEqual([]);
        expect(brokenReport.quarantined).toEqual([{ index: 1, itemId: 'present-walk-spot-fix', reason: 'answer-key-mismatch' }]);
        expect(brokenReport.blockingSignOffIssues).toEqual([]);
        expect(brokenReport.itemCount).toBe(3);

        const duplicate = parseLoosePack(readSpecExample());
        duplicate.items.push({ ...duplicate.items[0] });
        const duplicateReport = validatePackDocument(JSON.stringify(duplicate), 'dup.wqpack.json', { schema: SCHEMA });
        expect(duplicateReport.valid).toBe(false);
        expect(duplicateReport.quarantined).toEqual([{ index: 3, itemId: 'past-visit-choice', reason: 'duplicate-item-id' }]);
        expect(duplicateReport.itemCount).toBe(3);
    });

    test('validatePackDocuments combines the measurement coverage of every surviving pack and counts warnings across reports', () => {
        const run = validatePackDocuments(
            [
                { rawJson: readSpecExample(), sourceLabel: 'a.wqpack.json' },
                { rawJson: '{', sourceLabel: 'b.wqpack.json' }
            ],
            { schema: SCHEMA }
        );
        expect(run.valid).toBe(false);
        expect(run.reports.map((report) => report.sourceLabel)).toEqual(['a.wqpack.json', 'b.wqpack.json']);
        expect(run.coverage).toEqual(expect.objectContaining({ packCount: 1, itemCount: 3, complete: false }));
        expect(run.coverage.packs).toEqual([expect.objectContaining({ packId: 'example-synthetic-lesson' })]);
        expect(run.warningCount).toBe(0);
        expect(validatePackDocuments([], { schema: SCHEMA }).valid).toBe(false);
    });
});

// --- validateBuiltinStarterLibrary ---------------------------------------------------------

describe('validateBuiltinStarterLibrary', () => {
    test('all 6 built-in chapters pass with 0 errors, 0 schema violations, 0 quarantined items, 0 blocking issues, 0 privacy warnings, 0 loader warnings and 28/28 coverage', () => {
        const library = validateBuiltinStarterLibrary({ schema: SCHEMA });
        expect(library.valid).toBe(true);
        expect(library.reports).toHaveLength(6);
        expect(library.reports.map((report) => report.sourceLabel)).toEqual(STARTER_UNIT_PACKS.map((meta) => `builtin/${meta.pack.packId}`));
        library.reports.forEach((report) => {
            expect(report).toEqual(expect.objectContaining({ valid: true, schemaChecked: true, errors: [], schemaErrors: [], quarantined: [], blockingSignOffIssues: [], privacyWarnings: [], warnings: [] }));
            expect(report.itemCount).toBeGreaterThan(0);
            expect(report.reviewerStatus).toBe('system-reviewed');
            expect(report.totalMeasurementSlots).toBe(28);
        });
        expect(library.libraryCoverage).toEqual(expect.objectContaining({ complete: true, packCount: 6, itemCount: STARTER_UNIT_PACK_ITEM_COUNT, missingSlots: [] }));
        expect(library.libraryCoverage.itemCount).toBe(124);
        expect(28 - library.libraryCoverage.missingSlots.length).toBe(28);
    });

    test('advisories: both Bridge chapters pass every advisory, and the Foundations chapters miss only bilingual coaching (pinned content gap, not a validator bug)', () => {
        // Known truth, also pinned by educatorSignOff.test.ts: Chapters 1–4 do not coach every
        // wrong option bilingually (Sentence Builders, Listen First and Evidence Highlight items
        // carry no `distractorFeedback`). The counts below are deliberate so that adding coaching
        // updates them consciously; they must never grow.
        const library = validateBuiltinStarterLibrary({ schema: SCHEMA });
        const advisoryCounts = library.reports.map((report) => report.advisorySignOffWarnings.length);
        expect(advisoryCounts).toEqual([15, 8, 8, 2, 0, 0]);
        library.reports.forEach((report) => {
            expect(report.advisorySignOffWarnings.every((issue) => issue.checkId === 'distractor-coaching')).toBe(true);
        });
        BRIDGE_UNIT_PACKS.forEach((meta) => {
            expect(library.reports.find((report) => report.sourceLabel === `builtin/${meta.pack.packId}`)?.advisorySignOffWarnings).toEqual([]);
        });
        FOUNDATIONS_UNIT_PACKS.forEach((meta) => {
            expect(library.reports.find((report) => report.sourceLabel === `builtin/${meta.pack.packId}`)?.advisorySignOffWarnings.length).toBeGreaterThan(0);
        });
        // Hence: the library is valid, and strict mode fails on exactly those 33 advisories.
        expect(summarizePackValidation(library.reports).passed).toBe(true);
        const strict = summarizePackValidation(library.reports, { strict: true });
        expect(strict).toEqual({ passed: false, valid: true, hardFailureCount: 0, warningCount: 33, strict: true });
    });

    test('works without a schema (schemaChecked false) and is deterministic across calls', () => {
        const first = validateBuiltinStarterLibrary();
        expect(first.valid).toBe(true);
        expect(first.reports.every((report) => !report.schemaChecked && report.schemaErrors.length === 0)).toBe(true);
        expect(JSON.stringify(validateBuiltinStarterLibrary({ schema: SCHEMA }))).toBe(JSON.stringify(validateBuiltinStarterLibrary({ schema: SCHEMA })));
    });

    test('builtinStarterPackInputs hands the CLI the serialized chapters in catalogue order', () => {
        const inputs = builtinStarterPackInputs();
        expect(inputs.map((input) => input.sourceLabel)).toEqual(STARTER_UNIT_PACKS.map((meta) => `builtin/${meta.pack.packId}`));
        inputs.forEach((input, index) => {
            const parsed = parseUnitPackJson(input.rawJson);
            expect(parsed.valid).toBe(true);
            expect(parsed.pack).toEqual(STARTER_UNIT_PACKS[index].pack as ReviewedUnitPack);
        });
    });
});

// --- formatPackValidationMarkdown ----------------------------------------------------------

describe('formatPackValidationMarkdown', () => {
    test('renders the built-in library run with the 28/28 verdict, per-chapter sections and the coverage table', () => {
        const library = validateBuiltinStarterLibrary({ schema: SCHEMA });
        const markdown = formatPackValidationMarkdown(library.reports, library.libraryCoverage);
        expect(markdown).toContain('# Pack Validation Report');
        expect(markdown).toContain('- packs: 6 · valid: 6 · invalid: 0');
        expect(markdown).toContain('- hard failures: loader errors 0 · schema 0 · quarantined items 0 · blocking sign-off 0');
        expect(markdown).toContain('- warnings: advisory sign-off 33 · privacy 0 · loader fallback 0');
        expect(markdown).toContain('- combined measurement slots: 28 / 28 (complete) across 6 pack(s)');
        expect(markdown).toContain('- result: PASS');
        expect(markdown).toContain('## ✓ PASS · builtin/golden-lost-clockwork-library');
        expect(markdown).toContain('- items: 23 · reviewer: system-reviewed · measurement slots: 13 / 28');
        expect(markdown).toContain('- advisory sign-off (15)');
        expect(markdown).toContain('`past-played-spot-fix` distractor-coaching — ');
        LEARNING_OBJECTIVES.forEach((objective) => expect(markdown).toContain(`\`${objective.objectiveId}\``));
        expect(markdown).toContain('| **Totals** | 85 | 13 | 11 | 15 | — |');
        expect(formatPackValidationMarkdown(library.reports, library.libraryCoverage, { strict: true })).toContain('- result: FAIL — 33 warning(s) under --strict');
        expect(formatPackValidationMarkdown(library.reports, library.libraryCoverage)).not.toContain('FAIL');
    });

    test('renders every finding category with its hint for a failing pack', () => {
        const broken = parseLoosePack(readSpecExample());
        broken.items[0].hint = 'The answer is visited.';
        broken.items[1].explanation = 'Write to leo@example.org.';
        delete broken.items[2].distractorFeedback;
        const reports = [
            validatePackDocument('{', 'broken.wqpack.json', { schema: SCHEMA }),
            validatePackDocument(JSON.stringify(broken), 'edited.wqpack.json', { schema: SCHEMA })
        ];
        const markdown = formatPackValidationMarkdown(reports, validatePackDocuments([{ rawJson: JSON.stringify(broken), sourceLabel: 'x' }]).coverage);
        expect(markdown).toContain('- packs: 2 · valid: 0 · invalid: 2');
        expect(markdown).toContain('- result: FAIL — 2 hard failure(s)');
        expect(markdown).toContain('## ✗ FAIL · broken.wqpack.json');
        expect(markdown).toContain('- loader errors (1)');
        expect(markdown).toContain('  - `invalid-json` — The file is not valid JSON.');
        expect(markdown).toContain('## ✗ FAIL · edited.wqpack.json');
        expect(markdown).toContain('- blocking sign-off (1)');
        expect(markdown).toContain('`past-visit-choice` no-hint-leak — ');
        expect(markdown).toContain('- advisory sign-off (1)');
        expect(markdown).toContain('`past-play-day-1` distractor-coaching — ');
        expect(markdown).toContain('- privacy (1)');
        expect(markdown).toContain('`/items/1/explanation` (explanation): email');
        // Sparse coverage lists are capped.
        expect(markdown).toContain(', +');
    });
});

// --- docs/WQPACK_SPEC.md -------------------------------------------------------------------

describe('docs/WQPACK_SPEC.md', () => {
    const markdown = readFileSync(SPEC_PATH, 'utf8');

    test('the minimal example is a real, strict-clean pack: 3 items (the loader minimum), zero findings of any kind', () => {
        const report = validatePackDocument(readSpecExample(), 'example.wqpack.json', { schema: SCHEMA });
        expect(report).toEqual(expect.objectContaining({ valid: true, itemCount: 3, ...zeroFindings }));
        expect(summarizePackValidation([report], { strict: true }).passed).toBe(true);
        // A two-item file is not valid, which is why the example has three items.
        const two = parseLoosePack(readSpecExample());
        two.items = two.items.slice(0, 2);
        expect(validatePackDocument(JSON.stringify(two), 'two.wqpack.json').valid).toBe(false);
    });

    test('names every canonical id and the CLI, so the spec cannot drift from the registries silently', () => {
        LEARNING_OBJECTIVES.forEach((objective) => {
            expect(markdown).toContain(`\`${objective.objectiveId}\``);
            expect(markdown).toContain(objective.title);
        });
        GREMLINS.forEach((gremlin) => expect(markdown).toContain(`\`${gremlin.id}\``));
        INTERACTION_KINDS.forEach((kind) => expect(markdown).toContain(`\`${kind}\``));
        expect(markdown).toContain('schemas/wqpack.v1.schema.json');
        expect(markdown).toContain('npm run validate:pack -- --builtin');
        expect(markdown).toContain('npm run validate:pack -- … --strict');
        expect(markdown).toContain('JSON Schema Draft 2020-12');
        FORBIDDEN_PACK_KEYS.forEach((key) => expect(markdown).toContain(`\`${key}\``));
    });
});

// --- CLI (`npm run validate:pack`) --------------------------------------------------------

const CLI = path.join(ROOT, 'scripts', 'validate-pack.mjs');
const REGISTER = path.join(ROOT, 'scripts', 'lib', 'register-ts-loader.mjs');
const CLI_TIMEOUT_MS = 90_000;

/** Runs the real CLI in a child Node process (the same `node --import … scripts/validate-pack.mjs` the npm script runs; `--import` needs a file URL for an absolute path on Windows). */
function runCli(args: string[]): { status: number; stdout: string; stderr: string } {
    const result = spawnSync(process.execPath, ['--import', pathToFileURL(REGISTER).href, CLI, ...args], { cwd: ROOT, encoding: 'utf8' });
    return { status: result.status ?? -1, stdout: result.stdout, stderr: result.stderr };
}

describe('validate:pack CLI', () => {
    let tempDir: string;
    const writePack = (name: string, json: string): string => {
        const file = path.join(tempDir, name);
        writeFileSync(file, json);
        return file;
    };

    beforeAll(() => {
        tempDir = mkdtempSync(path.join(os.tmpdir(), 'wqpack-validate-'));
    });

    afterAll(() => {
        rmSync(tempDir, { recursive: true, force: true });
    });

    test('the npm script points at the CLI through the shared zero-dependency TypeScript loader', () => {
        const pkg = JSON.parse(execFileSync(process.execPath, ['-e', 'process.stdout.write(JSON.stringify(require("./package.json").scripts["validate:pack"]))'], { cwd: ROOT, encoding: 'utf8' })) as string;
        expect(pkg).toBe('node --import ./scripts/lib/register-ts-loader.mjs ./scripts/validate-pack.mjs');
    });

    test('--help prints the usage and exits 0', () => {
        const run = runCli(['--help']);
        expect(run.status).toBe(0);
        expect(run.stderr).toBe('');
        expect(run.stdout).toContain('Usage: npm run validate:pack -- [--builtin] [--json] [--strict] [--help] [<pack.wqpack.json> ...]');
        expect(run.stdout).toContain('Exit codes: 0 all valid · 1 validation failure (or a warning under --strict) · 2 usage error or unreadable file');
    }, CLI_TIMEOUT_MS);

    test('--builtin validates all 6 built-in chapters and the 28/28 library coverage as Markdown, exit 0', () => {
        const run = runCli(['--builtin']);
        expect(run.stderr).toBe('');
        expect(run.status).toBe(0);
        expect(run.stdout).toContain('# Pack Validation Report');
        expect(run.stdout).toContain('- packs: 6 · valid: 6 · invalid: 0');
        expect(run.stdout).toContain('- combined measurement slots: 28 / 28 (complete) across 6 pack(s)');
        expect(run.stdout).toContain('- result: PASS');
        STARTER_UNIT_PACKS.forEach((meta) => expect(run.stdout).toContain(`## ✓ PASS · builtin/${meta.pack.packId}`));
        expect(run.stdout).toContain('| **Totals** | 85 | 13 | 11 | 15 | — |');
    }, CLI_TIMEOUT_MS);

    test('--builtin --json emits the same deterministic report as the pure engine, exit 0', () => {
        const run = runCli(['--builtin', '--json']);
        expect(run.stderr).toBe('');
        expect(run.status).toBe(0);
        const output = JSON.parse(run.stdout) as { format: string; version: number; schema: string; strict: boolean; passed: boolean; valid: boolean; hardFailureCount: number; warningCount: number; packCount: number; coverage: unknown; reports: PackValidationReport[] };
        expect(output.format).toBe(PACK_VALIDATION_FORMAT);
        expect(output.version).toBe(PACK_VALIDATION_VERSION);
        expect(output.schema).toBe('schemas/wqpack.v1.schema.json');
        expect(output.strict).toBe(false);
        expect(output.passed).toBe(true);
        expect(output.valid).toBe(true);
        expect(output.hardFailureCount).toBe(0);
        expect(output.warningCount).toBe(33);
        expect(output.packCount).toBe(6);
        const library = validateBuiltinStarterLibrary({ schema: SCHEMA });
        expect(output.reports).toEqual(library.reports);
        expect(output.coverage).toEqual(library.libraryCoverage);
        // Deterministic across processes: byte-identical stdout, nothing timestamped.
        expect(runCli(['--builtin', '--json']).stdout).toBe(run.stdout);
    }, CLI_TIMEOUT_MS);

    test('--builtin --strict --json exits 1 because Chapters 1–4 carry advisory coaching gaps (valid stays true)', () => {
        const run = runCli(['--builtin', '--strict', '--json']);
        expect(run.status).toBe(1);
        expect(run.stderr).toContain('validate:pack FAILED: 33 warning(s) under --strict');
        const output = JSON.parse(run.stdout) as { strict: boolean; passed: boolean; valid: boolean; warningCount: number };
        expect(output).toEqual(expect.objectContaining({ strict: true, passed: false, valid: true, warningCount: 33 }));
    }, CLI_TIMEOUT_MS);

    test('validates external files: a clean pack passes (also --strict), an answer-leaking pack exits 1, an advisory-only pack fails only under --strict', () => {
        const clean = writePack('clean.wqpack.json', readSpecExample());
        const cleanRun = runCli([clean, '--strict', '--json']);
        expect(cleanRun.stderr).toBe('');
        expect(cleanRun.status).toBe(0);
        expect(JSON.parse(cleanRun.stdout)).toEqual(expect.objectContaining({ passed: true, valid: true, hardFailureCount: 0, warningCount: 0, packCount: 1 }));

        const leaking = parseLoosePack(readSpecExample());
        leaking.items.push({ ...leaking.items[0], id: 'past-visit-second', itemFamilyId: 'family_past_regular_visit_2', contextId: 'example_past_visit_context_2' });
        leaking.items[0].question = 'Yesterday, Mia visited the museum. Choose the correct past-tense verb.';
        const leakingFile = writePack('leaking.wqpack.json', JSON.stringify(leaking));
        const leakingRun = runCli([leakingFile]);
        expect(leakingRun.status).toBe(1);
        expect(leakingRun.stderr).toContain('validate:pack FAILED: 1 hard failure(s)');
        expect(leakingRun.stdout).toContain(`## ✗ FAIL · ${leakingFile}`);
        expect(leakingRun.stdout).toContain('- quarantined items (1)');
        expect(leakingRun.stdout).toContain('`#0 past-visit-choice: answer-leaking-stem` — The grammar-form stem prints its own answer');

        const advisory = parseLoosePack(readSpecExample());
        delete advisory.items[0].distractorFeedback;
        const advisoryFile = writePack('advisory.wqpack.json', JSON.stringify(advisory));
        const advisoryRun = runCli([advisoryFile, '--json']);
        expect(advisoryRun.status).toBe(0);
        expect(JSON.parse(advisoryRun.stdout)).toEqual(expect.objectContaining({ passed: true, valid: true, warningCount: 1 }));
        const advisoryStrict = runCli([advisoryFile, '--strict', '--json']);
        expect(advisoryStrict.status).toBe(1);
        expect(JSON.parse(advisoryStrict.stdout)).toEqual(expect.objectContaining({ passed: false, valid: true, warningCount: 1 }));
    }, CLI_TIMEOUT_MS * 4);

    test('usage errors exit 2 without a report: unknown flag, nothing to validate, a missing file and a directory', () => {
        const bogus = runCli(['--bogus']);
        expect(bogus.status).toBe(2);
        expect(bogus.stderr).toContain('Unknown argument: --bogus');
        expect(bogus.stdout).toBe('');
        const none = runCli(['--json']);
        expect(none.status).toBe(2);
        expect(none.stderr).toContain('Nothing to validate');
        const missing = runCli(['missing.wqpack.json']);
        expect(missing.status).toBe(2);
        expect(missing.stderr).toContain('Cannot read pack "missing.wqpack.json": file not found');
        expect(missing.stdout).toBe('');
        const directory = runCli([tempDir]);
        expect(directory.status).toBe(2);
        expect(directory.stderr).toContain('not a readable file');
        // Even next to a valid pack, an unreadable path is a usage error before anything is validated.
        const mixed = runCli([writePack('ok.wqpack.json', readSpecExample()), 'nope.wqpack.json', '--json']);
        expect(mixed.status).toBe(2);
        expect(mixed.stdout).toBe('');
    }, CLI_TIMEOUT_MS * 5);
});
