import {
    QR_MAX_VERSION,
    QR_QUIET_ZONE_MODULES,
    applyFormatAndVersionInfo,
    buildFunctionMap,
    buildQrCodewords,
    formatInfoBits,
    generateQrMatrix,
    penaltyScore,
    placeCodewords,
    qrCodeStructure,
    qrVersionForBytes,
    reedSolomonGeneratorPoly,
    renderQrSvgData,
    versionInfoBits,
    type QrMatrix
} from './qrSvg';
import { utf8Encode } from './byteUtils';

/** ISO/IEC 18004 total codewords per version (data + error correction), Version 1–40. */
const KNOWN_TOTAL_CODEWORDS = [
    26, 44, 70, 100, 134, 172, 196, 242, 292, 346, 404, 466, 532, 581, 655, 733, 815, 901, 991, 1085,
    1156, 1258, 1364, 1474, 1588, 1706, 1828, 1921, 2051, 2185, 2323, 2465, 2611, 2761, 2876, 3034, 3196, 3362, 3532, 3706
];

/** Published byte-mode capacities (bytes) for Error Correction Level L, Version 1–40. */
const KNOWN_L_BYTE_CAPACITY = [
    17, 32, 53, 78, 106, 134, 154, 192, 230, 271, 321, 367, 425, 458, 520, 586, 644, 718, 792, 858,
    929, 1003, 1091, 1171, 1273, 1367, 1465, 1528, 1628, 1732, 1840, 1952, 2068, 2188, 2303, 2431, 2563, 2699, 2809, 2953
];

/** Published remainder bits per version: none, 7 (V2–6), none (V7–13), 3 (V14–20), 4 (V21–27), 3 (V28–34), none. */
const KNOWN_REMAINDER_BITS = (version: number): number => {
    if (version === 1) return 0;
    if (version <= 6) return 7;
    if (version <= 13) return 0;
    if (version <= 20) return 3;
    if (version <= 27) return 4;
    if (version <= 34) return 3;
    return 0;
};

/** Published alignment-pattern centre coordinates (ISO 18004), a sample across the range. */
const KNOWN_ALIGNMENT_CENTERS: Record<number, number[]> = {
    1: [], 2: [6, 18], 6: [6, 34], 7: [6, 22, 38], 10: [6, 28, 50], 13: [6, 34, 62], 14: [6, 26, 46, 66],
    20: [6, 34, 62, 90], 21: [6, 28, 50, 72, 94], 28: [6, 26, 50, 74, 98, 122], 32: [6, 34, 60, 86, 112, 138],
    35: [6, 30, 54, 78, 102, 126, 150], 40: [6, 30, 58, 86, 114, 142, 170]
};

/** Published L-level block counts (number of RS blocks) for a sample of versions. */
const KNOWN_L_BLOCK_COUNT: Record<number, number> = { 1: 1, 2: 1, 5: 1, 6: 2, 9: 2, 10: 4, 11: 4, 14: 4, 15: 6, 17: 6, 20: 8, 25: 12, 27: 12, 28: 13, 40: 25 };
/** Published L-level EC codewords per block for a sample of versions. */
const KNOWN_L_EC_PER_BLOCK: Record<number, number> = { 1: 7, 2: 10, 3: 15, 4: 20, 5: 26, 6: 18, 9: 30, 10: 18, 13: 26, 14: 30, 15: 22, 16: 24, 17: 28, 18: 30, 20: 28, 22: 28, 23: 30, 25: 26, 26: 28, 27: 30, 40: 30 };

// --- Independent reference helpers (written from the standard, not from qrSvg.ts) -----

/** Independent GF(256) tables with the QR primitive polynomial 0x11D. */
const EXP = new Uint8Array(510);
const LOG = new Uint8Array(256);
(() => {
    let x = 1;
    for (let i = 0; i < 255; i += 1) {
        EXP[i] = x;
        LOG[x] = i;
        x <<= 1;
        if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 510; i += 1) EXP[i] = EXP[i - 255];
})();
const gfMul = (a: number, b: number) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);

/** Evaluates a big-endian codeword polynomial at x = α^exponent (Horner). */
function evaluateAt(codewords: ArrayLike<number>, exponent: number): number {
    const root = EXP[exponent % 255];
    let result = 0;
    for (let index = 0; index < codewords.length; index += 1) result = gfMul(result, root) ^ codewords[index];
    return result;
}

