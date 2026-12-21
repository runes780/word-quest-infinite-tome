/**
 * `evaluateJsonSchemaSubset` — a zero-dependency evaluator for the JSON Schema (Draft 2020-12)
 * keyword subset used by `schemas/wqpack.v1.schema.json`.
 *
 * Why not a full validator: the repository carries no schema library and must not add one
 * (Open Pedagogy V5 guardrail), while `npm run validate:pack` still has to assert *schema
 * validity* on a plain Node 24 machine and the Jest suite has to prove that every built-in
 * chapter conforms to the published schema. So this module evaluates exactly the keywords the
 * pack schema uses and **throws** on any keyword it does not implement, instead of silently
 * skipping it and reporting a false pass. `findUnsupportedJsonSchemaKeywords` lets a test
 * assert up front that the schema stays inside the supported subset.
 *
 * Supported keywords:
 *   `$ref` (local `#` and `#/…` pointers only) · `type` · `enum` · `const` · `required` ·
 *   `properties` · `patternProperties` · `additionalProperties` · `propertyNames` ·
 *   `minProperties` / `maxProperties` · `items` (schema form) · `minItems` / `maxItems` ·
 *   `uniqueItems` · `minLength` / `maxLength` · `pattern` · `minimum` / `maximum` /
 *   `exclusiveMinimum` / `exclusiveMaximum` / `multipleOf` · `allOf` · `anyOf` · `oneOf` ·
 *   `not` · `if` / `then` / `else`.
 * Annotation keywords (`title`, `description`, `examples`, `format`, …) are ignored. Draft
 * 2020-12 defines `format` as an annotation, which is why the pack schema pairs
 * `format: "date-time"` with an explicit `pattern`.
 *
 * Pure: no I/O, no clock, no randomness. Every issue carries an RFC 6901 JSON Pointer into the
 * validated document so an author can find the exact field to fix.
 */

export interface JsonSchemaIssue {
    /** RFC 6901 JSON Pointer into the validated document (`""` is the document root). */
    path: string;
    /** The keyword that failed. */
    keyword: string;
    /** Human-readable explanation, deterministic for the same input. */
    message: string;
}

export class UnsupportedJsonSchemaKeywordError extends Error {
    readonly keyword: string;
    /** Hop path inside the schema document, e.g. `#/properties/items`. */
    readonly schemaPath: string;

    constructor(keyword: string, schemaPath: string) {
        super(`Unsupported JSON Schema keyword "${keyword}" at ${schemaPath || '(schema root)'}`);
        this.name = 'UnsupportedJsonSchemaKeywordError';
        this.keyword = keyword;
        this.schemaPath = schemaPath;
    }
}

/** Keywords that carry no validation semantics in Draft 2020-12 (annotations and metadata). */
export const JSON_SCHEMA_ANNOTATION_KEYWORDS: ReadonlySet<string> = new Set([
    '$schema',
    '$id',
    '$anchor',
    '$vocabulary',
    '$comment',
    '$defs',
    'title',
    'description',
    'examples',
    'default',
    'deprecated',
    'readOnly',
    'writeOnly',
    'format'
]);

/** Every keyword this evaluator implements (annotations included). */
export const JSON_SCHEMA_SUPPORTED_KEYWORDS: ReadonlySet<string> = new Set([
    ...JSON_SCHEMA_ANNOTATION_KEYWORDS,
    '$ref',
    'type',
    'enum',
    'const',
    'required',
    'properties',
    'patternProperties',
    'additionalProperties',
    'propertyNames',
    'minProperties',
    'maxProperties',
    'items',
    'minItems',
    'maxItems',
    'uniqueItems',
    'minLength',
    'maxLength',
    'pattern',
    'minimum',
    'maximum',
    'exclusiveMinimum',
    'exclusiveMaximum',
    'multipleOf',
    'allOf',
    'anyOf',
    'oneOf',
    'not',
    'if',
    'then',
    'else'
]);

export type JsonSchema = boolean | Record<string, unknown>;

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isJsonSchema(value: unknown): value is JsonSchema {
    return typeof value === 'boolean' || isPlainObject(value);
}

/** A keyword whose value must itself be a schema (`items`, `not`, `properties.*`, …); anything else is a malformed schema. */
function requireSchema(rule: unknown, keyword: string, schemaPath: string): JsonSchema {
    if (!isJsonSchema(rule)) {
        throw new TypeError(`Malformed JSON Schema: "${keyword}" at ${schemaPath || '(schema root)'} must be a schema (object or boolean), received ${JSON.stringify(rule)}`);
    }
    return rule;
}

