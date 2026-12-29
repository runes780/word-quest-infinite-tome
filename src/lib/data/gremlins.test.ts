import { LEARNING_OBJECTIVES, normalizeCauseTag } from './learningObjectives';
import {
    GREMLINS,
    countGremlinCatches,
    getGremlin,
    gremlinForCauseTag,
    gremlinForObjective,
    gremlinName,
    gremlinStrategyTip,
    gremlinTagline,
    isGremlinId,
    type GremlinId
} from './gremlins';

const EXPECTED_IDS: GremlinId[] = ['clock-thief', 'echo-skip', 'signpost', 'mirror-trick', 'fog-clue', 'word-swap'];

describe('misconception gremlin registry', () => {
    test('registers exactly the six designed Gremlins with unique ids', () => {
        expect(GREMLINS.map((gremlin) => gremlin.id)).toEqual(EXPECTED_IDS);
        expect(new Set(GREMLINS.map((gremlin) => gremlin.id)).size).toBe(GREMLINS.length);
    });

    test('every registered learning objective resolves to exactly one Gremlin', () => {
        LEARNING_OBJECTIVES.forEach((objective) => {
            const owners = GREMLINS.filter((gremlin) => gremlin.objectiveIds.includes(objective.objectiveId));
            expect(owners).toHaveLength(1);
            expect(gremlinForObjective(objective.objectiveId)?.id).toBe(owners[0].id);
        });
        expect(gremlinForObjective('reading_detail')?.id).toBe('fog-clue');
        expect(gremlinForObjective('reading_inference')?.id).toBe('fog-clue');
        expect(gremlinForObjective('not_an_objective')).toBeUndefined();
        expect(gremlinForObjective(undefined)).toBeUndefined();
    });

    test('every Gremlin carries complete bilingual copy and a distinct colour-blind-safe accent with a glyph', () => {
        const hexes = new Set<string>();
        GREMLINS.forEach((gremlin) => {
            expect(gremlin.name).toMatch(/Gremlin$/);
            expect(gremlin.nameZh.length).toBeGreaterThan(2);
            expect(gremlin.tagline.length).toBeGreaterThan(20);
            expect(gremlin.taglineZh.length).toBeGreaterThan(6);
            expect(gremlin.strategyTip.length).toBeGreaterThan(20);
            expect(gremlin.strategyTipZh.length).toBeGreaterThan(6);
            expect(/[\u3400-\u9FFF]/.test(gremlin.nameZh + gremlin.taglineZh + gremlin.strategyTipZh)).toBe(true);
            expect(gremlin.glyph.length).toBeGreaterThan(0);
            expect(gremlin.accent.hex).toMatch(/^#[0-9A-F]{6}$/);
            expect(gremlin.accent.token).toMatch(/^text-[a-z]+-\d{3}$/);
            hexes.add(gremlin.accent.hex.toUpperCase());
            expect(gremlin.objectiveIds.length).toBeGreaterThan(0);
            expect(gremlin.causeTags.length).toBeGreaterThan(0);
        });
        expect(hexes.size).toBe(GREMLINS.length);
    });

    test('exposes typed lookups and rejects unknown ids', () => {
        expect(isGremlinId('clock-thief')).toBe(true);
        expect(isGremlinId('gremlin')).toBe(false);
        expect(isGremlinId(undefined)).toBe(false);
        expect(getGremlin('signpost')?.nameZh).toBe('迷路路标怪');
        expect(getGremlin('nope')).toBeUndefined();
        expect(getGremlin(null)).toBeUndefined();
    });

    test('maps canonical cause tags to the owning Gremlin and never invents a villain for unknown tags', () => {
        expect(gremlinForCauseTag(normalizeCauseTag('tense'))?.id).toBe('clock-thief');
        expect(gremlinForCauseTag(normalizeCauseTag('past tense'))?.id).toBe('clock-thief');
        expect(gremlinForCauseTag(normalizeCauseTag('plural form'))?.id).toBe('echo-skip');
        expect(gremlinForCauseTag(normalizeCauseTag('pronoun'))?.id).toBe('mirror-trick');
        expect(gremlinForCauseTag(normalizeCauseTag('why inference'))?.id).toBe('fog-clue');
        expect(gremlinForCauseTag(normalizeCauseTag('vocab meaning'))?.id).toBe('word-swap');
        expect(gremlinForCauseTag('preposition_under')?.id).toBe('signpost');
        expect(gremlinForCauseTag('collocation_mixup')?.id).toBe('signpost');
        expect(gremlinForCauseTag('some_random_tag')).toBeUndefined();
        expect(gremlinForCauseTag(undefined)).toBeUndefined();
    });

    test('unified taxonomy (P1-5): distractor_trap is the Clock-Thief\'s, so authored trap counts never drop off a heatmap', () => {
        expect(gremlinForCauseTag('distractor_trap')?.id).toBe('clock-thief');
        expect(gremlinForCauseTag(normalizeCauseTag('distractor trap'))?.id).toBe('clock-thief');
        expect(gremlinForCauseTag(normalizeCauseTag('trap option'))?.id).toBe('clock-thief');
        expect(getGremlin('clock-thief')?.causeTags).toEqual(['tense_confusion', 'distractor_trap']);
    });

    test('unified taxonomy (P1-5): every canonical curriculum cause tag resolves to exactly one Gremlin, and no tag is shared', () => {
        // The closed allowlist a classroom receipt may tally (mirrors `classroomReceipt.ts` and the pack tests).
        const canonicalTags = [
            'tense_confusion', 'vocab_meaning', 'distractor_trap', 'pronoun_reference', 'inference_gap',
            'spelling_or_form', 'collocation_mixup', 'preposition_place_time', 'reading_detail', 'detail',
            // Legacy spellings older receipts may still carry.
            'preposition'
        ];
        const ownerIds = canonicalTags.map((tag) => {
            const owners = GREMLINS.filter((gremlin) => gremlin.causeTags.includes(tag));
            // Every canonical tag (the legacy `preposition` spelling included) has exactly one registry owner.
            expect(owners.length).toBe(1);
            expect(gremlinForCauseTag(tag)?.id).toBe(owners[0].id);
            return owners[0].id;
        });
        expect(ownerIds).toEqual([
            'clock-thief', 'word-swap', 'clock-thief', 'mirror-trick', 'fog-clue',
            'echo-skip', 'signpost', 'signpost', 'fog-clue', 'fog-clue', 'signpost'
        ]);
        const claimed = GREMLINS.flatMap((gremlin) => gremlin.causeTags);
        expect(new Set(claimed).size).toBe(claimed.length);
    });

    test('returns localized names, taglines, and strategy tips', () => {
        const clockThief = getGremlin('clock-thief')!;
        expect(gremlinName(clockThief, 'en')).toBe('Clock-Thief Gremlin');
        expect(gremlinName(clockThief, 'zh')).toBe('时光偷词怪');
        expect(gremlinTagline(clockThief, 'zh')).toBe(clockThief.taglineZh);
        expect(gremlinStrategyTip(clockThief, 'en')).toContain('past-time word');
        expect(gremlinStrategyTip(clockThief, 'zh')).toContain('-ed');
    });

    test('clock-thief guidance teaches regular -ed AND irregular shape-shifters in both languages (anti-overgeneralization guard)', () => {
        const clockThief = getGremlin('clock-thief')!;

        // English tagline and strategy tip both name the regular rule and the irregular shift with the same two examples.
        [clockThief.tagline, clockThief.strategyTip].forEach((copy) => {
            expect(copy).toContain('-ed');
            expect(copy).toMatch(/regular/i);
            expect(copy).toMatch(/irregular/i);
            expect(copy).toMatch(/shape-shift/i);
            expect(copy).toMatch(/go\s*->\s*went/);
            expect(copy).toMatch(/see\s*->\s*saw/);
        });
        // The tip stays actionable: find the past-time clue, then pick the right move per verb, and never blind-add -ed.
        expect(clockThief.strategyTip).toMatch(/^Hunt for the past-time word \(yesterday, last week, ago\)/);
        expect(clockThief.strategyTip).toMatch(/visit\s*->\s*visited/);
        expect(clockThief.strategyTip).toMatch(/never just add -ed/i);

        // Chinese tagline and strategy tip carry the same two moves with matching examples.
        [clockThief.taglineZh, clockThief.strategyTipZh].forEach((copy) => {
            expect(copy).toContain('-ed');
            expect(copy).toContain('不规则动词');
            expect(copy).toMatch(/go\s*→\s*went/);
            expect(copy).toMatch(/see\s*→\s*saw/);
            expect(/[\u3400-\u9FFF]/.test(copy)).toBe(true);
        });
        expect(clockThief.strategyTipZh).toMatch(/^先找过去时间词（yesterday、last week、ago）/);
        expect(clockThief.strategyTipZh).toContain('规则动词');
        expect(clockThief.strategyTipZh).toMatch(/visit\s*→\s*visited/);
        expect(clockThief.strategyTipZh).toMatch(/千万别直接加 -ed/);

        // Bilingual accessors surface the upgraded copy; registry identity is unchanged.
        expect(gremlinTagline(clockThief, 'en')).toBe(clockThief.tagline);
        expect(gremlinStrategyTip(clockThief, 'en')).toContain('go -> went');
        expect(gremlinStrategyTip(clockThief, 'zh')).toContain('go → went');
        expect(clockThief).toEqual(expect.objectContaining({
            id: 'clock-thief',
            name: 'Clock-Thief Gremlin',
            nameZh: '时光偷词怪',
            glyph: '-ed',
            accent: { hex: '#D55E00', token: 'text-orange-700' },
            objectiveIds: ['past_tense_basic'],
            causeTags: ['tense_confusion', 'distractor_trap']
        }));
    });

    test('counts catches per Gremlin id in registry order and ignores junk', () => {
        const counts = countGremlinCatches(['clock-thief', 'clock-thief', 'fog-clue', 'nope', null, undefined, 'signpost']);
        expect(Object.keys(counts)).toEqual(EXPECTED_IDS);
        expect(counts['clock-thief']).toBe(2);
        expect(counts['fog-clue']).toBe(1);
        expect(counts['signpost']).toBe(1);
        expect(counts['echo-skip']).toBe(0);
        expect(counts['word-swap']).toBe(0);
    });
});