/** Generic mod-2 polynomial remainder of `value` (integer) by `generator` (integer, both big-endian bit strings). */
function mod2Remainder(value: number, generator: number): number {
    const generatorDegree = generator.toString(2).length - 1;
    let work = value;
    for (let bit = work.toString(2).length - 1; bit >= generatorDegree; bit -= 1) {
        if ((work >>> bit) & 1) work ^= generator << (bit - generatorDegree);
    }
    return work;
}

const FORMAT_GENERATOR = 0b10100110111; // x^10 + x^8 + x^5 + x^4 + x^2 + x + 1
const VERSION_GENERATOR = 0b1111100100101; // x^12 + x^11 + x^10 + x^9 + x^8 + x^5 + x^2 + 1

function maskCondition(mask: number, row: number, col: number): boolean {
    switch (mask) {
        case 0: return (row + col) % 2 === 0;
        case 1: return row % 2 === 0;
        case 2: return col % 3 === 0;
        case 3: return (row + col) % 3 === 0;
        case 4: return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0;
        case 5: return ((row * col) % 2) + ((row * col) % 3) === 0;
        case 6: return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
        default: return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
    }
}

interface ReadBack {
    level: number;
    mask: number;
    codewords: number[];
    /** Every non-function module, in zigzag order, after unmasking (data region as the decoder sees it). */
    dataBits: number[];
}

/** Reference decoder front-end (ISO 18004 §8.9 / §8.10 positions): reads both format copies, unmasks, and walks the zigzag. */
function readBack(matrix: QrMatrix): ReadBack {
    const { size, modules, version } = matrix;
    const bit = (row: number, col: number) => (modules[row][col] ? 1 : 0);
    // Copy 1: bits 0-5 down column 8, bit 6 at (7,8), bit 7 at (8,8), bit 8 at (8,7), bits 9-14 along row 8 to col 0.
    let copy1 = 0;
    for (let i = 0; i <= 5; i += 1) copy1 |= bit(i, 8) << i;
    copy1 |= bit(7, 8) << 6;
    copy1 |= bit(8, 8) << 7;
    copy1 |= bit(8, 7) << 8;
    for (let i = 9; i < 15; i += 1) copy1 |= bit(8, 14 - i) << i;
    // Copy 2: bits 0-7 along row 8 from the right edge, bits 8-14 down column 8 from row size-7.
    let copy2 = 0;
    for (let i = 0; i < 8; i += 1) copy2 |= bit(8, size - 1 - i) << i;
    for (let i = 8; i < 15; i += 1) copy2 |= bit(size - 15 + i, 8) << i;
    expect(copy2).toBe(copy1);
    expect(copy1 >>> 15).toBe(0);
    const raw = copy1 ^ 0x5412;
    expect(mod2Remainder(raw, FORMAT_GENERATOR)).toBe(0);
    const dataBits5 = raw >>> 10;
    const level = dataBits5 >>> 3;
    const mask = dataBits5 & 7;
    if (version >= 7) {
        let versionCopy1 = 0;
        for (let i = 0; i < 18; i += 1) versionCopy1 |= bit(Math.floor(i / 3), size - 11 + (i % 3)) << i;
        let versionCopy2 = 0;
        for (let i = 0; i < 18; i += 1) versionCopy2 |= bit(size - 11 + (i % 3), Math.floor(i / 3)) << i;
        expect(versionCopy2).toBe(versionCopy1);
        expect(versionCopy1 >>> 12).toBe(version);
        expect(mod2Remainder(versionCopy1, VERSION_GENERATOR)).toBe(0);
    }
    const functionMap = buildFunctionMap(size, version);
    const dataBits: number[] = [];
    for (let right = size - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        for (let vert = 0; vert < size; vert += 1) {
            for (let side = 0; side < 2; side += 1) {
                const col = right - side;
                const upward = ((right + 1) & 2) === 0;
                const row = upward ? size - 1 - vert : vert;
                if (functionMap[row * size + col]) continue;
                let value = bit(row, col);
                if (maskCondition(mask, row, col)) value ^= 1;
                dataBits.push(value);
            }
        }
    }
    const codewords: number[] = [];
    for (let index = 0; index + 8 <= dataBits.length; index += 8) {
        let byte = 0;
        for (let k = 0; k < 8; k += 1) byte = (byte << 1) | dataBits[index + k];
        codewords.push(byte);
    }
    return { level, mask, codewords, dataBits };
}

