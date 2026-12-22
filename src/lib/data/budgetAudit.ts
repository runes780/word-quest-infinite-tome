import {
    CLASSROOM_RECEIPT_FORMAT,
    CLASSROOM_RECEIPT_VERSION,
    buildClassroomReceipt,
    validateClassroomReceipt
} from './classroomReceipt';
import {
    PRECACHE_URLS,
    SW_CACHE_PREFIX,
    SW_CACHE_VERSION
} from '@/lib/offline/pwaPolicy';
import {
    builtinStarterPackInputs,
    summarizePackValidation,
    validatePackDocuments
} from './packValidatorReport';
import type { JsonSchema } from '@/lib/jsonSchemaSubset';

/**
 * Automated Privacy, Open Standard & Bundle Budget CI Guard · Open Pedagogy Standards V5 / S04.
 *
 * Pure, dependency-free evaluators consumed by both `scripts/audit-budgets.mjs` (`npm run audit:budgets`)
 * and `src/lib/data/budgetAudit.test.ts`:
 *
 *   1. External URL allowlist over `src/` and `public/` text assets (zero unapproved CDNs, web fonts,
 *      analytics, trackers, or third-party QR APIs).
 *   2. Strict 8-key `classroomReceipt` privacy allowlist (runtime check + hostile 9th-key rejection).
 *   3. `public/sw.js` parity with `src/lib/offline/pwaPolicy.ts` (cache version, prefix, precache list,
 *      zero external URLs, `/api/` & `authorization` & cross-origin blocking).
 *   4. Open `.wqpack.json` v1 built-in starter library standard (6 chapters, 0 hard failures, 28/28
 *      Gold-Seal slots, advisory sign-off warning non-regression ceiling === 0 across all 124 items).
 *   5. Client static JS bundle budget (`.next/static/chunks/*.js` total & single-chunk ceilings).
 */

export const BUDGET_AUDIT_FORMAT = 'word-quest-budget-audit' as const;
export const BUDGET_AUDIT_VERSION = 1 as const;

export const EXPECTED_BUILTIN_PACK_COUNT = 6;
export const EXPECTED_MEASUREMENT_SLOTS = 28;
/** Non-regression ceiling: all 6 built-in chapters (124 items) now carry complete bilingual distractor coaching (0 advisories). */
export const MAX_ADVISORY_SIGN_OFF_CEILING = 0;

export const DEFAULT_BUNDLE_BUDGETS = Object.freeze({
    maxTotalStaticJsBytes: 3_600_000,
    maxSingleStaticJsBytes: 1_800_000
});

export const EXPECTED_RECEIPT_ALLOWLIST_KEYS = Object.freeze([
    'causeTagCounts',
    'dateBucket',
    'format',
    'hintUsedCount',
    'objectives',
    'packId',
    'totalAttempts',
    'version'
] as const);

/**
 * Closed set of external hostnames permitted in non-test source/public text files:
 * - XML/SVG namespace (`www.w3.org`)
 * - Own canonical project metadata & repo links (`word-quest-infinite-tome.vercel.app`, `wordquest.app`, `github.com`)
 * - Documented opt-in AI providers (`openrouter.ai`, `api.openai.com`, `api.deepseek.com`)
 * - Documented opt-in Tesseract OCR model (`tessdata.projectnaptha.com`)
 */
export const APPROVED_EXTERNAL_HOSTS: ReadonlySet<string> = new Set([
    'www.w3.org',
    'word-quest-infinite-tome.vercel.app',
    'wordquest.app',
    'github.com',
    'openrouter.ai',
    'api.openai.com',
    'api.deepseek.com',
    'tessdata.projectnaptha.com'
]);

export type BudgetCheckStatus = 'pass' | 'fail' | 'skip';

export interface BudgetCheckResult {
    readonly id: string;
    readonly title: string;
    readonly status: BudgetCheckStatus;
    readonly summary: string;
    readonly violations: readonly string[];
    readonly metrics?: Record<string, number | string | boolean>;
}

export interface BudgetAuditReport {
    readonly format: typeof BUDGET_AUDIT_FORMAT;
    readonly version: typeof BUDGET_AUDIT_VERSION;
    readonly passed: boolean;
    readonly checks: readonly BudgetCheckResult[];
}

