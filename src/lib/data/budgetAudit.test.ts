import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
    APPROVED_EXTERNAL_HOSTS,
    DEFAULT_BUNDLE_BUDGETS,
    MAX_ADVISORY_SIGN_OFF_CEILING,
    auditBuiltinCurriculumStandard,
    auditClassroomReceiptContract,
    auditExternalUrls,
    auditServiceWorkerPolicy,
    auditStaticJsBundle,
    buildBudgetAuditReport,
    formatBudgetAuditMarkdown
} from './budgetAudit';
import type { JsonSchema } from '@/lib/jsonSchemaSubset';

const ROOT = path.resolve(__dirname, '..', '..', '..');
const REAL_SW_SOURCE = readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
const REAL_PACK_SCHEMA = JSON.parse(readFileSync(path.join(ROOT, 'schemas', 'wqpack.v1.schema.json'), 'utf8')) as JsonSchema;

describe('Privacy, Standard & Bundle Budget CI Guard (Open Pedagogy V5 / S04)', () => {
    test('external URL allowlist approves documented hosts and rejects analytics/font/CDN URLs', () => {
        const clean = auditExternalUrls([
            { path: 'src/lib/ai/openai.ts', content: "const url = 'https://api.openai.com/v1/responses';" },
            { path: 'public/icons/icon.svg', content: '<svg xmlns="http://www.w3.org/2000/svg"></svg>' },
            { path: 'src/app/project/sections.tsx', content: 'href="https://github.com/runes780/word-quest-infinite-tome"' }
        ]);
        expect(clean.status).toBe('pass');
        expect(clean.violations).toHaveLength(0);
        expect(APPROVED_EXTERNAL_HOSTS.has('fonts.googleapis.com')).toBe(false);

        const polluted = auditExternalUrls([
            { path: 'src/app/layout.tsx', content: '<link href="https://fonts.googleapis.com/css2?family=Inter" />' },
            { path: 'src/lib/analytics.ts', content: 'fetch("https://www.google-analytics.com/g/collect")' },
            { path: 'src/lib/qr.ts', content: 'const img = "https://api.qrserver.com/v1/create-qr-code/?data=x";' }
        ]);
        expect(polluted.status).toBe('fail');
        expect(polluted.violations).toHaveLength(3);
        expect(polluted.violations[0]).toContain('fonts.googleapis.com');
        expect(polluted.violations[1]).toContain('www.google-analytics.com');
        expect(polluted.violations[2]).toContain('api.qrserver.com');
    });

    test('classroom receipt contract enforces strictly 8 top-level keys and rejects hostile 9th key', () => {
        const result = auditClassroomReceiptContract();
        expect(result.status).toBe('pass');
        expect(result.metrics?.topLevelKeyCount).toBe(8);
    });

    test('real public/sw.js passes service worker privacy & cache policy parity check', () => {
        const pass = auditServiceWorkerPolicy(REAL_SW_SOURCE);
        expect(pass.status).toBe('pass');
        expect(pass.violations).toHaveLength(0);

        const broken = auditServiceWorkerPolicy('const x = "https://cdn.example.com/sw.js";');
        expect(broken.status).toBe('fail');
        expect(broken.violations.length).toBeGreaterThanOrEqual(4);
    });

    test('built-in 6-chapter curriculum passes schema, 28/28 Gold-Seal coverage, and advisory non-regression ceiling', () => {
        const result = auditBuiltinCurriculumStandard(REAL_PACK_SCHEMA);
        expect(result.status).toBe('pass');
        expect(result.metrics?.packCount).toBe(6);
        expect(result.metrics?.hardFailureCount).toBe(0);
        expect(result.metrics?.filledSlots).toBe(28);
        expect(Number(result.metrics?.advisoryWarnings)).toBeLessThanOrEqual(MAX_ADVISORY_SIGN_OFF_CEILING);
    });

    test('static JS bundle budget handles skip, pass, require-build failure, and ceiling overflow', () => {
        expect(auditStaticJsBundle(null).status).toBe('skip');
        expect(auditStaticJsBundle(null, { requireBuild: true }).status).toBe('fail');

        const ok = auditStaticJsBundle([
            { path: 'a.js', bytes: 400_000 },
            { path: 'b.js', bytes: 900_000 }
        ]);
        expect(ok.status).toBe('pass');

        const tooBigSingle = auditStaticJsBundle([
            { path: 'giant.js', bytes: DEFAULT_BUNDLE_BUDGETS.maxSingleStaticJsBytes + 1 }
        ]);
        expect(tooBigSingle.status).toBe('fail');
        expect(tooBigSingle.violations[0]).toContain('giant.js');

        const tooBigTotal = auditStaticJsBundle([
            { path: 'a.js', bytes: 1_500_000 },
            { path: 'b.js', bytes: 1_500_000 },
            { path: 'c.js', bytes: 1_000_000 }
        ]);
        expect(tooBigTotal.status).toBe('fail');
        expect(tooBigTotal.violations[0]).toContain('Total static JS');
    });

    test('formats clean Markdown report and aggregates pass/fail correctly', () => {
        const report = buildBudgetAuditReport([
            auditClassroomReceiptContract(),
            auditServiceWorkerPolicy(REAL_SW_SOURCE),
            auditStaticJsBundle(null)
        ]);
        expect(report.passed).toBe(true);
        const md = formatBudgetAuditMarkdown(report);
        expect(md).toContain('# Privacy, Standard & Bundle Budget Audit');
        expect(md).toContain('- result: PASS');
        expect(md).toContain('✓ PASS');
        expect(md).toContain('○ SKIP');
    });
});
