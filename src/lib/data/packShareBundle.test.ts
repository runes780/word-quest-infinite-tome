import {
    MAX_DECODED_SHARE_BYTES,
    MAX_QR_SHARE_URL_CHARS,
    PACK_SHARE_HASH_PREFIX,
    buildPackShareLink,
    decodePackShareHash,
    matchBuiltinPackReference
} from './packShareBundle';
import { STARTER_UNIT_PACKS, WHISPERING_HARBOR_PACK, WHISPERING_HARBOR_PACK_ID } from './starterUnitPacks';
import { GOLDEN_UNIT_PACK, GOLDEN_UNIT_PACK_ID } from './goldenUnitPack';
import { UnitPackValidationError, buildReviewedUnitPack, type ReviewedUnitPack } from './unitPack';
import { base64UrlEncode, utf8Encode } from '@/lib/offline/byteUtils';
import { deflateRaw } from '@/lib/offline/rawDeflate';
import { renderQrSvgData } from '@/lib/offline/qrSvg';

const ORIGIN = window.location.origin;

/** Three short, valid, teacher-authored practice items (no measurement roles, no mechanics). */
function tinyItem(index: number, stem: string, answer: string, context: string): Record<string, unknown> {
    return {
        id: `booster-${index}`,
        type: 'grammar',
        question: stem,
        options: [answer, 'go', 'goes', 'going'].map((option, optionIndex) => (optionIndex === 0 ? answer : option)),
        correctIndex: 0,
        correctAnswer: answer,
        explanation: `Yesterday points to the past, so ${answer} is correct.`,
        hint: 'Find the past-time word first.',
        skillTag: `past_tense:booster_${index}`,
        difficulty: 'medium',
        questionMode: 'choice',
        learningObjectiveId: 'past_tense_basic',
        assessmentRole: 'practice',
        reviewerStatus: 'educator-edited',
        sourceContextSpan: context,
        itemFamilyId: `family_booster_${index}`,
        contextId: `booster_context_${index}`
    };
}

const TINY_INPUT = {
    packId: 'grade-five-booster',
    title: 'Grade 5 Booster',
    titleZh: '五年级强化',
    gradeBand: 'grade-5',
    reviewerStatus: 'educator-edited' as const,
    createdAt: '2026-12-16T00:00:00.000Z',
    items: [
        tinyItem(1, 'Yesterday, Ava ___ (go) to the park. Choose the correct past-tense verb.', 'went', 'Yesterday, Ava went to the park.'),
        tinyItem(2, 'Last night, Ben ___ (see) a comet. Choose the correct past-tense verb.', 'saw', 'Last night, Ben saw a comet.'),
        tinyItem(3, 'On Monday, Cleo ___ (take) the bus. Choose the correct past-tense verb.', 'took', 'On Monday, Cleo took the bus.')
    ]
};

const customBundle = (payload: Uint8Array, kind: 'u' | 'z' = 'u') => `${PACK_SHARE_HASH_PREFIX}${kind}:${base64UrlEncode(payload)}`;
const rawBundle = (text: string) => customBundle(utf8Encode(text));
/** `#wqpack=z:` + base64url(raw DEFLATE of the UTF-8 text): the wire form the encoder produces. */
const deflateBundle = (text: string) => `${PACK_SHARE_HASH_PREFIX}z:${base64UrlEncode(deflateRaw(utf8Encode(text)))}`;

describe('packShareBundle constants', () => {
    test('pins the URL namespace and the two honest limits', () => {
        expect(PACK_SHARE_HASH_PREFIX).toBe('#wqpack=');
        expect(MAX_DECODED_SHARE_BYTES).toBe(131072);
        expect(MAX_QR_SHARE_URL_CHARS).toBe(1200);
    });
});

