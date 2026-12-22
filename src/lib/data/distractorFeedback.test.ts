import {
    MAX_DISTRACTOR_CAUSE_TAG_CHARS,
    MAX_DISTRACTOR_TIP_CHARS,
    lookupBilingualDistractorFeedback,
    lookupDistractorFeedback,
    sanitizeDistractorFeedback,
    type DistractorFeedbackMap
} from './distractorFeedback';
import { buildClassroomReceipt } from './classroomReceipt';

const OPTIONS = ['went', 'go', 'goes', 'goed'];
const CORRECT = 'went';

describe('sanitizeDistractorFeedback', () => {
    test('rebuilds a clean map keyed by canonical option text and strips unknown fields', () => {
        const result = sanitizeDistractorFeedback({
            Goed: { causeTag: 'Distractor Trap', tip: 'Go is a shape-shifter: no -ed.', tipZh: 'go 会变形：不加 -ed。', note: 'internal', studentName: 'SENTINEL_NAME' },
            ' go ': { tip: 'Go is the base form.' },
            goes: { tip: 'Goes is a present habit form.' }
        }, OPTIONS, CORRECT);

        expect(result.warnings).toEqual([]);
        expect(Object.keys(result.value as DistractorFeedbackMap)).toEqual(['goed', 'go', 'goes']);
        expect(result.value).toEqual({
            goed: { causeTag: 'distractor_trap', tip: 'Go is a shape-shifter: no -ed.', tipZh: 'go 会变形：不加 -ed。' },
            go: { tip: 'Go is the base form.' },
            goes: { tip: 'Goes is a present habit form.' }
        });
        expect(JSON.stringify(result.value)).not.toContain('SENTINEL_NAME');
        expect(JSON.stringify(result.value)).not.toContain('note');
        // The rebuilt entry owns exactly the allowlisted keys.
        expect(Object.keys((result.value as DistractorFeedbackMap).goed)).toEqual(['tip', 'causeTag', 'tipZh']);
    });

    test('never attaches coaching to the correct answer, whatever its casing or padding', () => {
        const result = sanitizeDistractorFeedback({
            went: { tip: 'This is the answer, not a trap.' },
            ' WENT ': { tip: 'Still the answer.' },
            'b. Went': { tip: 'Prefixed answer.' },
            goed: { tip: 'Go is a shape-shifter: no -ed.' }
        }, OPTIONS, CORRECT);

        expect(Object.keys(result.value as DistractorFeedbackMap)).toEqual(['goed']);
        expect(result.warnings).toEqual([
            'distractorFeedback["went"]: matches the correct answer; dropped',
            'distractorFeedback["WENT"]: matches the correct answer; dropped',
            'distractorFeedback["b. Went"]: matches the correct answer; dropped'
        ]);
        expect(JSON.stringify(result.value)).not.toContain('not a trap');
    });

    test('drops keys that match no option and keeps the valid ones', () => {
        const result = sanitizeDistractorFeedback({
            going: { tip: 'Not offered here.' },
            '': { tip: 'Empty key.' },
            goed: { tip: 'Go is a shape-shifter: no -ed.' }
        }, OPTIONS, CORRECT);

        expect(Object.keys(result.value as DistractorFeedbackMap)).toEqual(['goed']);
        expect(result.warnings).toEqual([
            'distractorFeedback["going"]: not a wrong option; dropped',
            'distractorFeedback["(empty)"]: not a wrong option; dropped'
        ]);
    });

    test('drops the whole map when nothing valid remains, without throwing', () => {
        const result = sanitizeDistractorFeedback({
            went: { tip: 'answer' },
            nope: { tip: 'bogus' }
        }, OPTIONS, CORRECT);
        expect(result.value).toBeUndefined();
        expect(result.warnings).toHaveLength(2);

        expect(sanitizeDistractorFeedback('goed: bad', OPTIONS, CORRECT)).toEqual({
            value: undefined,
            warnings: ['distractorFeedback: not an object; ignored']
        });
        expect(sanitizeDistractorFeedback([['goed', { tip: 'x' }]], OPTIONS, CORRECT).value).toBeUndefined();
    });

    test('treats an absent or empty map as a quiet no-op', () => {
        expect(sanitizeDistractorFeedback(undefined, OPTIONS, CORRECT)).toEqual({ value: undefined, warnings: [] });
        expect(sanitizeDistractorFeedback(null, OPTIONS, CORRECT)).toEqual({ value: undefined, warnings: [] });
        expect(sanitizeDistractorFeedback({}, OPTIONS, CORRECT)).toEqual({ value: undefined, warnings: [] });
    });

    test('drops malformed entries (missing tip, non-object) while keeping their siblings', () => {
        const result = sanitizeDistractorFeedback({
            go: { causeTag: 'tense_confusion' },
            goes: { tip: '   ' },
            goed: 'just a string',
            go__dup: { tip: 'ignored below' }
        }, OPTIONS, CORRECT);

        expect(result.value).toBeUndefined();
        expect(result.warnings).toEqual([
            'distractorFeedback["go"]: missing tip; dropped',
            'distractorFeedback["goes"]: missing tip; dropped',
            'distractorFeedback["goed"]: entry is not an object; dropped',
            'distractorFeedback["go__dup"]: not a wrong option; dropped'
        ]);

        const mixed = sanitizeDistractorFeedback({
            go: { tip: 42 },
            goed: { tip: 'Go is a shape-shifter: no -ed.' }
        }, OPTIONS, CORRECT);
        expect(Object.keys(mixed.value as DistractorFeedbackMap)).toEqual(['goed']);
        expect(mixed.warnings).toEqual(['distractorFeedback["go"]: missing tip; dropped']);
    });

    test('keeps only the first entry when two keys resolve to the same option', () => {
        const result = sanitizeDistractorFeedback({
            Goed: { tip: 'First.' },
            ' goed ': { tip: 'Second.' }
        }, OPTIONS, CORRECT);
        expect(result.value).toEqual({ goed: { tip: 'First.' } });
        expect(result.warnings).toEqual(['distractorFeedback["goed"]: duplicates feedback for "goed"; dropped']);
    });

    test('matches option-letter prefixes and collapsed whitespace to the canonical option text', () => {
        const options = ['It may rain.', 'It is lunchtime.', 'The bag is empty.', 'The room is warm.'];
        const result = sanitizeDistractorFeedback({
            '(B) It   is lunchtime.': { tip: 'Lunchtime is never mentioned.' },
            'C.': { tip: 'Too short to be an option, dropped.' }
        }, options, 'It may rain.');

        expect(Object.keys(result.value as DistractorFeedbackMap)).toEqual(['It is lunchtime.']);
        expect(result.warnings).toEqual(['distractorFeedback["C."]: not a wrong option; dropped']);
    });

    test('caps tip and tipZh length, strips control characters, and collapses whitespace onto one line', () => {
        const longTip = `Go is a shape-shifter. ${'It never takes -ed. '.repeat(20)}`.trim();
        const longZh = `go 会变形。${'它不加 -ed。'.repeat(40)}`.trim();
        expect(longTip.length).toBeGreaterThan(MAX_DISTRACTOR_TIP_CHARS);
        expect(longZh.length).toBeGreaterThan(MAX_DISTRACTOR_TIP_CHARS);

        const result = sanitizeDistractorFeedback({
            goed: { tip: `  ${longTip}\n\u0000 `, tipZh: `\t${longZh}\u0007` },
            go: { tip: 'One\n\ttwo   three\u001F' }
        }, OPTIONS, CORRECT);

        const value = result.value as DistractorFeedbackMap;
        expect(value.goed.tip.length).toBeLessThanOrEqual(MAX_DISTRACTOR_TIP_CHARS);
        expect(value.goed.tip.length).toBeGreaterThan(MAX_DISTRACTOR_TIP_CHARS - 10);
        expect(value.goed.tip).toMatch(/^Go is a shape-shifter\. It never takes/);
        expect(value.goed.tipZh!.length).toBeLessThanOrEqual(MAX_DISTRACTOR_TIP_CHARS);
        expect(value.goed.tipZh!.length).toBeGreaterThan(MAX_DISTRACTOR_TIP_CHARS - 10);
        expect(value.goed.tipZh).toMatch(/^go 会变形。/);
        expect(value.go).toEqual({ tip: 'One two three' });
        expect(JSON.stringify(value)).not.toMatch(/[\u0000-\u001F\u007F]/);
        expect(result.warnings).toEqual([
            `distractorFeedback["goed"]: tip truncated to ${MAX_DISTRACTOR_TIP_CHARS} chars`,
            `distractorFeedback["goed"]: tipZh truncated to ${MAX_DISTRACTOR_TIP_CHARS} chars`
        ]);

        const capped = sanitizeDistractorFeedback({ go: { tip: 'x'.repeat(MAX_DISTRACTOR_TIP_CHARS + 60) } }, OPTIONS, CORRECT);
        expect((capped.value as DistractorFeedbackMap).go.tip).toHaveLength(MAX_DISTRACTOR_TIP_CHARS);
    });

    test('normalises and bounds causeTag, and warns about unusable optional fields instead of failing', () => {
        const result = sanitizeDistractorFeedback({
            goed: { causeTag: `  Tense   Confusion\u0000 `, tip: 'ok' },
            go: { causeTag: '   ', tipZh: 7, tip: 'ok' },
            goes: { causeTag: 'x'.repeat(MAX_DISTRACTOR_CAUSE_TAG_CHARS + 10), tip: 'ok' }
        }, OPTIONS, CORRECT);

        const value = result.value as DistractorFeedbackMap;
        expect(value.goed.causeTag).toBe('tense_confusion');
        expect(value.go).toEqual({ tip: 'ok' });
        expect(value.goes.causeTag).toHaveLength(MAX_DISTRACTOR_CAUSE_TAG_CHARS);
        expect(result.warnings).toEqual([
            'distractorFeedback["go"]: causeTag ignored',
            'distractorFeedback["go"]: tipZh ignored'
        ]);
    });

    test('is safe against prototype-shaped option text', () => {
        // JSON.parse creates real own properties named `__proto__` / `constructor` (an object literal would not).
        const raw: unknown = JSON.parse('{"__proto__": {"tip": "pwn"}, "constructor": {"tip": "pwn"}}');
        const result = sanitizeDistractorFeedback(raw, ['pick', '__proto__', 'constructor', 'safe'], 'pick');

        expect(Object.getPrototypeOf(result.value)).toBe(Object.prototype);
        expect(Object.entries(result.value as DistractorFeedbackMap).map(([key]) => key).sort()).toEqual(['__proto__', 'constructor']);
        expect(lookupDistractorFeedback(result.value, '__proto__', 'en')).toEqual({ tip: 'pwn' });
        expect(({} as Record<string, unknown>).tip).toBeUndefined();
        expect(result.warnings).toEqual([]);
    });
});

