import {
    EVIDENCE_SEGMENT_MAX,
    FIX_OPTION_MAX,
    SENTENCE_TILE_MAX,
    SPOT_FIX_TOKEN_MAX,
    isQuestionInteractionKind,
    normalizeForTileMatch,
    sanitizeInteractionPayload,
    tileSequencesMatch,
    validateInteractionPayload,
    type EvidenceHighlightPayload,
    type ListenFirstPayload,
    type SentenceBuildPayload,
    type SpotFixPayload
} from './questionInteractions';

const evidenceHighlight = (overrides: Partial<EvidenceHighlightPayload> = {}): EvidenceHighlightPayload => ({
    kind: 'evidence-highlight',
    passageSegments: ['Dark clouds filled the sky.', 'so Mia took an umbrella.', 'The street stayed dry.'],
    evidenceIndices: [1],
    ...overrides
});

const spotFix = (overrides: Partial<SpotFixPayload> = {}): SpotFixPayload => ({
    kind: 'spot-fix',
    tokens: ['Yesterday', 'Mia', 'visit', 'the', 'library', '.'],
    bugIndex: 2,
    correctFix: 'visited',
    fixOptions: ['visited', 'visits', 'visit'],
    clueIndex: 0,
    gremlinId: 'clock-thief',
    ...overrides
});

const sentenceBuild = (overrides: Partial<SentenceBuildPayload> = {}): SentenceBuildPayload => ({
    kind: 'sentence-build',
    tiles: ['library', 'Mia', 'visited', 'the', 'Yesterday', '.'],
    correctOrder: ['Yesterday', 'Mia', 'visited', 'the', 'library', '.'],
    ...overrides
});

const listenFirst = (overrides: Partial<ListenFirstPayload> = {}): ListenFirstPayload => ({
    kind: 'listen-first',
    spokenText: 'The class starts at nine o’clock.',
    transcriptHint: 'The class starts ___ nine o’clock.',
    hideTextByDefault: true,
    ...overrides
});