/** A payload whose UTF-8 length is exactly the byte capacity of `version`, so the symbol is that version. */
const fillFor = (version: number, seed = 1): string => {
    const capacity = qrCodeStructure(version).byteCapacity;
    let text = '';
    let state = seed;
    while (text.length < capacity) {
        state = (state * 1103515245 + 12345) & 0x7fffffff;
        text += String.fromCharCode(33 + (state % 94));
    }
    return text.slice(0, capacity);
};

const SHARE_URL = 'http://192.168.1.20:3000/demo#wqpack=b:golden-lost-clockwork-library';

// -------------------------------------------------------------------------------------

describe('qrSvg structural tables (ISO/IEC 18004, Level L)', () => {
    test.each(Array.from({ length: QR_MAX_VERSION }, (_, index) => index + 1))('Version %i: totals derived from the geometry, blocks, EC per block, remainder bits and capacity match the published table', (version) => {
        const structure = qrCodeStructure(version);
        expect(structure.size).toBe(17 + 4 * version);
        expect(structure.totalCodewords).toBe(KNOWN_TOTAL_CODEWORDS[version - 1]);
        expect(structure.remainderBits).toBe(KNOWN_REMAINDER_BITS(version));
        expect(structure.byteCapacity).toBe(KNOWN_L_BYTE_CAPACITY[version - 1]);
        expect(structure.dataCodewords).toBe(KNOWN_L_BYTE_CAPACITY[version - 1] + (version <= 9 ? 2 : 3));
        expect(structure.blocks.reduce((sum, block) => sum + block.dataCodewords, 0)).toBe(structure.dataCodewords);
        expect(structure.blocks.reduce((sum, block) => sum + block.ecCodewords, 0) + structure.dataCodewords).toBe(structure.totalCodewords);
        // Block sizes differ by at most one codeword and the shorter group comes first (ISO table order).
        const sizes = structure.blocks.map((block) => block.dataCodewords);
        expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
        expect([...sizes]).toEqual([...sizes].sort((a, b) => a - b));
        if (KNOWN_L_BLOCK_COUNT[version] !== undefined) expect(structure.blocks).toHaveLength(KNOWN_L_BLOCK_COUNT[version]);
        if (KNOWN_L_EC_PER_BLOCK[version] !== undefined) expect(structure.ecCodewordsPerBlock).toBe(KNOWN_L_EC_PER_BLOCK[version]);
        // The function map reserves exactly the modules the codewords and remainder bits do not fill.
        const functionMap = buildFunctionMap(structure.size, version);
        let reserved = 0;
        for (let index = 0; index < functionMap.length; index += 1) reserved += functionMap[index];
        expect(structure.size * structure.size - reserved).toBe(structure.totalCodewords * 8 + structure.remainderBits);
    });

    test('uses the published alignment-pattern centre coordinates', () => {
        for (const [versionText, centers] of Object.entries(KNOWN_ALIGNMENT_CENTERS)) {
            const version = Number(versionText);
            const size = 17 + 4 * version;
            const functionMap = buildFunctionMap(size, version);
            // Row 6 is fully reserved (finders, separators, timing cells, and any alignment footprint on the line),
            // so the function map never leaves a timing-line module to the codeword placement.
            for (let col = 0; col < size; col += 1) expect(functionMap[6 * size + col]).toBe(1);
            for (let row = 0; row < size; row += 1) expect(functionMap[row * size + 6]).toBe(1);
            // Versions >= 7 place alignment patterns *on* the timing lines at their middle centres.
            const middleCenters = centers.filter((center) => center !== 6 && center !== size - 7);
            if (version >= 7) expect(middleCenters.length).toBeGreaterThan(0);
            for (const center of middleCenters) {
                expect(functionMap[6 * size + center]).toBe(1);
                expect(functionMap[center * size + 6]).toBe(1);
            }
        }
    });

    test('rejects versions outside 1..40', () => {
        expect(() => qrCodeStructure(0)).toThrow(RangeError);
        expect(() => qrCodeStructure(41)).toThrow(RangeError);
        expect(() => qrCodeStructure(2.5)).toThrow(RangeError);
        expect(qrVersionForBytes(17)).toBe(1);
        expect(qrVersionForBytes(18)).toBe(2);
        expect(qrVersionForBytes(858)).toBe(20);
        expect(qrVersionForBytes(859)).toBe(21);
        expect(qrVersionForBytes(2953)).toBe(40);
        expect(qrVersionForBytes(2954)).toBeNull();
    });
});