describe('packShareBundle built-in reference (b:)', () => {
    test.each(STARTER_UNIT_PACKS)('$pack.packId round-trips as a tiny QR-eligible reference', (meta) => {
        const link = buildPackShareLink(meta.pack);
        expect(link.encoding).toBe('builtin');
        expect(link.fragment).toBe(`#wqpack=b:${meta.pack.packId}`);
        expect(link.url).toBe(`${ORIGIN}/demo${link.fragment}`);
        expect(link.qrEligible).toBe(true);
        expect(link.oversized).toBe(false);
        expect(link.url.length).toBeLessThan(200);
        // Only the page path travels before the fragment: no query string, no pack text outside the hash.
        const parsed = new URL(link.url);
        expect(parsed.origin).toBe(ORIGIN);
        expect(parsed.pathname).toBe('/demo');
        expect(parsed.search).toBe('');
        expect(parsed.hash).toBe(link.fragment);
        expect(link.fragment).not.toMatch(/[A-Z%/+]/);

        const decoded = decodePackShareHash(link.fragment);
        expect(decoded.valid).toBe(true);
        if (!decoded.valid) return;
        expect(decoded.source).toBe('builtin');
        expect(decoded.pack).toEqual(meta.pack);
        // The full URL decodes too (a learner pastes the whole address bar).
        expect(decodePackShareHash(link.url)).toEqual(decoded);
        // The reference is tiny enough for a crisp symbol at every origin a classroom uses.
        const qr = renderQrSvgData(`https://192.168.1.20:3000/demo${link.fragment}`);
        expect(qr?.version).toBeLessThanOrEqual(4);
    });

    test('the full chapter is a reference; a subset carries its ids in pack order and decodes losslessly', () => {
        const chapter = WHISPERING_HARBOR_PACK;
        expect(matchBuiltinPackReference(chapter)).toEqual({ packId: WHISPERING_HARBOR_PACK_ID, itemIds: null });

        const subset = { ...chapter, items: chapter.items.slice(0, 6) };
        const link = buildPackShareLink(subset);
        expect(link.encoding).toBe('builtin');
        expect(link.fragment).toBe(`#wqpack=b:${WHISPERING_HARBOR_PACK_ID}:${chapter.items.slice(0, 6).map((item) => item.id).join(',')}`);
        expect(link.qrEligible).toBe(true);
        expect(link.fragment.length).toBeLessThan(250);
        const decoded = decodePackShareHash(link.fragment);
        expect(decoded.valid).toBe(true);
        if (decoded.valid) expect(decoded.pack).toEqual(subset);

        // A re-ordered chapter keeps the new order (ids are listed in pack order, not chapter order).
        const reordered = { ...chapter, items: [chapter.items[3], chapter.items[0], chapter.items[1]] };
        const reorderedLink = buildPackShareLink(reordered);
        expect(reorderedLink.fragment).toBe(`#wqpack=b:${WHISPERING_HARBOR_PACK_ID}:${reordered.items.map((item) => item.id).join(',')}`);
        const reorderedDecoded = decodePackShareHash(reorderedLink.fragment);
        expect(reorderedDecoded.valid).toBe(true);
        if (reorderedDecoded.valid) expect(reorderedDecoded.pack?.items.map((item) => item.id)).toEqual(reordered.items.map((item) => item.id));
    });

    test('a pack that differs from the chapter in any field is never encoded as a reference', () => {
        const chapter = WHISPERING_HARBOR_PACK;
        const editedTitle = { ...chapter, title: 'Harbor (edited)' };
        const editedStatus = { ...chapter, reviewerStatus: 'educator-edited' as const };
        const otherPackId = { ...chapter, packId: 'my-harbor' };
        const editedItem = { ...chapter, items: chapter.items.map((item, index) => (index === 0 ? { ...item, explanation: `${item.explanation} (edited)` } : item)) };
        const changedTitleZh = { ...chapter, titleZh: '改过的标题' };
        const changedGrade = { ...chapter, gradeBand: 'grade-6' };
        const addedDescription = { ...chapter, description: 'A different description.' };
        const changedCreatedAt = { ...chapter, createdAt: '2027-01-01T00:00:00.000Z' };
        for (const pack of [editedTitle, editedStatus, otherPackId, editedItem, changedTitleZh, changedGrade, addedDescription, changedCreatedAt]) {
            expect(matchBuiltinPackReference(pack as ReviewedUnitPack)).toBeNull();
            expect(buildPackShareLink(pack as ReviewedUnitPack).encoding).toBe('custom');
        }
        const invalid: unknown = { ...chapter, items: [{ ...chapter.items[0], question: 'Read: "Lin gave the map." Read the sentence and answer.' }, chapter.items[1], chapter.items[2]] };
        expect(matchBuiltinPackReference(invalid as ReviewedUnitPack)).toBeNull();
    });

    test('resolves the base URL cleanly: explicit bases keep path and query but drop an old fragment; no base uses the page origin', () => {
        const pack = STARTER_UNIT_PACKS[0].pack;
        const fragment = `#wqpack=b:${pack.packId}`;
        expect(buildPackShareLink(pack, 'https://classroom.example/demo').url).toBe(`https://classroom.example/demo${fragment}`);
        expect(buildPackShareLink(pack, 'https://classroom.example/app/?tab=desk#old').url).toBe(`https://classroom.example/app/?tab=desk${fragment}`);
        expect(buildPackShareLink(pack, '  https://classroom.example/  ').url).toBe(`https://classroom.example/${fragment}`);
        expect(buildPackShareLink(pack, '/demo').url).toBe(`/demo${fragment}`);
        // No base at all: the browser's own origin, on the learner desk page.
        expect(buildPackShareLink(pack).url).toBe(`${ORIGIN}/demo${fragment}`);
        expect(buildPackShareLink(pack, '   ').url).toBe(`${ORIGIN}/demo${fragment}`);
    });

    test('refuses to mint a built-in subset link below the validator minimum (the receiver would reject it)', () => {
        const chapter = WHISPERING_HARBOR_PACK;
        expect(() => buildPackShareLink({ ...chapter, items: chapter.items.slice(0, 2) })).toThrow(UnitPackValidationError);
        expect(() => buildPackShareLink(null as unknown as ReviewedUnitPack)).toThrow(TypeError);
    });
});