describe('validateInteractionPayload', () => {
    test('accepts a well-formed payload of each kind', () => {
        expect(validateInteractionPayload(evidenceHighlight())?.kind).toBe('evidence-highlight');
        expect(validateInteractionPayload(spotFix())?.kind).toBe('spot-fix');
        expect(validateInteractionPayload(sentenceBuild())?.kind).toBe('sentence-build');
        expect(validateInteractionPayload(listenFirst())?.kind).toBe('listen-first');
    });

    test('rejects non-objects, null, arrays, and unknown kinds', () => {
        expect(validateInteractionPayload(undefined)).toBeUndefined();
        expect(validateInteractionPayload(null)).toBeUndefined();
        expect(validateInteractionPayload('spot-fix')).toBeUndefined();
        expect(validateInteractionPayload([spotFix()])).toBeUndefined();
        expect(validateInteractionPayload({ ...spotFix(), kind: 'drag-drop' })).toBeUndefined();
        expect(validateInteractionPayload({ kind: 'spot-fix' })).toBeUndefined();
    });

    test('isQuestionInteractionKind only admits the four contract kinds', () => {
        (['evidence-highlight', 'spot-fix', 'sentence-build', 'listen-first'] as const).forEach((kind) => {
            expect(isQuestionInteractionKind(kind)).toBe(true);
        });
        expect(isQuestionInteractionKind('choice')).toBe(false);
        expect(isQuestionInteractionKind(undefined)).toBe(false);
        expect(isQuestionInteractionKind(3)).toBe(false);
    });

    describe('evidence-highlight', () => {
        test('enforces 3..16 segments and at least one in-range evidence index', () => {
            expect(validateInteractionPayload(evidenceHighlight({ passageSegments: ['a.', 'b.'] }))).toBeUndefined();
            expect(validateInteractionPayload(evidenceHighlight({
                passageSegments: Array.from({ length: EVIDENCE_SEGMENT_MAX + 1 }, (_, i) => `Segment ${i}.`),
                evidenceIndices: [0]
            }))).toBeUndefined();
            expect(validateInteractionPayload(evidenceHighlight({ evidenceIndices: [] }))).toBeUndefined();
            expect(validateInteractionPayload(evidenceHighlight({ evidenceIndices: [3] }))).toBeUndefined();
            expect(validateInteractionPayload(evidenceHighlight({ evidenceIndices: [1, 1] }))).toBeUndefined();
            expect(validateInteractionPayload(evidenceHighlight({ evidenceIndices: [1.5] }))).toBeUndefined();
            expect(validateInteractionPayload(evidenceHighlight({ evidenceIndices: [-1] }))).toBeUndefined();
        });

        test('rejects empty, oversized, control-character, or non-English segments', () => {
            expect(validateInteractionPayload(evidenceHighlight({ passageSegments: ['a.', '   ', 'c.'], evidenceIndices: [0] }))).toBeUndefined();
            expect(validateInteractionPayload(evidenceHighlight({ passageSegments: ['a.', 'x'.repeat(241), 'c.'], evidenceIndices: [0] }))).toBeUndefined();
            expect(validateInteractionPayload(evidenceHighlight({ passageSegments: ['a.', 'b\u0000.', 'c.'], evidenceIndices: [0] }))).toBeUndefined();
            expect(validateInteractionPayload(evidenceHighlight({ passageSegments: ['a.', 'Mia 去图书馆。', 'c.'], evidenceIndices: [0] }))).toBeUndefined();
            expect(validateInteractionPayload(evidenceHighlight({ passageSegments: ['a.', 42, 'c.'], evidenceIndices: [0] }))).toBeUndefined();
        });

        test('scaffold candidates must be in range, unique, and include every evidence index', () => {
            // An explicitly provided candidate list must at least contain the clue,
            // so an empty list is rejected just like one that omits the evidence.
            expect(validateInteractionPayload(evidenceHighlight({ scaffoldCandidateIndices: [] }))).toBeUndefined();
            expect(validateInteractionPayload(evidenceHighlight({ scaffoldCandidateIndices: [0, 1] }))).toBeDefined();
            expect(validateInteractionPayload(evidenceHighlight({ scaffoldCandidateIndices: [0] }))).toBeUndefined();
            expect(validateInteractionPayload(evidenceHighlight({ scaffoldCandidateIndices: [0, 0, 1] }))).toBeUndefined();
            expect(validateInteractionPayload(evidenceHighlight({ scaffoldCandidateIndices: [1, 9] }))).toBeUndefined();
            expect(validateInteractionPayload(evidenceHighlight({ scaffoldCandidateIndices: '1' }))).toBeUndefined();
        });

        test('followUpPrompt is optional but must be bounded non-empty text', () => {
            expect(validateInteractionPayload(evidenceHighlight({ followUpPrompt: 'What clue told you?' }))).toBeDefined();
            expect(validateInteractionPayload(evidenceHighlight({ followUpPrompt: '' }))).toBeUndefined();
            expect(validateInteractionPayload(evidenceHighlight({ followUpPrompt: 'x'.repeat(201) }))).toBeUndefined();
            expect(validateInteractionPayload(evidenceHighlight({ followUpPrompt: 7 }))).toBeUndefined();
        });
    });

    describe('spot-fix', () => {
        test('enforces 3..18 tokens and an in-range bugIndex', () => {
            expect(validateInteractionPayload(spotFix({ tokens: ['a', 'b'], bugIndex: 0, clueIndex: undefined }))).toBeUndefined();
            expect(validateInteractionPayload(spotFix({
                tokens: Array.from({ length: SPOT_FIX_TOKEN_MAX + 1 }, (_, i) => `t${i}`),
                bugIndex: 0,
                clueIndex: 1
            }))).toBeUndefined();
            expect(validateInteractionPayload(spotFix({ bugIndex: 6 }))).toBeUndefined();
            expect(validateInteractionPayload(spotFix({ bugIndex: -1 }))).toBeUndefined();
            expect(validateInteractionPayload(spotFix({ bugIndex: 1.2 }))).toBeUndefined();
        });

        test('the fix must differ from the buggy token', () => {
            expect(validateInteractionPayload(spotFix({ correctFix: 'visit' }))).toBeUndefined();
            expect(validateInteractionPayload(spotFix({ correctFix: 'VISIT', fixOptions: ['VISIT', 'visits'] }))).toBeUndefined();
            expect(validateInteractionPayload(spotFix({ correctFix: '' }))).toBeUndefined();
            expect(validateInteractionPayload(spotFix({ correctFix: 'x'.repeat(41), fixOptions: ['x'.repeat(41), 'visits'] }))).toBeUndefined();
        });

        test('fixOptions must be 2..4 distinct options that include the correct fix', () => {
            expect(validateInteractionPayload(spotFix({ fixOptions: ['visited'] }))).toBeUndefined();
            expect(validateInteractionPayload(spotFix({ fixOptions: ['visited', 'VISITED', 'visits'] }))).toBeUndefined();
            expect(validateInteractionPayload(spotFix({ fixOptions: ['visited', 'visits', 'visit', 'visiting', 'go'] }))).toBeUndefined();
            expect(validateInteractionPayload(spotFix({ fixOptions: ['visits', 'visit'] }))).toBeUndefined();
            expect(validateInteractionPayload(spotFix({ fixOptions: ['Visited', 'visits', 'visit'] }))).toBeDefined();
            expect(validateInteractionPayload(spotFix({ fixOptions: ['visited', ''] }))).toBeUndefined();
            expect(validateInteractionPayload(spotFix({ fixOptions: 'visited' }))).toBeUndefined();
            expect(FIX_OPTION_MAX).toBe(4);
        });

        test('clueIndex is optional, in range, and never the bug itself', () => {
            expect(validateInteractionPayload(spotFix({ clueIndex: undefined }))).toBeDefined();
            expect(validateInteractionPayload(spotFix({ clueIndex: 2 }))).toBeUndefined();
            expect(validateInteractionPayload(spotFix({ clueIndex: 6 }))).toBeUndefined();
            expect(validateInteractionPayload(spotFix({ clueIndex: '0' }))).toBeUndefined();
        });

        test('gremlinId is optional and must be a lowercase slug', () => {
            expect(validateInteractionPayload(spotFix({ gremlinId: undefined }))).toBeDefined();
            expect(validateInteractionPayload(spotFix({ gremlinId: 'echo-skip' }))).toBeDefined();
            expect(validateInteractionPayload(spotFix({ gremlinId: 'Clock Thief' }))).toBeUndefined();
            expect(validateInteractionPayload(spotFix({ gremlinId: 'a' }))).toBeUndefined();
            expect(validateInteractionPayload(spotFix({ gremlinId: 42 }))).toBeUndefined();
        });
    });

    describe('sentence-build', () => {
        test('enforces 3..12 tiles and a same-length correctOrder', () => {
            expect(validateInteractionPayload(sentenceBuild({ tiles: ['a', 'b'], correctOrder: ['a', 'b'] }))).toBeUndefined();
            expect(validateInteractionPayload(sentenceBuild({
                tiles: Array.from({ length: SENTENCE_TILE_MAX + 1 }, (_, i) => `t${i}`),
                correctOrder: Array.from({ length: SENTENCE_TILE_MAX + 1 }, (_, i) => `t${i}`)
            }))).toBeUndefined();
            expect(validateInteractionPayload(sentenceBuild({ correctOrder: ['Yesterday', 'Mia', 'visited'] }))).toBeUndefined();
        });

        test('correctOrder must be an exact multiset permutation of tiles (duplicates respected)', () => {
            expect(validateInteractionPayload(sentenceBuild({ tiles: ['the', 'cat', 'the', 'dog', 'chased'], correctOrder: ['the', 'dog', 'chased', 'the', 'cat'] }))).toBeDefined();
            expect(validateInteractionPayload(sentenceBuild({ tiles: ['the', 'cat', 'the', 'dog', 'chased'], correctOrder: ['the', 'the', 'the', 'cat', 'dog'] }))).toBeUndefined();
            expect(validateInteractionPayload(sentenceBuild({ correctOrder: ['Yesterday', 'Mia', 'went', 'the', 'library', '.'] }))).toBeUndefined();
            expect(validateInteractionPayload(sentenceBuild({ correctOrder: ['Yesterday', 'Mia', 'Visited', 'the', 'library', '.'] }))).toBeUndefined();
        });

        test('lockedPrefixCount is optional and must leave at least one tile free', () => {
            expect(validateInteractionPayload(sentenceBuild({ lockedPrefixCount: undefined }))).toBeDefined();
            expect(validateInteractionPayload(sentenceBuild({ lockedPrefixCount: 0 }))).toBeDefined();
            expect(validateInteractionPayload(sentenceBuild({ lockedPrefixCount: 5 }))).toBeDefined();
            expect(validateInteractionPayload(sentenceBuild({ lockedPrefixCount: 6 }))).toBeUndefined();
            expect(validateInteractionPayload(sentenceBuild({ lockedPrefixCount: -1 }))).toBeUndefined();
            expect(validateInteractionPayload(sentenceBuild({ lockedPrefixCount: 1.5 }))).toBeUndefined();
        });
    });

    describe('listen-first', () => {
        test('requires bounded spokenText and transcriptHint plus a boolean hideTextByDefault', () => {
            expect(validateInteractionPayload(listenFirst({ spokenText: '  ' }))).toBeUndefined();
            expect(validateInteractionPayload(listenFirst({ spokenText: 'x'.repeat(401) }))).toBeUndefined();
            expect(validateInteractionPayload(listenFirst({ transcriptHint: '' }))).toBeUndefined();
            expect(validateInteractionPayload(listenFirst({ hideTextByDefault: 'true' }))).toBeUndefined();
            expect(validateInteractionPayload({ kind: 'listen-first', spokenText: 'Hello.', transcriptHint: 'Hello.' })).toBeUndefined();
            expect(validateInteractionPayload(listenFirst({ hideTextByDefault: false }))).toBeDefined();
        });
    });
});