describe('qrSvg Reed-Solomon and BCH codes', () => {
    test('the degree-7 generator polynomial is the published one (V1-L)', () => {
        const poly = Array.from(reedSolomonGeneratorPoly(7));
        expect(poly).toHaveLength(8);
        expect(poly.map((coefficient) => LOG[coefficient])).toEqual([0, 87, 229, 146, 149, 238, 102, 21]);
        // Monic, degree n, with n distinct roots α^0 .. α^(n-1).
        for (const degree of [7, 10, 15, 20, 26, 30]) {
            const generator = Array.from(reedSolomonGeneratorPoly(degree));
            expect(generator).toHaveLength(degree + 1);
            expect(generator[0]).toBe(1);
            for (let root = 0; root < degree; root += 1) expect(evaluateAt(generator, root)).toBe(0);
            expect(evaluateAt(generator, degree)).not.toBe(0);
        }
    });

    test('format information: L/mask 0 is the published string and every mask satisfies BCH(15,5) for level L', () => {
        expect(formatInfoBits(0).toString(2).padStart(15, '0')).toBe('111011111000100');
        expect(formatInfoBits(0)).toBe(0b111011111000100);
        for (let mask = 0; mask < 8; mask += 1) {
            const bits = formatInfoBits(mask);
            expect(bits >>> 15).toBe(0);
            const raw = bits ^ 0x5412;
            expect(raw >>> 13).toBe(0b01); // L
            expect((raw >>> 10) & 7).toBe(mask);
            expect(mod2Remainder(raw, FORMAT_GENERATOR)).toBe(0);
        }
    });

    test('version information: Version 7 is the published string and every version satisfies BCH(18,6)', () => {
        expect(versionInfoBits(7).toString(2).padStart(18, '0')).toBe('000111110010010100');
        for (let version = 7; version <= 40; version += 1) {
            const bits = versionInfoBits(version);
            expect(bits >>> 18).toBe(0);
            expect(bits >>> 12).toBe(version);
            expect(mod2Remainder(bits, VERSION_GENERATOR)).toBe(0);
        }
    });

    test('every codeword block of every version is a valid Reed-Solomon codeword (all roots evaluate to zero)', () => {
        for (const version of [1, 2, 6, 7, 10, 14, 15, 20, 27, 28, 35, 40]) {
            const structure = qrCodeStructure(version);
            const payload = utf8Encode(fillFor(version, version + 3));
            const stream = Array.from(buildQrCodewords(payload, version));
            expect(stream).toHaveLength(structure.totalCodewords);
            // De-interleave exactly as a decoder does.
            const dataBlocks: number[][] = structure.blocks.map(() => []);
            const ecBlocks: number[][] = structure.blocks.map(() => []);
            let cursor = 0;
            const longest = Math.max(...structure.blocks.map((block) => block.dataCodewords));
            for (let index = 0; index < longest; index += 1) {
                structure.blocks.forEach((block, blockIndex) => {
                    if (index < block.dataCodewords) dataBlocks[blockIndex].push(stream[cursor++]);
                });
            }
            for (let index = 0; index < structure.ecCodewordsPerBlock; index += 1) {
                structure.blocks.forEach((_, blockIndex) => ecBlocks[blockIndex].push(stream[cursor++]));
            }
            expect(cursor).toBe(structure.totalCodewords);
            structure.blocks.forEach((block, blockIndex) => {
                expect(dataBlocks[blockIndex]).toHaveLength(block.dataCodewords);
                expect(ecBlocks[blockIndex]).toHaveLength(block.ecCodewords);
                const full = [...dataBlocks[blockIndex], ...ecBlocks[blockIndex]];
                for (let root = 0; root < block.ecCodewords; root += 1) expect(evaluateAt(full, root)).toBe(0);
            });
        }
    });
});

