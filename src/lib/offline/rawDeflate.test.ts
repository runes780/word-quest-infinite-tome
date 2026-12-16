import { deflateRaw, inflateRaw, RawInflateError } from './rawDeflate';
import { base64UrlDecode, base64UrlEncode, utf8Decode, utf8Encode } from './byteUtils';
import { GOLDEN_UNIT_PACK } from '@/lib/data/goldenUnitPack';
import * as zlib from 'zlib';

/** Deterministic xorshift32 so every fuzz run walks the same corrupt streams. */
function prng(seed: number): () => number {
    let state = seed >>> 0 || 1;
    return () => {
        state ^= state << 13;
        state ^= state >>> 17;
        state ^= state << 5;
        state >>>= 0;
        return state / 0x100000000;
    };
}

function randomBytes(length: number, seed: number): Uint8Array {
    const next = prng(seed);
    const bytes = new Uint8Array(length);
    for (let index = 0; index < length; index += 1) bytes[index] = Math.floor(next() * 256);
    return bytes;
}

const equal = (a: Uint8Array, b: Uint8Array) => expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);

describe('byteUtils (pure UTF-8 + base64url, identical in jsdom and browsers)', () => {
    const samples = [
        '',
        'ascii only 0123',
        'Lost Clockwork Library: Past Tense & Story Clues',
        '低语海港地图集：代词指代、推理与不规则过去式',
        'café naïve — ünïcödé ✓',
        'emoji 🎃🔥 and math 𝛑=3.14',
        'mixed 中英文 with punctuation！？',
        '\u0000\u0001 control \u007f',
        'lone high \ud800 surrogate',
        'lone low \udc00 surrogate',
        'two lone \ud800\ud800 high'
    ];

    test.each(samples.map((text, index) => [index, text] as const))('utf8Encode sample %i matches Node (WHATWG) byte for byte, and decodes back strictly', (_index, text) => {
        const encoded = utf8Encode(text);
        expect(Buffer.from(encoded).equals(Buffer.from(text, 'utf8'))).toBe(true);
        const decoded = utf8Decode(encoded);
        // A lone surrogate becomes U+FFFD, exactly as TextEncoder does, so it cannot round-trip as itself.
        const expected = /[\ud800-\udfff](?![\udc00-\udfff])/.test(text) || /^[\udc00-\udfff]|[\ud800-\udbff](?![\udc00-\udfff])/u.test(text)
            ? text.replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '\ufffd')
            : text;
        expect(decoded).toBe(expected);
    });

    test('every code point encodes like Node and round-trips through the strict decoder', () => {
        // Every BMP plane chunk plus a sweep of supplementary code points, in one string.
        let text = '';
        for (let codePoint = 0; codePoint < 0x10000; codePoint += 7) {
            if (codePoint >= 0xd800 && codePoint <= 0xdfff) continue;
            text += String.fromCharCode(codePoint);
        }
        for (let codePoint = 0x10000; codePoint < 0x10ffff; codePoint += 4093) text += String.fromCodePoint(codePoint);
        const encoded = utf8Encode(text);
        expect(Buffer.from(encoded).equals(Buffer.from(text, 'utf8'))).toBe(true);
        expect(utf8Decode(encoded)).toBe(text);
    });

    test.each([
        ['stray continuation byte', [0x80]],
        ['overlong 2-byte form', [0xc0, 0x80]],
        ['illegal C1 byte', [0xc1, 0xbf]],
        ['overlong 3-byte form', [0xe0, 0x80, 0x80]],
        ['UTF-16 surrogate encoded in UTF-8', [0xed, 0xa0, 0x80]],
        ['overlong 4-byte form', [0xf0, 0x80, 0x80, 0x80]],
        ['code point above U+10FFFF', [0xf4, 0x90, 0x80, 0x80]],
        ['illegal F5 byte', [0xf5, 0x80, 0x80, 0x80]],
        ['truncated 3-byte sequence', [0xe4, 0xb8]],
        ['truncated 4-byte sequence', [0xf0, 0x9f, 0x8e]],
        ['missing continuation', [0xe4, 0xb8, 0x41]],
        ['0xFF', [0xff]]
    ])('utf8Decode rejects a malformed sequence (%s) instead of replacing it', (_label, bytes) => {
        expect(utf8Decode(Uint8Array.from(bytes))).toBeNull();
    });

    test('base64url encode/decode agree with Node, with and without padding', () => {
        for (const length of [0, 1, 2, 3, 4, 5, 250, 4096]) {
            const bytes = randomBytes(length, 7 + length);
            const encoded = base64UrlEncode(bytes);
            expect(encoded).toBe(Buffer.from(bytes).toString('base64url'));
            expect(encoded).not.toMatch(/[+/=]/);
            equal(base64UrlDecode(encoded) as Uint8Array, bytes);
            // The same bytes in the *padded* form (Node's standard alphabet, translated to base64url).
            const padded = Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_');
            equal(base64UrlDecode(padded) as Uint8Array, bytes);
        }
    });

    test('base64url decode rejects anything outside the alphabet', () => {
        expect(base64UrlDecode('a+b/')).toBeNull();
        expect(base64UrlDecode('a')).toBeNull();
        // Padded forms are accepted only when the padding count is the canonical one.
        expect(base64UrlDecode('abc=')).toEqual(Uint8Array.from([105, 183]));
        expect(base64UrlDecode('ab==')).toEqual(Uint8Array.from([105]));
        expect(base64UrlDecode('abc==')).toBeNull();
        expect(base64UrlDecode('====')).toBeNull();
        expect(base64UrlDecode('ab=c')).toBeNull();
        expect(base64UrlDecode('ab c')).toBeNull();
        expect(base64UrlDecode('中文')).toBeNull();
        expect(base64UrlDecode('')).toEqual(new Uint8Array(0));
    });
});