export interface TextFileEntry {
    readonly path: string;
    readonly content: string;
}

export interface BundleChunkEntry {
    readonly path: string;
    readonly bytes: number;
}

const URL_REGEX = /https?:\/\/[^\s"'`<>)}\]]+/g;

function extractHostname(rawUrl: string): string | null {
    const cleaned = rawUrl.replace(/[.,;:!?]+$/, '');
    try {
        return new URL(cleaned).hostname.toLowerCase();
    } catch {
        return null;
    }
}

export function auditExternalUrls(files: readonly TextFileEntry[]): BudgetCheckResult {
    const violations: string[] = [];
    let totalUrls = 0;
    const seenHosts = new Set<string>();

    for (const file of files) {
        const lines = file.content.split(/\r?\n/);
        lines.forEach((line, index) => {
            const matches = line.match(URL_REGEX);
            if (!matches) return;
            for (const rawUrl of matches) {
                totalUrls += 1;
                const host = extractHostname(rawUrl);
                if (!host) {
                    violations.push(`${file.path}:${index + 1} unparseable URL "${rawUrl}"`);
                    continue;
                }
                seenHosts.add(host);
                if (!APPROVED_EXTERNAL_HOSTS.has(host)) {
                    violations.push(`${file.path}:${index + 1} unapproved external host "${host}" (${rawUrl})`);
                }
            }
        });
    }

    return {
        id: 'external-urls',
        title: 'External URL & Zero-Tracker Allowlist',
        status: violations.length === 0 ? 'pass' : 'fail',
        summary: violations.length === 0
            ? `Scanned ${files.length} source/public text files (${totalUrls} URLs across ${seenHosts.size} approved hosts); 0 unapproved external hosts.`
            : `Found ${violations.length} unapproved external URL(s) across ${files.length} files.`,
        violations,
        metrics: {
            filesScanned: files.length,
            urlsFound: totalUrls,
            uniqueHosts: seenHosts.size,
            violationCount: violations.length
        }
    };
}

export function auditClassroomReceiptContract(): BudgetCheckResult {
    const violations: string[] = [];
    const now = Date.parse('2026-12-21T12:00:00.000Z');
    const receipt = buildClassroomReceipt({
        packId: 'golden-lost-clockwork-library',
        now,
        events: [
            {
                eventType: 'answer',
                learningObjectiveId: 'past_tense_basic',
                evidenceStrength: 'independent',
                result: 'correct',
                hintUsed: false,
                source: 'battle',
                timestamp: now
            }
        ]
    });

    const actualKeys = Object.keys(receipt).sort();
    const expectedKeys = [...EXPECTED_RECEIPT_ALLOWLIST_KEYS].sort();
    if (actualKeys.length !== 8 || actualKeys.join(',') !== expectedKeys.join(',')) {
        violations.push(`Expected strictly 8 receipt keys (${expectedKeys.join(', ')}), got ${actualKeys.length} (${actualKeys.join(', ')})`);
    }
    if (receipt.format !== CLASSROOM_RECEIPT_FORMAT || receipt.version !== CLASSROOM_RECEIPT_VERSION) {
        violations.push(`Unexpected receipt format/version: ${String(receipt.format)} v${String(receipt.version)}`);
    }
    if (!validateClassroomReceipt(receipt)) {
        violations.push('Valid built receipt failed validateClassroomReceipt().');
    }

    const hostile9thKey = { ...receipt, studentName: 'Hostile Sentinel' };
    if (validateClassroomReceipt(hostile9thKey) !== undefined) {
        violations.push('Hostile 9th key ("studentName") was NOT rejected by validateClassroomReceipt().');
    }

    return {
        id: 'receipt-allowlist',
        title: 'Strict 8-Key Classroom Receipt Allowlist',
        status: violations.length === 0 ? 'pass' : 'fail',
        summary: violations.length === 0
            ? 'Verified strictly 8 top-level keys and hostile 9th-key rejection.'
            : `Receipt privacy contract failed with ${violations.length} violation(s).`,
        violations,
        metrics: {
            topLevelKeyCount: actualKeys.length
        }
    };
}

export function auditServiceWorkerPolicy(swSource: string): BudgetCheckResult {
    const violations: string[] = [];

    if (!swSource.includes(`'${SW_CACHE_VERSION}'`)) {
        violations.push(`public/sw.js is missing SW_CACHE_VERSION '${SW_CACHE_VERSION}'.`);
    }
    if (!swSource.includes(`'${SW_CACHE_PREFIX}'`)) {
        violations.push(`public/sw.js is missing SW_CACHE_PREFIX '${SW_CACHE_PREFIX}'.`);
    }
    for (const url of PRECACHE_URLS) {
        if (!swSource.includes(`'${url}'`)) {
            violations.push(`public/sw.js is missing precache URL '${url}'.`);
        }
    }
    if (!swSource.includes("'/api'") || !swSource.includes("'/api/'")) {
        violations.push('public/sw.js must explicitly exclude /api/* from caching.');
    }
    if (!swSource.includes("'authorization'")) {
        violations.push('public/sw.js must explicitly exclude requests carrying Authorization headers.');
    }
    if (!swSource.includes('url.origin !== self.location.origin')) {
        violations.push('public/sw.js must explicitly exclude cross-origin requests.');
    }
    const externalHits = swSource.match(URL_REGEX);
    if (externalHits && externalHits.length > 0) {
        violations.push(`public/sw.js must contain zero external URLs (found: ${externalHits.join(', ')}).`);
    }

    return {
        id: 'sw-privacy-policy',
        title: 'Service Worker Privacy & Cache Policy Parity',
        status: violations.length === 0 ? 'pass' : 'fail',
        summary: violations.length === 0
            ? `public/sw.js matches ${SW_CACHE_VERSION}, precaches ${PRECACHE_URLS.length} local routes, blocks /api/* & cross-origin & Authorization, and references 0 external URLs.`
            : `Service worker policy check failed with ${violations.length} violation(s).`,
        violations,
        metrics: {
            cacheVersion: SW_CACHE_VERSION,
            precacheCount: PRECACHE_URLS.length
        }
    };
}

export function auditBuiltinCurriculumStandard(schema: JsonSchema): BudgetCheckResult {
    const violations: string[] = [];
    const run = validatePackDocuments(builtinStarterPackInputs(), { schema });
    const verdict = summarizePackValidation(run.reports, { strict: false });

    const totalSlots = EXPECTED_MEASUREMENT_SLOTS;
    const filledSlots = Math.max(0, totalSlots - run.coverage.missingSlots.length);

    if (run.reports.length !== EXPECTED_BUILTIN_PACK_COUNT) {
        violations.push(`Expected ${EXPECTED_BUILTIN_PACK_COUNT} built-in starter packs, found ${run.reports.length}.`);
    }
    if (verdict.hardFailureCount > 0 || !verdict.valid) {
        violations.push(`Built-in starter packs reported ${verdict.hardFailureCount} hard validation failure(s).`);
    }
    if (!run.coverage.complete || filledSlots !== EXPECTED_MEASUREMENT_SLOTS) {
        violations.push(`Expected ${EXPECTED_MEASUREMENT_SLOTS}/${EXPECTED_MEASUREMENT_SLOTS} offline Gold-Seal measurement slots, got ${filledSlots}/${totalSlots}.`);
    }
    if (verdict.warningCount > MAX_ADVISORY_SIGN_OFF_CEILING) {
        violations.push(`Advisory sign-off warnings regressed to ${verdict.warningCount} (ceiling: ${MAX_ADVISORY_SIGN_OFF_CEILING}).`);
    }

    return {
        id: 'wqpack-standard',
        title: 'Built-In .wqpack.json v1 Standard & 28/28 Gold-Seal Coverage',
        status: violations.length === 0 ? 'pass' : 'fail',
        summary: violations.length === 0
            ? `${run.reports.length}/${EXPECTED_BUILTIN_PACK_COUNT} chapters valid · 0 hard failures · ${filledSlots}/${totalSlots} Gold-Seal slots · ${verdict.warningCount}/${MAX_ADVISORY_SIGN_OFF_CEILING} advisory warnings.`
            : `Curriculum standard check failed with ${violations.length} violation(s).`,
        violations,
        metrics: {
            packCount: run.reports.length,
            hardFailureCount: verdict.hardFailureCount,
            filledSlots,
            totalSlots,
            advisoryWarnings: verdict.warningCount,
            advisoryCeiling: MAX_ADVISORY_SIGN_OFF_CEILING
        }
    };
}

export function auditStaticJsBundle(
    chunks: readonly BundleChunkEntry[] | null,
    options: {
        requireBuild?: boolean;
        maxTotalStaticJsBytes?: number;
        maxSingleStaticJsBytes?: number;
    } = {}
): BudgetCheckResult {
    const maxTotal = options.maxTotalStaticJsBytes ?? DEFAULT_BUNDLE_BUDGETS.maxTotalStaticJsBytes;
    const maxSingle = options.maxSingleStaticJsBytes ?? DEFAULT_BUNDLE_BUDGETS.maxSingleStaticJsBytes;

    if (!chunks || chunks.length === 0) {
        if (options.requireBuild) {
            return {
                id: 'bundle-js-budget',
                title: 'Next.js Static JS Bundle Budget',
                status: 'fail',
                summary: 'No `.next/static/chunks/*.js` output found and `--require-build` was specified. Run `npm run build` first.',
                violations: ['Missing `.next/static/chunks/*.js` build artifacts under `--require-build`.']
            };
        }
        return {
            id: 'bundle-js-budget',
            title: 'Next.js Static JS Bundle Budget',
            status: 'skip',
            summary: 'Skipped (no `.next/static/chunks/*.js` found yet; run `npm run build` or pass `--require-build` to enforce).',
            violations: []
        };
    }

    const totalBytes = chunks.reduce((sum, chunk) => sum + chunk.bytes, 0);
    const largest = chunks.reduce((max, chunk) => (chunk.bytes > max.bytes ? chunk : max), chunks[0]);
    const violations: string[] = [];

    if (totalBytes > maxTotal) {
        violations.push(`Total static JS (${totalBytes} B) exceeds budget (${maxTotal} B).`);
    }
    if (largest.bytes > maxSingle) {
        violations.push(`Largest JS chunk "${largest.path}" (${largest.bytes} B) exceeds single-chunk budget (${maxSingle} B).`);
    }

    const toKb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`;
    return {
        id: 'bundle-js-budget',
        title: 'Next.js Static JS Bundle Budget',
        status: violations.length === 0 ? 'pass' : 'fail',
        summary: violations.length === 0
            ? `${chunks.length} JS chunks · total ${toKb(totalBytes)} / ${toKb(maxTotal)} · largest ${toKb(largest.bytes)} / ${toKb(maxSingle)}.`
            : `Bundle budget exceeded: total ${toKb(totalBytes)} (limit ${toKb(maxTotal)}), largest ${toKb(largest.bytes)} (limit ${toKb(maxSingle)}).`,
        violations,
        metrics: {
            chunkCount: chunks.length,
            totalBytes,
            maxTotalBytes: maxTotal,
            largestBytes: largest.bytes,
            maxSingleBytes: maxSingle
        }
    };
}

export function buildBudgetAuditReport(checks: readonly BudgetCheckResult[]): BudgetAuditReport {
    return {
        format: BUDGET_AUDIT_FORMAT,
        version: BUDGET_AUDIT_VERSION,
        passed: checks.every((check) => check.status !== 'fail'),
        checks
    };
}

export function formatBudgetAuditMarkdown(report: BudgetAuditReport): string {
    const lines: string[] = [
        '# Privacy, Standard & Bundle Budget Audit',
        '',
        `- result: ${report.passed ? 'PASS' : 'FAIL'}`,
        `- checks: ${report.checks.length} (${report.checks.filter((c) => c.status === 'pass').length} pass · ${report.checks.filter((c) => c.status === 'skip').length} skip · ${report.checks.filter((c) => c.status === 'fail').length} fail)`,
        ''
    ];
    for (const check of report.checks) {
        const mark = check.status === 'pass' ? '✓ PASS' : check.status === 'skip' ? '○ SKIP' : '✗ FAIL';
        lines.push(`## ${mark} · ${check.title} (\`${check.id}\`)`);
        lines.push(`- ${check.summary}`);
        for (const violation of check.violations) {
            lines.push(`  - ${violation}`);
        }
        lines.push('');
    }
    return `${lines.join('\n')}`;
}