describe('packShareBundle custom bundle (u: / z:)', () => {
    test('an edited or teacher-authored pack becomes a compressed custom bundle that decodes to the very same pack', () => {
        const edited = buildReviewedUnitPack({
            packId: 'edited-golden-chapter',
            title: 'Lost Clockwork Library (my edits)',
            titleZh: '失落的发条图书馆（已修改）',
            gradeBand: 'upper-primary',
            reviewerStatus: 'educator-edited',
            createdAt: '2026-12-16T00:00:00.000Z',
            items: GOLDEN_UNIT_PACK.items.map((item, index) => (index === 0 ? { ...item, explanation: `${item.explanation} Edited by the teacher.` } : item))
        });
        const link = buildPackShareLink(edited);
        expect(link.encoding).toBe('custom');
        expect(link.fragment.startsWith('#wqpack=z:')).toBe(true);
        expect(link.oversized).toBe(false);
        expect(link.byteLength).toBeGreaterThan(20000);
        // A full chapter is far too dense for a classroom camera; the codec says so honestly.
        expect(link.url.length).toBeGreaterThan(MAX_QR_SHARE_URL_CHARS);
        expect(link.qrEligible).toBe(false);
        const decoded = decodePackShareHash(link.fragment);
        expect(decoded.valid).toBe(true);
        if (decoded.valid) {
            expect(decoded.source).toBe('custom');
            expect(decoded.pack).toEqual(edited);
        }
    });

    test('a small custom pack is honest about QR eligibility: eligible under the limit, not over it', () => {
        const tiny = buildReviewedUnitPack(TINY_INPUT);
        const link = buildPackShareLink(tiny);
        expect(link.encoding).toBe('custom');
        expect(link.fragment.startsWith('#wqpack=z:')).toBe(true);
        expect(link.url.length).toBeLessThan(MAX_QR_SHARE_URL_CHARS);
        expect(link.qrEligible).toBe(true);
        expect(renderQrSvgData(link.url)).not.toBeNull();
        const decoded = decodePackShareHash(link.fragment);
        expect(decoded.valid).toBe(true);
        if (decoded.valid) expect(decoded.pack).toEqual(tiny);

        const padded = buildReviewedUnitPack({
            ...TINY_INPUT,
            items: TINY_INPUT.items.map((item, index) => ({
                ...item,
                question: `${item.question as string} ${'Choose the correct past-tense verb. '.repeat(10)}`,
                explanation: `Explanation ${index}: ${'Yesterday points to the past, so the finished form of the verb is needed here. '.repeat(4)}`,
                hint: `Hint ${index}: ${'Find the past-time word first. '.repeat(6)}`,
                sourceContextSpan: `Context ${index}: ${'The sentence talks about a finished past action. '.repeat(12)}`
            }))
        });
        expect(padded.items).toHaveLength(3);
        const paddedLink = buildPackShareLink(padded);
        expect(paddedLink.qrEligible).toBe(paddedLink.url.length <= MAX_QR_SHARE_URL_CHARS);
        expect(paddedLink.qrEligible).toBe(false);
        expect(decodePackShareHash(paddedLink.fragment).valid).toBe(true);
    });

    test('is deterministic and picks the shorter of u: and z:', () => {
        const tiny = buildReviewedUnitPack(TINY_INPUT);
        const first = buildPackShareLink(tiny);
        const second = buildPackShareLink(tiny);
        expect(second).toEqual(first);
        expect(second.fragment).toBe(first.fragment);
        const raw = `u:${base64UrlEncode(utf8Encode(JSON.stringify(tiny)))}`;
        expect(first.fragment).toBe(`#wqpack=z:${first.fragment.slice('#wqpack=z:'.length)}`);
        expect(raw.length).toBeGreaterThan(first.payloadChars);
        // A tiny incompressible payload would fall back to u:, and the decoder reads both forms.
        expect(decodePackShareHash(rawBundle(JSON.stringify(tiny)))).toEqual(decodePackShareHash(first.fragment));
        expect(decodePackShareHash(deflateBundle(JSON.stringify(tiny)))).toEqual(decodePackShareHash(first.fragment));
    });

    test('refuses to mint a link for an invalid custom pack', () => {
        const leaky = JSON.parse(JSON.stringify(buildReviewedUnitPack(TINY_INPUT))) as Record<string, unknown>;
        leaky.schoolId = 'SENTINEL_SCHOOL';
        expect(() => buildPackShareLink(leaky as unknown as ReviewedUnitPack)).toThrow(UnitPackValidationError);
        const unreviewed = JSON.parse(JSON.stringify(buildReviewedUnitPack(TINY_INPUT))) as { items: Array<Record<string, unknown>> };
        unreviewed.items[0].assessmentRole = 'delayed-probe';
        unreviewed.items[0].reviewerStatus = 'unreviewed';
        unreviewed.items[0].probeStage = 'day-1';
        expect(() => buildPackShareLink(unreviewed as unknown as ReviewedUnitPack)).toThrow(/unreviewed-measurement-item/);
    });

    test('an oversized custom pack (> 128 KB) is still described honestly instead of silently truncated', () => {
        const heavy = buildReviewedUnitPack({
            ...TINY_INPUT,
            packId: 'heavy-pack',
            items: Array.from({ length: 60 }, (_, index) => ({
                ...tinyItem(index + 1, `Yesterday, P${index} ___ (go) to the park. ${'Choose the correct past-tense verb. '.repeat(8)}`, 'went', `Context ${index}: ${'The sentence talks about a finished past action. '.repeat(12)}`),
                explanation: `Explanation ${index}: ${'The sentence talks about a finished past action, so the verb takes its past form. '.repeat(4)}`,
                hint: `Hint ${index}: ${'Find the past-time word first. '.repeat(6)}`,
                distractorFeedback: Object.fromEntries(['go', 'goes', 'going'].map((option, optionIndex) => [option, {
                    causeTag: 'tense_confusion',
                    tip: `${option} ${optionIndex}: ${'This is not the finished past form, so it cannot follow a past-time clue. '.repeat(3)}`,
                    tipZh: `${option}：${'这不是已经完成的过去式，所以不能跟在过去时间线索后面。'.repeat(9)}`
                }]))
            }))
        });
        const link = buildPackShareLink(heavy);
        expect(heavy.items).toHaveLength(60);
        expect(link.byteLength).toBeGreaterThan(MAX_DECODED_SHARE_BYTES);
        expect(link.oversized).toBe(true);
        expect(link.qrEligible).toBe(false);
        // The receiver refuses it before parsing anything, with the documented reason.
        expect(decodePackShareHash(link.fragment)).toEqual({ valid: false, error: 'payload-too-large' });
        // The same pack under the cap decodes, so the cap (not the content) is what refused it.
        const lighter = buildReviewedUnitPack({ ...TINY_INPUT, packId: 'lighter-pack', items: TINY_INPUT.items });
        expect(decodePackShareHash(buildPackShareLink(lighter).fragment).valid).toBe(true);
    });

    test('a percent-encoded fragment (a chat app that escapes ":" and ",") still decodes', () => {
        const link = buildPackShareLink({ ...WHISPERING_HARBOR_PACK, items: WHISPERING_HARBOR_PACK.items.slice(0, 4) });
        expect(decodePackShareHash(encodeURIComponent(link.fragment))).toEqual(decodePackShareHash(link.fragment));
    });
});