describe('rawDeflate (pure TypeScript RFC 1951)', () => {
    const SAMPLES: Array<[string, Uint8Array]> = [
        ['empty', new Uint8Array(0)],
        ['one byte', Uint8Array.from([65])],
        ['three bytes', Uint8Array.from([65, 66, 67])],
        ['a run of one byte', new Uint8Array(100_000).fill(7)],
        ['short repeated sentence', utf8Encode('Nora waters the moon-blooms. '.repeat(4000))],
        ['incompressible random 64 KiB', randomBytes(65_536, 11)],
        ['incompressible random 300 KiB (past the 32 KiB window)', randomBytes(300_000, 13)],
        ['alternating bytes', Uint8Array.from({ length: 70_000 }, (_, index) => (index % 2 ? 0 : 255))],
        ['the Golden Pack JSON', utf8Encode(JSON.stringify(GOLDEN_UNIT_PACK))],
        ['all 256 byte values ascending then shuffled', (() => {
            const out = new Uint8Array(256 * 300);
            const next = prng(3);
            for (let index = 0; index < out.length; index += 1) out[index] = (index * 7 + Math.floor(next() * 3)) & 0xff;
            return out;
        })()]
    ];

    test.each(SAMPLES)('deflateRaw → Node inflateRawSync round-trips exactly (%s)', (_label, data) => {
        const compressed = deflateRaw(data);
        equal(zlib.inflateRawSync(Buffer.from(compressed)), data);
    });

    test.each(SAMPLES)('Node deflateRawSync → inflateRaw round-trips exactly (%s)', (_label, data) => {
        equal(inflateRaw(new Uint8Array(zlib.deflateRawSync(Buffer.from(data))), Math.max(data.length, 1)), data);
    });

    test('inflateRaw reads stored blocks, fixed-Huffman blocks, and multi-block streams', () => {
        const data = utf8Encode('The glasshouse opens at six o’clock. '.repeat(3000));
        const stored = zlib.deflateRawSync(Buffer.from(data), { level: 0 });
        equal(inflateRaw(new Uint8Array(stored), data.length), data);
        const fixed = zlib.deflateRawSync(Buffer.from(data), { strategy: zlib.constants.Z_FIXED });
        equal(inflateRaw(new Uint8Array(fixed), data.length), data);
        const emptyStored = zlib.deflateRawSync(Buffer.from(new Uint8Array(0)), { level: 0 });
        expect(inflateRaw(new Uint8Array(emptyStored), 16)).toEqual(new Uint8Array(0));
    });

    test('inflateRaw ↔ deflateRaw round-trip directly (the path the share link uses)', () => {
        const data = utf8Encode(JSON.stringify(GOLDEN_UNIT_PACK));
        const compressed = deflateRaw(data);
        equal(inflateRaw(compressed, 131072), data);
        expect(inflateRaw(deflateRaw(new Uint8Array(0)), 16)).toEqual(new Uint8Array(0));
    });

    test('is deterministic and actually compresses reviewed pack JSON', () => {
        const data = utf8Encode(JSON.stringify(GOLDEN_UNIT_PACK));
        const first = deflateRaw(data);
        const second = deflateRaw(data);
        equal(first, second);
        expect(first.length).toBeLessThan(data.length * 0.3);
        const zlibSize = zlib.deflateRawSync(Buffer.from(data)).length;
        // Fixed Huffman gives up a little ratio to Node\'s dynamic blocks; it must stay in the same league.
        expect(first.length).toBeLessThan(zlibSize * 1.25);
    });

    test('bounds its output: a zip bomb stops exactly at the cap and reports output-too-large', () => {
        const bomb = new Uint8Array(zlib.deflateRawSync(Buffer.alloc(2_000_000)));
        expect(bomb.length).toBeLessThan(4000);
        expect(bomb.length * 100).toBeLessThan(2_000_000);
        let thrown: unknown;
        try {
            inflateRaw(bomb, 131072);
        } catch (error) {
            thrown = error;
        }
        expect(thrown).toBeInstanceOf(RawInflateError);
        expect((thrown as RawInflateError).code).toBe('output-too-large');
        // Exactly at the cap it inflates fine; one byte less does not.
        const small = new Uint8Array(zlib.deflateRawSync(Buffer.alloc(1000, 9)));
        expect(inflateRaw(small, 1000)).toHaveLength(1000);
        expect(() => inflateRaw(small, 999)).toThrow(RawInflateError);
        expect(() => inflateRaw(small, 0)).toThrow(RawInflateError);
    });

    test('never throws anything but RawInflateError on corrupt, truncated, or random streams', () => {
        const next = prng(2024);
        const valid = deflateRaw(utf8Encode('Yesterday, Mia ___ (visit) the clockwork library.'));
        const cases: Uint8Array[] = [
            Uint8Array.from([0x07]),
            Uint8Array.from([0x01, 0x00]),
            Uint8Array.from([0x03]),
            Uint8Array.from([0x05, 0x00, 0x00]),
            Uint8Array.from([0x01, 0x05, 0x00, 0x00]), // stored block with a bad NLEN
            Uint8Array.from([0x01, 0x05, 0x00, 0xfa, 0xff, 0x01]),
            new Uint8Array(1000).fill(0xff)
        ];
        for (let length = 0; length < valid.length; length += 1) cases.push(valid.subarray(0, length));
        for (let iteration = 0; iteration < 3000; iteration += 1) {
            const bytes = randomBytes(1 + Math.floor(next() * 40), 1000 + iteration);
            // Bias half of the cases toward a plausible header so the fuzzer reaches the decoders.
            if (iteration % 2 === 0) bytes[0] = (next() * 256) & 0xff;
            cases.push(bytes);
        }
        const codes = new Set<RawInflateError['code']>();
        for (const bytes of cases) {
            let thrown: unknown;
            try {
                inflateRaw(bytes, 4096);
            } catch (error) {
                thrown = error;
            }
            if (thrown !== undefined) {
                expect(thrown).toBeInstanceOf(RawInflateError);
                codes.add((thrown as RawInflateError).code);
            }
        }
        expect(codes).toEqual(new Set(['corrupt']));
    });

    test('a stored block may never claim LEN without its bytes, and a back-reference never reaches before the output', () => {
        // Stored block claiming 300 bytes but carrying 4.
        expect(() => inflateRaw(Uint8Array.from([0x01, 0x2c, 0x01, 0xd3, 0xfe, 0x00, 0x00, 0x00, 0x00]), 4096)).toThrow(RawInflateError);
        // Fixed block (BFINAL=1, BTYPE=01): symbol 257 (length 3) then distance code 0 (distance 1) with
        // nothing emitted before it -> 0b010_0000001_00000 packed LSB-first = 0x03 0x02.
        expect(() => inflateRaw(Uint8Array.from([0x03, 0x02]), 4096)).toThrow(RawInflateError);
        // The same pair after one literal 0x00 (0b1_01_00110000_0000001_00000 LSB-first) decodes to a
        // 4-byte run: a valid self-overlapping copy.
        expect(inflateRaw(Uint8Array.from([0x63, 0x00, 0x02, 0x00]), 4096)).toEqual(Uint8Array.from([0, 0, 0, 0]));
    });
});