function jsonTypeOf(value: unknown): string {
    if (value === null) return 'null';
    if (Array.isArray(value)) return 'array';
    return typeof value;
}

function matchesType(value: unknown, type: string): boolean {
    switch (type) {
        case 'null':
            return value === null;
        case 'boolean':
            return typeof value === 'boolean';
        case 'object':
            return isPlainObject(value);
        case 'array':
            return Array.isArray(value);
        case 'number':
            return typeof value === 'number' && Number.isFinite(value);
        case 'integer':
            return typeof value === 'number' && Number.isInteger(value);
        case 'string':
            return typeof value === 'string';
        default:
            throw new TypeError(`Unknown JSON Schema "type" value: ${type}`);
    }
}

/** Structural equality as JSON Schema defines it for `const`, `enum` and `uniqueItems`. */
export function jsonValuesEqual(a: unknown, b: unknown): boolean {
    if (a === b) return true;
    if (Array.isArray(a) || Array.isArray(b)) {
        if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
        return a.every((entry, index) => jsonValuesEqual(entry, b[index]));
    }
    if (isPlainObject(a) && isPlainObject(b)) {
        const aKeys = Object.keys(a);
        const bKeys = Object.keys(b);
        if (aKeys.length !== bKeys.length) return false;
        return aKeys.every((key) => Object.prototype.hasOwnProperty.call(b, key) && jsonValuesEqual(a[key], b[key]));
    }
    return false;
}

/** JSON Schema counts string length in Unicode code points, not UTF-16 code units. */
function codePointLength(value: string): number {
    return Array.from(value).length;
}