describe('sanitizeInteractionPayload', () => {
    test('passes valid payloads through as fresh, trimmed copies without mutating the input', () => {
        const input = spotFix({ tokens: [' Yesterday ', 'Mia', 'visit', 'the', 'library', '.'] });
        const before = JSON.stringify(input);
        const output = sanitizeInteractionPayload(input);

        expect(output).toEqual(expect.objectContaining({
            kind: 'spot-fix',
            tokens: ['Yesterday', 'Mia', 'visit', 'the', 'library', '.'],
            bugIndex: 2,
            correctFix: 'visited',
            fixOptions: ['visited', 'visits', 'visit'],
            clueIndex: 0,
            gremlinId: 'clock-thief'
        }));
        expect(output).not.toBe(input);
        expect(output?.tokens).not.toBe(input.tokens);
        expect(JSON.stringify(input)).toBe(before);
    });

    test('strips every key outside the contract, including injected PII and internal fields', () => {
        const output = sanitizeInteractionPayload({
            ...evidenceHighlight(),
            studentName: 'SENTINEL_STUDENT_NAME',
            apiKey: 'sk-sentinel-key',
            sourceContextSpan: 'leak',
            nested: { anything: true }
        }) as Record<string, unknown>;

        expect(output).toBeDefined();
        expect(Object.keys(output as object).sort()).toEqual(['evidenceIndices', 'kind', 'passageSegments']);
        expect(JSON.stringify(output)).not.toContain('SENTINEL_STUDENT_NAME');
        expect(JSON.stringify(output)).not.toContain('sk-sentinel-key');
    });

    test('omits optional fields that were not provided instead of materialising them', () => {
        const evidence = sanitizeInteractionPayload(evidenceHighlight()) as Record<string, unknown>;
        expect(evidence).not.toHaveProperty('scaffoldCandidateIndices');
        expect(evidence).not.toHaveProperty('followUpPrompt');

        const sentence = sanitizeInteractionPayload(sentenceBuild()) as Record<string, unknown>;
        expect(sentence).not.toHaveProperty('lockedPrefixCount');

        const fix = sanitizeInteractionPayload(spotFix({ clueIndex: undefined, gremlinId: undefined })) as Record<string, unknown>;
        expect(fix).not.toHaveProperty('clueIndex');
        expect(fix).not.toHaveProperty('gremlinId');

        const listen = sanitizeInteractionPayload(listenFirst()) as Record<string, unknown>;
        expect(listen).toEqual({
            kind: 'listen-first',
            spokenText: 'The class starts at nine o’clock.',
            transcriptHint: 'The class starts ___ nine o’clock.',
            hideTextByDefault: true
        });
    });

    test('drops malformed payloads so battle can fall back to the choice flow', () => {
        expect(sanitizeInteractionPayload(undefined)).toBeUndefined();
        expect(sanitizeInteractionPayload({ kind: 'spot-fix' })).toBeUndefined();
        expect(sanitizeInteractionPayload(spotFix({ fixOptions: ['visits', 'visit'] }))).toBeUndefined();
        expect(sanitizeInteractionPayload(sentenceBuild({ correctOrder: ['nope', 'nope', 'nope', 'nope', 'nope', 'nope'] }))).toBeUndefined();
        expect(sanitizeInteractionPayload(evidenceHighlight({ evidenceIndices: [99] }))).toBeUndefined();
    });
});

describe('tile matching helpers', () => {
    test('normalises case, punctuation, and whitespace', () => {
        expect(normalizeForTileMatch('  Hello,   World! ')).toBe('hello world');
        expect(normalizeForTileMatch('nine o’clock.')).toBe('nine oclock');
        expect(normalizeForTileMatch('Mia’s')).toBe('mias');
    });

    test('tileSequencesMatch compares order-insensitively only in formatting, not in sequence', () => {
        expect(tileSequencesMatch(['Yesterday ,', 'mia', 'Visited', 'the', 'library', '.'], ['yesterday', 'Mia', 'visited', 'the', 'Library', '.'])).toBe(true);
        expect(tileSequencesMatch(['Mia', 'visited', 'Yesterday', 'the', 'library', '.'], ['Yesterday', 'Mia', 'visited', 'the', 'library', '.'])).toBe(false);
        expect(tileSequencesMatch(['a', 'b'], ['a', 'b', 'c'])).toBe(false);
    });
});