describe('packShareBundle decoding is a strict trust boundary', () => {
    const tinyJson = JSON.stringify(buildReviewedUnitPack(TINY_INPUT));

    test('refuses an oversized raw hash before decoding a single byte', () => {
        const huge = `${PACK_SHARE_HASH_PREFIX}u:${'a'.repeat(200_001)}`;
        const started = Date.now();
        expect(decodePackShareHash(huge)).toEqual({ valid: false, error: 'fragment-too-large' });
        expect(Date.now() - started).toBeLessThan(200);
        // Just under the cap is examined (and fails later, for the right reason).
        expect(decodePackShareHash(`${PACK_SHARE_HASH_PREFIX}u:${'a'.repeat(199_000)}`)).toEqual({ valid: false, error: 'payload-too-large' });
    });

    test('refuses a decoded payload over 128 KB before any JSON parsing', () => {
        // Valid JSON, a valid pack header, but far too long: the size cap answers, not the validator.
        const big = rawBundle(`{"format":"word-quest-unit-pack","version":1,"pad":"${'x'.repeat(131_100)}"}`);
        const started = Date.now();
        const result = decodePackShareHash(big);
        expect(result).toEqual({ valid: false, error: 'payload-too-large' });
        expect(Date.now() - started).toBeLessThan(500);
        // Exactly at the cap is parsed (trailing whitespace is legal JSON, so this pack even validates) ...
        const atCap = utf8Encode(tinyJson);
        const padded = new Uint8Array(MAX_DECODED_SHARE_BYTES);
        padded.set(atCap);
        padded.fill(0x20, atCap.length);
        expect(decodePackShareHash(customBundle(padded)).valid).toBe(true);
        // ... and one byte over the cap is refused before any parsing.
        const overCap = new Uint8Array(MAX_DECODED_SHARE_BYTES + 1);
        overCap.set(atCap);
        expect(decodePackShareHash(customBundle(overCap))).toEqual({ valid: false, error: 'payload-too-large' });
    });

    test('a compressed bomb expands no further than the cap and is refused quickly', () => {
        const bomb = deflateBundle(`{"format":"word-quest-unit-pack","version":1,"pad":"${'x'.repeat(4_000_000)}"}`);
        // Fixed-Huffman blocks compress a run about 120:1 (zlib's dynamic blocks reach ~1000:1).
        expect(bomb.length * 100).toBeLessThan(4_000_000);
        const started = Date.now();
        expect(decodePackShareHash(bomb)).toEqual({ valid: false, error: 'payload-too-large' });
        expect(Date.now() - started).toBeLessThan(1000);
    });

    test.each([
        ['invalid base64url characters', () => `${PACK_SHARE_HASH_PREFIX}u:!!!!`, 'invalid-base64'],
        ['a stray plus or slash', () => `${PACK_SHARE_HASH_PREFIX}u:a+b/c`, 'invalid-base64'],
        ['base64url of a non-JSON payload', () => rawBundle('this is not json'), 'invalid-json'],
        ['base64url of a JSON array', () => rawBundle('[1,2,3]'), 'invalid-pack:not-an-object'],
        ['a JSON object that is not a pack', () => rawBundle('{"hello":"world"}'), 'invalid-pack:unsupported-format'],
        ['invalid UTF-8 bytes', () => customBundle(Uint8Array.from([0xff, 0xfe, 0xfd])), 'invalid-utf8'],
        ['an overlong UTF-8 encoding', () => customBundle(Uint8Array.from([0xc0, 0x80])), 'invalid-utf8'],
        ['corrupt compressed data', () => customBundle(Uint8Array.from({ length: 64 }, (_, index) => (index * 37 + 11) & 0xff), 'z'), 'corrupt-compressed'],
        ['truncated compressed data', () => `${PACK_SHARE_HASH_PREFIX}z:${base64UrlEncode(deflateRaw(utf8Encode(tinyJson)).slice(0, 20))}`, 'corrupt-compressed'],
        ['compressed non-JSON', () => deflateBundle('not json at all'), 'invalid-json'],
        ['empty payload', () => PACK_SHARE_HASH_PREFIX, 'empty-payload'],
        ['empty builtin item list', () => `${PACK_SHARE_HASH_PREFIX}b:${GOLDEN_UNIT_PACK_ID}:`, 'empty-builtin-items'],
        ['empty input', () => '', 'empty'],
        ['another feature\'s hash', () => '#settings=open', 'not-a-share-hash'],
        ['a bare word', () => 'wqpack=b:golden-lost-clockwork-library', 'not-a-share-hash'],
        ['unknown encoding', () => `${PACK_SHARE_HASH_PREFIX}x:abc`, 'unknown-encoding:x'],
        ['unknown built-in pack', () => `${PACK_SHARE_HASH_PREFIX}b:no-such-chapter`, 'unknown-builtin-pack:no-such-chapter'],
        ['a built-in id with markup', () => `${PACK_SHARE_HASH_PREFIX}b:<script>alert(1)</script>`, 'unknown-builtin-pack:scriptalert1script'],
        ['unknown built-in item', () => `${PACK_SHARE_HASH_PREFIX}b:${GOLDEN_UNIT_PACK_ID}:no-such-item`, 'unknown-builtin-item:no-such-item'],
        ['a tampered item id', () => `${PACK_SHARE_HASH_PREFIX}b:${GOLDEN_UNIT_PACK_ID}:past-visited-spot-fix,past-visited-spot-FiX`, 'unknown-builtin-item:past-visited-spot-fix'],
        ['a duplicated built-in item', () => `${PACK_SHARE_HASH_PREFIX}b:${GOLDEN_UNIT_PACK_ID}:past-visited-spot-fix,past-visited-spot-fix,past-played-spot-fix`, 'duplicate-builtin-item:past-visited-spot-fix'],
        ['too many built-in items', () => `${PACK_SHARE_HASH_PREFIX}b:${GOLDEN_UNIT_PACK_ID}:${GOLDEN_UNIT_PACK.items.map((item) => item.id).join(',')},past-visited-spot-fix`, 'too-many-builtin-items'],
        ['a built-in subset under three items', () => `${PACK_SHARE_HASH_PREFIX}b:${GOLDEN_UNIT_PACK_ID}:past-visited-spot-fix,past-played-spot-fix`, 'invalid-pack:too-few-items:2']
    ])('rejects %s without throwing', (_label, make, error) => {
        expect(decodePackShareHash(make())).toEqual({ valid: false, error });
    });

    test('rejects an unreviewed measurement item, an answer-leaking stem, and PII-like keys exactly like a bad file', () => {
        const unreviewed = JSON.parse(tinyJson) as { items: Array<Record<string, unknown>> };
        unreviewed.items[0] = { ...unreviewed.items[0], assessmentRole: 'delayed-probe', reviewerStatus: 'unreviewed', probeStage: 'day-1' };
        expect(decodePackShareHash(rawBundle(JSON.stringify(unreviewed)))).toEqual({
            valid: false,
            error: 'invalid-pack:unreviewed-measurement-item:0:booster-1'
        });

        const leaking = JSON.parse(tinyJson) as { items: Array<Record<string, unknown>> };
        // The stem prints its own answer, so the T01 detector quarantines it and two items remain.
        leaking.items[1] = { ...leaking.items[1], question: 'Last night, Ben saw (see) a comet. Choose the correct past-tense verb.' };
        expect(decodePackShareHash(rawBundle(JSON.stringify(leaking)))).toEqual({ valid: false, error: 'invalid-pack:too-few-valid-items:2' });

        const leaky = JSON.parse(tinyJson) as Record<string, unknown>;
        leaky.schoolId = 'SENTINEL_SCHOOL';
        expect(decodePackShareHash(rawBundle(JSON.stringify(leaky)))).toEqual({ valid: false, error: 'invalid-pack:forbidden-key:schoolId@$' });

        const nestedLeak = JSON.parse(tinyJson) as { items: Array<Record<string, unknown>> };
        nestedLeak.items[2] = { ...nestedLeak.items[2], interactionPayload: { kind: 'listen-first', spokenText: 'x', studentName: 'SENTINEL' } };
        expect(decodePackShareHash(deflateBundle(JSON.stringify(nestedLeak)))).toEqual({ valid: false, error: 'invalid-pack:forbidden-key:studentName@$.items[2].interactionPayload' });
    });

    test('rejects prototype-pollution keys anywhere in the payload and never touches Object.prototype', () => {
        const top = JSON.parse(tinyJson) as Record<string, unknown>;
        top.__proto__ = { reviewerStatus: 'system-reviewed' };
        const topJson = JSON.stringify(top).replace('"items"', '"__proto__":{"reviewerStatus":"system-reviewed"},"items"');
        expect(decodePackShareHash(rawBundle(topJson))).toEqual({ valid: false, error: 'unsafe-key' });

        const nested = tinyJson.replace('"assessmentRole":"practice"', '"constructor":{"prototype":{"polluted":true}},"assessmentRole":"practice"');
        expect(nested).not.toBe(tinyJson);
        expect(decodePackShareHash(rawBundle(nested))).toEqual({ valid: false, error: 'unsafe-key' });
        expect(({} as { polluted?: unknown }).polluted).toBeUndefined();
        expect(Object.prototype.hasOwnProperty.call(Object.prototype, 'reviewerStatus')).toBe(false);
    });

    test('never throws on random or hostile hashes', () => {
        let state = 42;
        const next = () => {
            state = (state * 1664525 + 1013904223) >>> 0;
            return state / 0x100000000;
        };
        const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-_:,.%#/?=&[]{}"\'\\+/\u4e2d\ud83c\udf83';
        for (let iteration = 0; iteration < 3000; iteration += 1) {
            const length = Math.floor(next() * 120);
            let hash = PACK_SHARE_HASH_PREFIX;
            const roll = next();
            if (roll < 0.1) hash = '';
            else if (roll < 0.2) hash = '#';
            else if (roll < 0.3) hash = 'https://x.test/demo' + PACK_SHARE_HASH_PREFIX;
            else if (roll < 0.4) hash = PACK_SHARE_HASH_PREFIX + ['b:', 'u:', 'z:', 'b:golden-lost-clockwork-library:', 'b:starter-moonlit-observatory:'][iteration % 5];
            for (let index = 0; index < length; index += 1) hash += alphabet[Math.floor(next() * alphabet.length)];
            let result: ReturnType<typeof decodePackShareHash> | undefined;
            expect(() => {
                result = decodePackShareHash(hash);
            }).not.toThrow();
            const outcome = result as ReturnType<typeof decodePackShareHash> | undefined;
            expect(outcome).toBeDefined();
            expect(typeof outcome?.valid).toBe('boolean');
            if (!outcome?.valid) expect(typeof outcome.error).toBe('string');
            else expect(outcome.pack.items.length).toBeGreaterThanOrEqual(3);
        }
    });
});