describe('generateQrMatrix: ISO 18004 symbol invariants', () => {
    const assertFinder = (matrix: QrMatrix, top: number, left: number) => {
        for (let dr = 0; dr < 7; dr += 1) {
            for (let dc = 0; dc < 7; dc += 1) {
                const border = dr === 0 || dr === 6 || dc === 0 || dc === 6;
                const core = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
                expect(matrix.modules[top + dr][left + dc]).toBe(border || core);
            }
        }
    };

    /** Cells of row 6 / column 6 that belong to a timing line and to no alignment pattern. */
    const isTimingCell = (version: number, fixed: number, moving: number): boolean => {
        if (moving < 8 || moving > 13 + 4 * version) return false;
        const centers = KNOWN_ALIGNMENT_CENTERS[version];
        if (centers && fixed === 6 && centers.some((center) => Math.abs(moving - center) <= 2 && center !== 6)) return false;
        return true;
    };

    test.each([1, 2, 3, 4, 5, 6, 7, 10, 14, 15, 20, 21, 25, 27, 28, 35, 40])('Version %i: size, finders with separators, timing lines, dark module, and format information are exactly where ISO 18004 puts them', (version) => {
        const matrix = generateQrMatrix(fillFor(version, version * 17)) as QrMatrix;
        expect(matrix.version).toBe(version);
        const { size, modules } = matrix;
        expect(size).toBe(17 + 4 * version);
        expect(modules).toHaveLength(size);
        modules.forEach((row) => {
            expect(row).toHaveLength(size);
            row.forEach((cell) => expect(typeof cell).toBe('boolean'));
        });

        // 3 × 7×7 finder patterns, top-left / top-right / bottom-left, with light separators.
        assertFinder(matrix, 0, 0);
        assertFinder(matrix, 0, size - 7);
        assertFinder(matrix, size - 7, 0);
        for (let index = 0; index < 8; index += 1) {
            expect(modules[7][index]).toBe(false);
            expect(modules[index][7]).toBe(false);
            expect(modules[7][size - 1 - index]).toBe(false);
            expect(modules[index][size - 8]).toBe(false);
            expect(modules[size - 8][index]).toBe(false);
            expect(modules[size - 1 - index][7]).toBe(false);
        }

        // Timing patterns: alternating, dark on even coordinates, between the finders.
        for (let coordinate = 8; coordinate < size - 8; coordinate += 1) {
            if (isTimingCell(version, 6, coordinate)) expect(modules[6][coordinate]).toBe(coordinate % 2 === 0);
            if (isTimingCell(version, coordinate, 6)) expect(modules[coordinate][6]).toBe(coordinate % 2 === 0);
        }
        // Only rows/columns 6 and the format row/column 8 touch those coordinates; nothing else is forced.

        // The dark module at (4V + 9, 8).
        expect(modules[4 * version + 9][8]).toBe(true);

        // Alignment patterns (Version >= 2): a dark ring, a light ring, and a dark centre at every centre pair
        // whose published coordinates are listed above (except the three that would overlap a finder).
        const all = KNOWN_ALIGNMENT_CENTERS[version];
        if (version >= 2 && all) {
            for (const rowCenter of all) {
                for (const colCenter of all) {
                    const overlapsFinder = (rowCenter === 6 && (colCenter === 6 || colCenter === size - 7)) || (colCenter === 6 && rowCenter === size - 7);
                    if (overlapsFinder) continue;
                    for (let dr = -2; dr <= 2; dr += 1) {
                        for (let dc = -2; dc <= 2; dc += 1) {
                            expect(modules[rowCenter + dr][colCenter + dc]).toBe(Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
                        }
                    }
                }
            }
        }

        // Format information: both copies agree, name level L, carry a valid BCH code and a mask 0..7.
        const read = readBack(matrix);
        expect(read.level).toBe(0b01);
        expect(read.mask).toBeGreaterThanOrEqual(0);
        expect(read.mask).toBeLessThanOrEqual(7);
        expect(read.codewords).toHaveLength(qrCodeStructure(version).totalCodewords);
    });

    test.each([1, 2, 7, 10, 15, 27, 40])('Version %i: a reference decoder front-end reads the byte-mode payload back out of the symbol', (version) => {
        const text = fillFor(version, version + 11);
        const matrix = generateQrMatrix(text) as QrMatrix;
        expect(matrix.version).toBe(version);
        const structure = qrCodeStructure(version);
        const { codewords } = readBack(matrix);
        // De-interleave the data codewords exactly as a decoder does (shorter blocks first, column by column).
        const dataBlocks: number[][] = structure.blocks.map(() => []);
        const longest = Math.max(...structure.blocks.map((block) => block.dataCodewords));
        let cursor = 0;
        for (let index = 0; index < longest; index += 1) {
            structure.blocks.forEach((block, blockIndex) => {
                if (index < block.dataCodewords) dataBlocks[blockIndex].push(codewords[cursor++]);
            });
        }
        const data = dataBlocks.flat();
        expect(data).toHaveLength(structure.dataCodewords);
        // Mode 0100, a 8/16-bit byte count, the payload, a zero terminator nibble, then EC/11 padding.
        const bits = data.flatMap((byte) => Array.from({ length: 8 }, (_, bit) => (byte >>> (7 - bit)) & 1));
        const take = (count: number, offset: number) => bits.slice(offset, offset + count).reduce((value, bit) => (value << 1) | bit, 0);
        expect(take(4, 0)).toBe(0b0100);
        const countBits = version <= 9 ? 8 : 16;
        expect(take(countBits, 4)).toBe(Buffer.byteLength(text, 'utf8'));
        const payload: number[] = [];
        for (let index = 0; index < Buffer.byteLength(text, 'utf8'); index += 1) payload.push(take(8, 4 + countBits + 8 * index));
        expect(Buffer.from(payload).toString('utf8')).toBe(text);
        const afterPayload = 4 + countBits + 8 * payload.length;
        expect(afterPayload % 8).toBe(4);
        // Four terminator zero bits complete the byte, then EC / 11 pad bytes alternate to the end of the data area.
        expect(take(4, afterPayload)).toBe(0);
        const firstPadByte = (afterPayload + 4) / 8;
        for (let index = firstPadByte; index < structure.dataCodewords; index += 1) {
            expect(data[index]).toBe((index - firstPadByte) % 2 === 0 ? 0xec : 0x11);
        }
        // At full capacity the terminator completes the last data codeword, so there may be no pad byte at all.
        expect(firstPadByte).toBeLessThanOrEqual(structure.dataCodewords);
        // Remainder bits (when present) sit past the codewords in the zigzag and are light before masking.
        expect(readBack(matrix).dataBits).toHaveLength(structure.totalCodewords * 8 + structure.remainderBits);
    });

    test('picks the mask with the lowest ISO penalty score, with ties going to the lower mask number', () => {
        const text = SHARE_URL;
        const matrix = generateQrMatrix(text) as QrMatrix;
        const { size, version } = matrix;
        const chosen = readBack(matrix).mask;
        const functionMap = buildFunctionMap(size, version);
        const flat = new Uint8Array(matrix.modules.flat().map((cell) => (cell ? 1 : 0)));

        // Reconstruct the unmasked base: function modules keep their colour, data modules are unmasked with the chosen mask.
        const base = flat.slice();
        for (let index = 0; index < base.length; index += 1) {
            if (functionMap[index]) continue;
            if (maskCondition(chosen, Math.floor(index / size), index % size)) base[index] ^= 1;
        }
        // The unmasked base must hold exactly the placed codewords (remainder bits light).
        const placed = new Uint8Array(size * size);
        placeCodewords(placed, size, functionMap, buildQrCodewords(utf8Encode(text), version));
        for (let index = 0; index < placed.length; index += 1) if (!functionMap[index]) expect(placed[index]).toBe(base[index]);

        const scores: number[] = [];
        for (let mask = 0; mask < 8; mask += 1) {
            const candidate = base.slice();
            for (let index = 0; index < candidate.length; index += 1) {
                if (functionMap[index]) continue;
                if (maskCondition(mask, Math.floor(index / size), index % size)) candidate[index] ^= 1;
            }
            applyFormatAndVersionInfo(candidate, size, version, mask);
            // The reconstruction of the chosen mask reproduces the published symbol byte for byte.
            if (mask === chosen) expect(Array.from(candidate)).toEqual(Array.from(flat));
            scores.push(penaltyScore(candidate, size));
        }
        scores.forEach((score, mask) => {
            if (mask < chosen) expect(score).toBeGreaterThan(scores[chosen]);
            else expect(score).toBeGreaterThanOrEqual(scores[chosen]);
        });
    });
});

describe('generateQrMatrix / renderQrSvgData capacity and determinism', () => {
    test('returns null for empty or oversized input and otherwise scales from V1 to V40', () => {
        expect(generateQrMatrix('')).toBeNull();
        expect(renderQrSvgData('')).toBeNull();
        expect(generateQrMatrix('a'.repeat(2954))).toBeNull();
        expect(generateQrMatrix('中'.repeat(1000))).toBeNull(); // 3000 bytes
        expect(generateQrMatrix('a')?.version).toBe(1);
        expect(generateQrMatrix(SHARE_URL)?.version).toBe(4);
        // 53 bytes is exactly the Version 3 limit at Level L.
        expect(Buffer.byteLength('http://x.test/demo#wqpack=b:starter-whispering-harbor')).toBe(53);
        expect(generateQrMatrix('http://x.test/demo#wqpack=b:starter-whispering-harbor')?.version).toBe(3);
        expect(generateQrMatrix('https://example.test/demo#wqpack=b:starter-whispering-harbor')?.version).toBe(4);
        expect(generateQrMatrix('a'.repeat(1000))?.version).toBe(22);
        expect(generateQrMatrix('a'.repeat(1000))?.size).toBe(17 + 4 * 22);
        const largest = generateQrMatrix('a'.repeat(2953));
        expect(largest?.version).toBe(40);
        expect(largest?.size).toBe(177);
        // UTF-8 bytes decide the version, not UTF-16 code units.
        expect(generateQrMatrix('中'.repeat(50))?.version).toBe(generateQrMatrix('a'.repeat(150))?.version);
    });

    test('is deterministic: the same text always yields the same modules and the same path', () => {
        for (const text of [SHARE_URL, 'a'.repeat(300), 'Hello, 世界 🎉', 'a'.repeat(2953)]) {
            const first = generateQrMatrix(text) as QrMatrix;
            const second = generateQrMatrix(text) as QrMatrix;
            expect(second).toEqual(first);
            expect(renderQrSvgData(text)).toEqual(renderQrSvgData(text));
        }
    });

    test('renderQrSvgData: a 4-module quiet zone in the viewBox and one crisp path of merged dark runs', () => {
        const qr = renderQrSvgData(SHARE_URL) as ReturnType<typeof renderQrSvgData> & NonNullable<unknown>;
        const matrix = generateQrMatrix(SHARE_URL) as QrMatrix;
        const quiet = QR_QUIET_ZONE_MODULES;
        expect(quiet).toBe(4);
        expect(qr.size).toBe(matrix.size);
        expect(qr.viewBox).toBe(`-4 -4 ${matrix.size + 8} ${matrix.size + 8}`);
        expect(qr.version).toBe(matrix.version);
        expect(qr.pathD).toMatch(/^(M\d+ \d+h\d+v1h-\d+z)+$/);
        // Each rectangle covers one horizontal run of dark modules; together they cover exactly the dark modules.
        let dark = 0;
        matrix.modules.forEach((row) => row.forEach((cell) => { if (cell) dark += 1; }));
        let area = 0;
        let runs = 0;
        for (const match of qr.pathD.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
            const col = Number(match[1]);
            const row = Number(match[2]);
            const width = Number(match[3]);
            for (let offset = 0; offset < width; offset += 1) expect(matrix.modules[row][col + offset]).toBe(true);
            if (col > 0) expect(matrix.modules[row][col - 1]).toBe(false);
            if (col + width < matrix.size) expect(matrix.modules[row][col + width]).toBe(false);
            area += width;
            runs += 1;
        }
        expect(area).toBe(dark);
        expect(runs).toBeLessThan(dark);
        expect(qr.pathD.length).toBeLessThan(4000);
    });

    test('generates the largest symbol quickly enough for a classroom click', () => {
        const started = Date.now();
        expect(generateQrMatrix('a'.repeat(2953))).not.toBeNull();
        expect(Date.now() - started).toBeLessThan(5000);
    });
});