describe('lookupDistractorFeedback', () => {
    const map: DistractorFeedbackMap = sanitizeDistractorFeedback({
        goed: { causeTag: 'distractor_trap', tip: 'Go is a shape-shifter: no -ed.', tipZh: 'go 会变形：不加 -ed。' },
        go: { tip: 'Go is the base form.' },
        goes: { tip: 'Goes is a present habit form.', tipZh: 'goes 是现在习惯形式。' }
    }, OPTIONS, CORRECT).value as DistractorFeedbackMap;

    test('matches the chosen answer case-insensitively after trimming and prefix stripping', () => {
        expect(lookupDistractorFeedback(map, 'goed', 'en')).toEqual({ tip: 'Go is a shape-shifter: no -ed.', causeTag: 'distractor_trap' });
        expect(lookupDistractorFeedback(map, '  GOED ', 'en')).toEqual({ tip: 'Go is a shape-shifter: no -ed.', causeTag: 'distractor_trap' });
        expect(lookupDistractorFeedback(map, 'B. Go', 'en')).toEqual({ tip: 'Go is the base form.' });
        expect(lookupDistractorFeedback(map, 'Goes', 'en')).toEqual({ tip: 'Goes is a present habit form.' });
    });

    test('returns the Chinese tip when available and falls back to the English tip otherwise', () => {
        expect(lookupDistractorFeedback(map, 'goed', 'zh')).toEqual({ tip: 'go 会变形：不加 -ed。', causeTag: 'distractor_trap' });
        expect(lookupDistractorFeedback(map, 'go', 'zh')).toEqual({ tip: 'Go is the base form.' });
        expect(lookupDistractorFeedback(map, 'goes', 'zh')).toEqual({ tip: 'goes 是现在习惯形式。' });
    });

    test('returns null for the correct answer, unknown answers, or a missing map or answer', () => {
        expect(lookupDistractorFeedback(map, 'went', 'en')).toBeNull();
        expect(lookupDistractorFeedback(map, 'WENT', 'zh')).toBeNull();
        expect(lookupDistractorFeedback(map, 'going', 'en')).toBeNull();
        expect(lookupDistractorFeedback(map, '', 'en')).toBeNull();
        expect(lookupDistractorFeedback(map, undefined, 'en')).toBeNull();
        expect(lookupDistractorFeedback(undefined, 'goed', 'en')).toBeNull();
        expect(lookupDistractorFeedback({}, 'goed', 'zh')).toBeNull();
    });

    test('lookupBilingualDistractorFeedback returns both EN and optional ZH tips for Bridge English-first peek', () => {
        expect(lookupBilingualDistractorFeedback(map, 'goed')).toEqual({
            tip: 'Go is a shape-shifter: no -ed.',
            tipZh: 'go 会变形：不加 -ed。',
            causeTag: 'distractor_trap'
        });
        expect(lookupBilingualDistractorFeedback(map, 'go')).toEqual({ tip: 'Go is the base form.' });
        expect(lookupBilingualDistractorFeedback(map, 'went')).toBeNull();
    });

    test('never mutates the map it reads', () => {
        const frozen = Object.freeze({ ...map, goed: Object.freeze({ ...map.goed }) });
        const before = JSON.stringify(frozen);
        lookupDistractorFeedback(frozen, 'goed', 'zh');
        expect(JSON.stringify(frozen)).toBe(before);
    });
});

describe('distractor feedback privacy guard', () => {
    test('classroom receipts stay an allowlisted count summary and never carry coaching tips', () => {
        const receipt = buildClassroomReceipt({ events: [], packId: 'golden-lost-clockwork-library', now: Date.UTC(2026, 11, 2) });
        const serialized = JSON.stringify(receipt);

        expect(Object.keys(receipt).sort()).toEqual(['causeTagCounts', 'dateBucket', 'format', 'hintUsedCount', 'objectives', 'packId', 'totalAttempts', 'version']);
        expect(serialized).not.toMatch(/distractor|shape-shifter|会变形|"tip"|tipZh/);
        expect(Object.keys(receipt.objectives.past_tense_basic).sort()).toEqual(['correct', 'delayed', 'independent', 'supported', 'total', 'transfer']);
    });
});