/** RFC 6901: `~` becomes `~0` and `/` becomes `~1` inside a pointer token. */
export function escapeJsonPointerToken(token: string): string {
    return token.replace(/~/g, '~0').replace(/\//g, '~1');
}

function escapePointerToken(token: string): string {
    return escapeJsonPointerToken(token);
}

function joinPointer(base: string, token: string | number): string {
    return `${base}/${escapePointerToken(String(token))}`;
}

function describeList(values: readonly unknown[]): string {
    return values.map((value) => JSON.stringify(value)).join(', ');
}

function compilePattern(pattern: string): RegExp {
    try {
        return new RegExp(pattern, 'u');
    } catch {
        return new RegExp(pattern);
    }
}

/** Resolves a local JSON Pointer (`#`, `#/a/b`) against the root schema. */
function resolveLocalRef(ref: unknown, root: JsonSchema, schemaPath: string): JsonSchema {
    const where = schemaPath || '(schema root)';
    if (typeof ref !== 'string' || !ref.startsWith('#')) {
        throw new Error(`Only local JSON Schema references ("#/…") are supported; received ${JSON.stringify(ref)} at ${where}`);
    }
    if (ref === '#') return root;
    if (!ref.startsWith('#/')) {
        throw new Error(`Unsupported JSON Schema reference ${JSON.stringify(ref)} at ${where}`);
    }
    let target: unknown = root;
    for (const rawToken of ref.slice(2).split('/')) {
        const token = rawToken.replace(/~1/g, '/').replace(/~0/g, '~');
        if (!isPlainObject(target) || !Object.prototype.hasOwnProperty.call(target, token)) {
            throw new Error(`Unresolvable JSON Schema reference ${JSON.stringify(ref)} at ${where}`);
        }
        target = target[token];
    }
    if (!isJsonSchema(target)) {
        throw new Error(`JSON Schema reference ${JSON.stringify(ref)} at ${where} does not point at a schema`);
    }
    return target;
}

/** Summarises the first issues of a failed `oneOf` / `anyOf` branch, relative to the branch node. */
function summariseBranch(branchIssues: readonly JsonSchemaIssue[], basePath: string): string {
    return branchIssues
        .slice(0, 2)
        .map((issue) => `${issue.path.slice(basePath.length) || '/'} ${issue.message}`)
        .join('; ');
}

// --- Keywords that need only the value and the rule ----------------------------------

function evaluateKeyword(keyword: string, rule: unknown, value: unknown, path: string, schemaPath: string, root: JsonSchema, issues: JsonSchemaIssue[]): void {
    switch (keyword) {
        case 'type': {
            const types = Array.isArray(rule) ? rule : [rule];
            if (!types.some((type) => typeof type === 'string' && matchesType(value, type))) {
                issues.push({ path, keyword, message: `expected ${types.join(' | ')}, received ${jsonTypeOf(value)}` });
            }
            return;
        }
        case 'const':
            if (!jsonValuesEqual(value, rule)) {
                issues.push({ path, keyword, message: `must be ${JSON.stringify(rule)}, received ${JSON.stringify(value)}` });
            }
            return;
        case 'enum':
            if (!Array.isArray(rule) || !rule.some((candidate) => jsonValuesEqual(value, candidate))) {
                issues.push({ path, keyword, message: `must be one of ${describeList(Array.isArray(rule) ? rule : [])}` });
            }
            return;
        case 'multipleOf':
            if (typeof value === 'number' && (typeof rule !== 'number' || rule <= 0 || value % rule !== 0)) {
                issues.push({ path, keyword, message: `must be a multiple of ${String(rule)}` });
            }
            return;
        case 'minimum':
            if (typeof value === 'number' && typeof rule === 'number' && value < rule) {
                issues.push({ path, keyword, message: `must be >= ${String(rule)}` });
            }
            return;
        case 'exclusiveMinimum':
            if (typeof value === 'number' && typeof rule === 'number' && value <= rule) {
                issues.push({ path, keyword, message: `must be > ${String(rule)}` });
            }
            return;
        case 'maximum':
            if (typeof value === 'number' && typeof rule === 'number' && value > rule) {
                issues.push({ path, keyword, message: `must be <= ${String(rule)}` });
            }
            return;
        case 'exclusiveMaximum':
            if (typeof value === 'number' && typeof rule === 'number' && value >= rule) {
                issues.push({ path, keyword, message: `must be < ${String(rule)}` });
            }
            return;
        case 'minLength':
            if (typeof value === 'string' && typeof rule === 'number' && codePointLength(value) < rule) {
                issues.push({ path, keyword, message: `must be at least ${String(rule)} characters long (found ${codePointLength(value)})` });
            }
            return;
        case 'maxLength':
            if (typeof value === 'string' && typeof rule === 'number' && codePointLength(value) > rule) {
                issues.push({ path, keyword, message: `must be at most ${String(rule)} characters long (found ${codePointLength(value)})` });
            }
            return;
        case 'pattern':
            if (typeof value === 'string' && typeof rule === 'string' && !compilePattern(rule).test(value)) {
                issues.push({ path, keyword, message: `must match pattern ${rule}` });
            }
            return;
        case 'minItems':
            if (Array.isArray(value) && typeof rule === 'number' && value.length < rule) {
                issues.push({ path, keyword, message: `must have at least ${String(rule)} items (found ${value.length})` });
            }
            return;
        case 'maxItems':
            if (Array.isArray(value) && typeof rule === 'number' && value.length > rule) {
                issues.push({ path, keyword, message: `must have at most ${String(rule)} items (found ${value.length})` });
            }
            return;
        case 'uniqueItems': {
            if (rule !== true || !Array.isArray(value)) return;
            for (let i = 0; i < value.length; i += 1) {
                for (let j = i + 1; j < value.length; j += 1) {
                    if (jsonValuesEqual(value[i], value[j])) {
                        issues.push({ path, keyword, message: `items must be unique (${JSON.stringify(value[i])} appears at indices ${i} and ${j})` });
                        return;
                    }
                }
            }
            return;
        }
        case 'items':
            if (!Array.isArray(value)) return;
            {
                const itemSchema = requireSchema(rule, keyword, schemaPath);
                value.forEach((entry, index) => visit(entry, itemSchema, joinPointer(path, index), `${schemaPath}/items`, root, issues));
            }
            return;
        case 'minProperties':
            if (isPlainObject(value) && typeof rule === 'number' && Object.keys(value).length < rule) {
                issues.push({ path, keyword, message: `must have at least ${String(rule)} properties (found ${Object.keys(value).length})` });
            }
            return;
        case 'maxProperties':
            if (isPlainObject(value) && typeof rule === 'number' && Object.keys(value).length > rule) {
                issues.push({ path, keyword, message: `must have at most ${String(rule)} properties (found ${Object.keys(value).length})` });
            }
            return;
        case 'required':
            if (!isPlainObject(value) || !Array.isArray(rule)) return;
            rule.forEach((name) => {
                if (typeof name === 'string' && !Object.prototype.hasOwnProperty.call(value, name)) {
                    issues.push({ path, keyword, message: `missing required property "${name}"` });
                }
            });
            return;
        case 'properties':
            if (!isPlainObject(value) || !isPlainObject(rule)) return;
            Object.entries(rule).forEach(([name, propertySchema]) => {
                if (!Object.prototype.hasOwnProperty.call(value, name)) return;
                visit(value[name], requireSchema(propertySchema, `properties.${name}`, schemaPath), joinPointer(path, name), `${schemaPath}/properties/${escapePointerToken(name)}`, root, issues);
            });
            return;
        case 'patternProperties':
            if (!isPlainObject(value) || !isPlainObject(rule)) return;
            Object.entries(rule).forEach(([pattern, propertySchema]) => {
                const matcher = compilePattern(pattern);
                Object.keys(value).forEach((name) => {
                    if (!matcher.test(name)) return;
                    visit(value[name], requireSchema(propertySchema, `patternProperties.${pattern}`, schemaPath), joinPointer(path, name), `${schemaPath}/patternProperties/${escapePointerToken(pattern)}`, root, issues);
                });
            });
            return;
        case 'propertyNames':
            if (!isPlainObject(value)) return;
            Object.keys(value).forEach((name) => {
                const nameIssues: JsonSchemaIssue[] = [];
                visit(name, requireSchema(rule, keyword, schemaPath), joinPointer(path, name), `${schemaPath}/propertyNames`, root, nameIssues);
                if (nameIssues.length > 0) {
                    issues.push({ path, keyword, message: `property name "${name}": ${nameIssues[0].message}` });
                }
            });
            return;
        case 'allOf':
            if (!Array.isArray(rule)) return;
            rule.forEach((subSchema, index) => visit(value, requireSchema(subSchema, `allOf[${index}]`, schemaPath), path, `${schemaPath}/allOf/${index}`, root, issues));
            return;
        case 'anyOf':
        case 'oneOf': {
            if (!Array.isArray(rule) || rule.length === 0) return;
            const summaries: string[] = [];
            let matched = 0;
            rule.forEach((subSchema, index) => {
                const branchIssues: JsonSchemaIssue[] = [];
                visit(value, requireSchema(subSchema, `${keyword}[${index}]`, schemaPath), path, `${schemaPath}/${keyword}/${index}`, root, branchIssues);
                if (branchIssues.length === 0) {
                    matched += 1;
                } else {
                    summaries.push(`branch ${index + 1}: ${summariseBranch(branchIssues, path)}`);
                }
            });
            const ok = keyword === 'oneOf' ? matched === 1 : matched > 0;
            if (!ok) {
                const expectation = keyword === 'oneOf' ? 'exactly one' : 'at least one';
                issues.push({
                    path,
                    keyword,
                    message: `must match ${expectation} of ${rule.length} branches (matched ${matched})${summaries.length > 0 ? `: ${summaries.join('. ')}` : ''}`
                });
            }
            return;
        }
        case 'not': {
            const negatedIssues: JsonSchemaIssue[] = [];
            visit(value, requireSchema(rule, keyword, schemaPath), path, `${schemaPath}/not`, root, negatedIssues);
            if (negatedIssues.length === 0) {
                issues.push({ path, keyword, message: 'must not match the schema (but it does)' });
            }
            return;
        }
        default:
            return;
    }
}

// --- Schema traversal ---------------------------------------------------------------------------

function visit(value: unknown, schema: JsonSchema, path: string, schemaPath: string, root: JsonSchema, issues: JsonSchemaIssue[]): void {
    if (schema === true) return;
    if (schema === false) {
        issues.push({ path, keyword: 'false', message: 'no value is allowed here' });
        return;
    }
    for (const [keyword, rule] of Object.entries(schema)) {
        if (JSON_SCHEMA_ANNOTATION_KEYWORDS.has(keyword)) continue;
        if (!JSON_SCHEMA_SUPPORTED_KEYWORDS.has(keyword)) {
            throw new UnsupportedJsonSchemaKeywordError(keyword, schemaPath);
        }
        if (keyword === '$ref') {
            // Draft 2020-12: `$ref` is an applicator, so sibling keywords still apply (handled by the loop).
            visit(value, resolveLocalRef(rule, root, schemaPath), path, `${schemaPath}/$ref`, root, issues);
            continue;
        }
        if (keyword === 'if') {
            const conditionIssues: JsonSchemaIssue[] = [];
            visit(value, requireSchema(rule, keyword, schemaPath), path, `${schemaPath}/if`, root, conditionIssues);
            const branchKeyword = conditionIssues.length === 0 ? 'then' : 'else';
            const branch = schema[branchKeyword];
            if (branch !== undefined) visit(value, requireSchema(branch, branchKeyword, schemaPath), path, `${schemaPath}/${branchKeyword}`, root, issues);
            continue;
        }
        if (keyword === 'then' || keyword === 'else') continue;
        if (keyword === 'additionalProperties') {
            if (!isPlainObject(value)) continue;
            const declared = new Set<string>(Object.keys(isPlainObject(schema.properties) ? schema.properties : {}));
            const patterns = Object.keys(isPlainObject(schema.patternProperties) ? schema.patternProperties : {}).map(compilePattern);
            Object.keys(value).forEach((name) => {
                if (declared.has(name) || patterns.some((matcher) => matcher.test(name))) return;
                if (rule === false) {
                    issues.push({ path: joinPointer(path, name), keyword, message: `unexpected property "${name}" (additional properties are not allowed)` });
                } else if (isJsonSchema(rule)) {
                    visit(value[name], rule, joinPointer(path, name), `${schemaPath}/additionalProperties`, root, issues);
                }
            });
            continue;
        }
        evaluateKeyword(keyword, rule, value, path, schemaPath, root, issues);
    }
}

/**
 * Evaluates `value` against `schema` and returns every violation (an empty array means the value
 * conforms). Throws `UnsupportedJsonSchemaKeywordError` when the schema uses a keyword outside
 * the supported subset, so a schema edit can never silently weaken validation.
 */
export function evaluateJsonSchemaSubset(value: unknown, schema: JsonSchema): JsonSchemaIssue[] {
    if (!isJsonSchema(schema)) throw new TypeError('schema must be an object or a boolean');
    const issues: JsonSchemaIssue[] = [];
    visit(value, schema, '', '', schema, issues);
    return issues;
}

const SUBSCHEMA_CONTAINER_KEYWORDS: ReadonlySet<string> = new Set(['properties', 'patternProperties', '$defs', 'dependentSchemas']);
const SUBSCHEMA_KEYWORDS: ReadonlySet<string> = new Set(['items', 'additionalProperties', 'propertyNames', 'not', 'if', 'then', 'else', 'contains']);
const SUBSCHEMA_LIST_KEYWORDS: ReadonlySet<string> = new Set(['allOf', 'anyOf', 'oneOf']);

export interface UnsupportedJsonSchemaKeyword {
    keyword: string;
    schemaPath: string;
}

/**
 * Walks a schema document and reports every keyword the evaluator does not implement (an empty
 * array means the schema is fully covered). Property names under `properties` / `$defs` are
 * data, not keywords, and are skipped.
 */
export function findUnsupportedJsonSchemaKeywords(schema: unknown, schemaPath = '#'): UnsupportedJsonSchemaKeyword[] {
    const found: UnsupportedJsonSchemaKeyword[] = [];
    if (!isPlainObject(schema)) return found;
    Object.entries(schema).forEach(([keyword, rule]) => {
        if (!JSON_SCHEMA_SUPPORTED_KEYWORDS.has(keyword)) {
            found.push({ keyword, schemaPath: `${schemaPath}/${keyword}` });
        }
        if (SUBSCHEMA_CONTAINER_KEYWORDS.has(keyword) && isPlainObject(rule)) {
            Object.entries(rule).forEach(([name, subSchema]) => found.push(...findUnsupportedJsonSchemaKeywords(subSchema, `${schemaPath}/${keyword}/${name}`)));
        } else if (SUBSCHEMA_KEYWORDS.has(keyword)) {
            found.push(...findUnsupportedJsonSchemaKeywords(rule, `${schemaPath}/${keyword}`));
        } else if (SUBSCHEMA_LIST_KEYWORDS.has(keyword) && Array.isArray(rule)) {
            rule.forEach((subSchema, index) => found.push(...findUnsupportedJsonSchemaKeywords(subSchema, `${schemaPath}/${keyword}/${index}`)));
        }
    });
    return found;
}
