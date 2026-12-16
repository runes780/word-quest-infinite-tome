/**
 * Offline ISO/IEC 18004 QR Code encoder + single-path SVG renderer · Classroom Ecosystem V4 / R02.
 *
 * A teacher projects or prints one QR code and thirty tablets import the exact reviewed pack. That
 * must never touch a third-party QR service (a share link would then leave the device), so this is
 * a complete, dependency-free QR encoder in plain TypeScript, generated on-device and drawn as one
 * crisp inline `<svg><path>`:
 *
 *  - Byte mode (the fragment is base64url or a short `b:<id>` reference, never numeric/alphanumeric),
 *    Error Correction Level L (the smallest symbol for a payload, so each module is as large as
 *    possible on a classroom camera), auto-sizing across Versions 1–40 (17 .. 2,953 bytes).
 *  - Exact Reed-Solomon over GF(256) with the QR primitive polynomial 0x11D, generator polynomials
 *    (x − α^0)(x − α^1)…, per-block remainders, and standard block interleaving.
 *  - Function patterns: three finder patterns with separators, timing lines, alignment patterns
 *    (Version ≥ 2) at the ISO positions, the dark module at (4V + 9, 8), format information
 *    (BCH(15,5), masked with 0x5412) written to both copies, and version information (BCH(18,6))
 *    for Version ≥ 7.
 *  - Data placed in the standard two-column zigzag, all eight masks evaluated with the ISO penalty
 *    rules (N1 runs, N2 blocks, N3 finder-like patterns, N4 dark proportion), lowest score wins
 *    (ties go to the lower mask number), so the output is deterministic.
 *
 * `generateQrMatrix` returns the symbol itself (`size = 17 + 4·V` modules per side, `modules[row][col]`).
 * `renderQrSvgData` adds the mandatory 4-module quiet zone to the viewBox and merges every horizontal
 * run of dark modules into one rectangle of a single path (`M…h…v1h-…z`), so a symbol is a few hundred
 * bytes of markup regardless of version.
 *
 * The structural tables are cross-checked by `qrSvg.test.ts` against published ISO 18004 values:
 * total codewords per version derived from the function-pattern geometry, byte capacities, the
 * Version 7 version-information string, the L/mask-0 format string, the degree-7 generator
 * polynomial, and a reference walk of the zigzag that reads the data codewords back out.
 */

import { utf8Encode } from './byteUtils';

export const QR_MIN_VERSION = 1;
export const QR_MAX_VERSION = 40;
export const QR_QUIET_ZONE_MODULES = 4;

export type QrEcLevel = 'L';
/** Error Correction Level L: maximum capacity, therefore the fewest modules for a given payload. */
export const QR_EC_LEVEL: QrEcLevel = 'L';

export interface QrMatrix {
    version: number;
    /** Modules per side, `17 + 4 * version` (the quiet zone is not included). */
    size: number;
    /** `modules[row][col]` is `true` for a dark module. */
    modules: boolean[][];
}

export interface QrSvgData {
    /** Covers the symbol plus a 4-module quiet zone on every side. */
    viewBox: string;
    /** Symbol size in modules (`17 + 4 * version`); the viewBox spans `size + 8`. */
    size: number;
    /** One `<path d>` drawing every dark module as merged horizontal runs, in module units. */
    pathD: string;
    version: number;
}

export interface QrBlockStructure {
    dataCodewords: number;
    ecCodewords: number;
}

export interface QrCodeStructure {
    version: number;
    size: number;
    ecLevel: QrEcLevel;
    /** Total codewords in the symbol (data + error correction), derived from the function-pattern geometry. */
    totalCodewords: number;
    dataCodewords: number;
    ecCodewordsPerBlock: number;
    /** Blocks in encoding order (the ISO table lists the shorter group first). */
    blocks: readonly QrBlockStructure[];
    /** Leftover modules after the codewords; they are set light and masked. */
    remainderBits: number;
    /** Maximum byte-mode payload this version can carry at this level. */
    byteCapacity: number;
}

// --- GF(256), QR primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11D) -------

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
    let value = 1;
    for (let exponent = 0; exponent < 255; exponent += 1) {
        GF_EXP[exponent] = value;
        GF_LOG[value] = exponent;
        value <<= 1;
        if (value & 0x100) value ^= 0x11d;
    }
    for (let exponent = 255; exponent < 512; exponent += 1) GF_EXP[exponent] = GF_EXP[exponent - 255];
})();

export function gfMultiply(a: number, b: number): number {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

const generatorCache = new Map<number, Uint8Array>();

/**
 * Reed-Solomon generator polynomial for `degree` error-correction codewords,
 * (x − α^0)(x − α^1)…(x − α^(degree−1)), coefficients highest degree first.
 */
export function reedSolomonGeneratorPoly(degree: number): Uint8Array {
    const cached = generatorCache.get(degree);
    if (cached) return cached;
    let poly = new Uint8Array([1]);
    let root = 1;
    for (let index = 0; index < degree; index += 1) {
        // Big-endian: index p holds the coefficient of x^(k-p). Multiplying by (x + root) moves every
        // coefficient one degree up (same index in the longer array) and adds root * c one degree lower.
        const next = new Uint8Array(poly.length + 1);
        for (let position = 0; position < poly.length; position += 1) {
            next[position] ^= poly[position];
            next[position + 1] ^= gfMultiply(poly[position], root);
        }
        poly = next;
        root = gfMultiply(root, 2);
    }
    generatorCache.set(degree, poly);
    return poly;
}

/** The `degree` error-correction codewords for `data` (polynomial remainder, big-endian). */
export function reedSolomonRemainder(data: Uint8Array, degree: number): Uint8Array {
    const generator = reedSolomonGeneratorPoly(degree);
    const work = new Uint8Array(data.length + degree);
    work.set(data);
    for (let index = 0; index < data.length; index += 1) {
        const factor = work[index];
        if (factor === 0) continue;
        for (let position = 0; position < generator.length; position += 1) {
            work[index + position] ^= gfMultiply(generator[position], factor);
        }
    }
    return work.subarray(data.length);
}

// --- ISO 18004 structural tables ---------------------------------------------

/** `[EC codewords per block, total data codewords]` for Error Correction Level L; index = version − 1. */
const LEVEL_L_SPEC: ReadonlyArray<readonly [number, number]> = [
    [7, 19], [10, 34], [15, 55], [20, 80], [26, 108], [18, 136], [20, 156], [24, 194], [30, 232], [18, 274],
    [20, 324], [24, 370], [26, 428], [30, 461], [22, 523], [24, 589], [28, 647], [30, 721], [28, 795], [28, 861],
    [28, 932], [28, 1006], [30, 1094], [30, 1174], [26, 1276], [28, 1370], [30, 1468], [30, 1531], [30, 1631], [30, 1735],
    [30, 1843], [30, 1955], [30, 2071], [30, 2191], [30, 2306], [30, 2434], [30, 2566], [30, 2702], [30, 2812], [30, 2956]
];

/** Alignment pattern centre coordinates per version (index = version − 1); Version 1 has none. */
const ALIGNMENT_CENTERS: ReadonlyArray<readonly number[]> = [
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50],
    [6, 30, 54],
    [6, 32, 58],
    [6, 34, 62],
    [6, 26, 46, 66],
    [6, 26, 48, 70],
    [6, 26, 50, 74],
    [6, 30, 54, 78],
    [6, 30, 56, 82],
    [6, 30, 58, 86],
    [6, 34, 62, 90],
    [6, 28, 50, 72, 94],
    [6, 26, 50, 74, 98],
    [6, 30, 54, 78, 102],
    [6, 28, 54, 80, 106],
    [6, 32, 58, 84, 110],
    [6, 30, 58, 86, 114],
    [6, 34, 62, 90, 118],
    [6, 26, 50, 74, 98, 122],
    [6, 30, 54, 78, 102, 126],
    [6, 26, 52, 78, 104, 130],
    [6, 30, 56, 82, 108, 134],
    [6, 34, 60, 86, 112, 138],
    [6, 30, 58, 86, 114, 142],
    [6, 34, 62, 90, 118, 146],
    [6, 30, 54, 78, 102, 126, 150],
    [6, 24, 50, 76, 102, 128, 154],
    [6, 28, 54, 80, 106, 132, 158],
    [6, 32, 58, 84, 110, 136, 162],
    [6, 26, 54, 82, 110, 138, 166],
    [6, 30, 58, 86, 114, 142, 170]
];

function assertVersion(version: number): number {
    if (!Number.isInteger(version) || version < QR_MIN_VERSION || version > QR_MAX_VERSION) {
        throw new RangeError(`QR version must be an integer from ${QR_MIN_VERSION} to ${QR_MAX_VERSION}, got ${String(version)}`);
    }
    return version;
}

const sizeOf = (version: number): number => 17 + 4 * version;
const getBit = (value: number, bit: number): number => (value >>> bit) & 1;

// --- Function-pattern geometry -----------------------------------------------

/**
 * Marks every function module of a symbol (finder patterns with separators, timing and alignment
 * patterns, both format-information copies with the dark module, and for Version ≥ 7 the version
 * information blocks). Returns the `size * size` flag map used for codeword placement.
 */
export function buildFunctionMap(size: number, version: number): Uint8Array {
    const map = new Uint8Array(size * size);
    const mark = (row: number, col: number) => {
        if (row >= 0 && row < size && col >= 0 && col < size) map[row * size + col] = 1;
    };
    // Finder pattern (7×7) with its one-module separator: an 8×8 footprint, light ring, dark border, dark core.
    const finder = (top: number, left: number) => {
        for (let dy = -1; dy <= 7; dy += 1) {
            for (let dx = -1; dx <= 7; dx += 1) {
                mark(top + dy, left + dx);
            }
        }
    };
    finder(0, 0);
    finder(0, size - 7);
    finder(size - 7, 0);
    // Timing patterns: row 6 and column 6 between the finders (alignment patterns may overwrite them).
    for (let coordinate = 8; coordinate < size - 8; coordinate += 1) {
        mark(6, coordinate);
        mark(coordinate, 6);
    }
    // Alignment patterns at every centre pair except the three that would overlap a finder.
    const centers = ALIGNMENT_CENTERS[version - 1];
    for (const rowCenter of centers) {
        for (const colCenter of centers) {
            const overlapsFinder = (rowCenter === 6 && colCenter === 6) || (rowCenter === 6 && colCenter === size - 7) || (rowCenter === size - 7 && colCenter === 6);
            if (overlapsFinder) continue;
            for (let dy = -2; dy <= 2; dy += 1) {
                for (let dx = -2; dx <= 2; dx += 1) mark(rowCenter + dy, colCenter + dx);
            }
        }
    }
    // Format information (ISO 18004 §8.9, Figure 25): copy 1 around the top-left finder —
    // bits 0-5 down column 8, bit 6 at (7,8), bit 7 at (8,8), bit 8 at (8,7), bits 9-14 along row 8 to column 0;
    // copy 2 — bits 0-7 along row 8 from the right edge, bits 8-14 down column 8 from row size-7; dark module.
    for (let bit = 0; bit <= 5; bit += 1) mark(bit, 8);
    mark(7, 8);
    mark(8, 8);
    mark(8, 7);
    for (let bit = 9; bit < 15; bit += 1) mark(8, 14 - bit);
    for (let bit = 0; bit < 8; bit += 1) mark(8, size - 1 - bit);
    for (let bit = 8; bit < 15; bit += 1) mark(size - 15 + bit, 8);
    mark(size - 8, 8);
    // Version information (Version ≥ 7): 3×6 above the bottom-right finder and 6×3 left of the top-right finder.
    if (version >= 7) {
        for (let index = 0; index < 18; index += 1) {
            const a = size - 11 + (index % 3);
            const b = Math.floor(index / 3);
            mark(b, a);
            mark(a, b);
        }
    }
    return map;
}

const structureCache = new Map<number, QrCodeStructure>();

/** ISO 18004 error-correction structure for a version at Level L, with totals derived from the geometry. */
export function qrCodeStructure(version: number): QrCodeStructure {
    assertVersion(version);
    const cached = structureCache.get(version);
    if (cached) return cached;
    const size = sizeOf(version);
    const functionMap = buildFunctionMap(size, version);
    let functionModules = 0;
    for (let index = 0; index < functionMap.length; index += 1) functionModules += functionMap[index];
    const freeModules = size * size - functionModules;
    const totalCodewords = Math.floor(freeModules / 8);
    const remainderBits = freeModules % 8;
    const [ecCodewordsPerBlock, dataCodewords] = LEVEL_L_SPEC[version - 1];
    const totalEc = totalCodewords - dataCodewords;
    if (totalEc <= 0 || totalEc % ecCodewordsPerBlock !== 0) {
        throw new Error(`QR structural table is inconsistent at version ${version}`);
    }
    const blockCount = totalEc / ecCodewordsPerBlock;
    const base = Math.floor(dataCodewords / blockCount);
    const extra = dataCodewords - base * blockCount;
    const blocks: QrBlockStructure[] = [];
    for (let index = 0; index < blockCount - extra; index += 1) blocks.push({ dataCodewords: base, ecCodewords: ecCodewordsPerBlock });
    for (let index = 0; index < extra; index += 1) blocks.push({ dataCodewords: base + 1, ecCodewords: ecCodewordsPerBlock });
    const countBits = version <= 9 ? 8 : 16;
    const structure: QrCodeStructure = {
        version,
        size,
        ecLevel: QR_EC_LEVEL,
        totalCodewords,
        dataCodewords,
        ecCodewordsPerBlock,
        blocks,
        remainderBits,
        byteCapacity: Math.floor((dataCodewords * 8 - 4 - countBits) / 8)
    };
    structureCache.set(version, structure);
    return structure;
}

/** Smallest version that carries `byteLength` bytes in byte mode, or `null` beyond Version 40. */
export function qrVersionForBytes(byteLength: number): number | null {
    for (let version = QR_MIN_VERSION; version <= QR_MAX_VERSION; version += 1) {
        if (qrCodeStructure(version).byteCapacity >= byteLength) return version;
    }
    return null;
}

// --- Bit buffer + codeword assembly ------------------------------------------

class BitBuffer {
    private bytes: number[] = [];
    length = 0;

    /** Appends `count` bits of `value`, most significant bit first. */
    append(value: number, count: number): void {
        for (let bit = count - 1; bit >= 0; bit -= 1) {
            const byteIndex = this.length >> 3;
            if (byteIndex === this.bytes.length) this.bytes.push(0);
            if (getBit(value, bit)) this.bytes[byteIndex] |= 0x80 >>> (this.length & 7);
            this.length += 1;
        }
    }

    toBytes(): Uint8Array {
        return Uint8Array.from(this.bytes);
    }
}

/**
 * The complete codeword stream of a symbol (data and error correction, interleaved across blocks)
 * for a byte-mode payload at Level L. Throws when the payload exceeds the version's capacity.
 */
export function buildQrCodewords(bytes: Uint8Array, version: number): Uint8Array {
    const structure = qrCodeStructure(version);
    if (bytes.length > structure.byteCapacity) {
        throw new RangeError(`Payload of ${bytes.length} bytes exceeds Version ${version} byte capacity ${structure.byteCapacity}`);
    }
    const bits = new BitBuffer();
    bits.append(0b0100, 4); // byte mode
    bits.append(bytes.length, version <= 9 ? 8 : 16);
    for (const byte of bytes) bits.append(byte, 8);
    const capacityBits = structure.dataCodewords * 8;
    bits.append(0, Math.min(4, capacityBits - bits.length)); // terminator
    bits.append(0, (8 - (bits.length % 8)) % 8); // pad to a byte boundary
    const padBytes = [0xec, 0x11];
    for (let pad = 0; bits.length < capacityBits; pad += 1) bits.append(padBytes[pad % 2], 8);
    const data = bits.toBytes();

    const dataBlocks: Uint8Array[] = [];
    const ecBlocks: Uint8Array[] = [];
    let offset = 0;
    for (const block of structure.blocks) {
        const blockData = data.subarray(offset, offset + block.dataCodewords);
        offset += block.dataCodewords;
        dataBlocks.push(blockData);
        ecBlocks.push(reedSolomonRemainder(blockData, block.ecCodewords));
    }
    const out: number[] = [];
    const longest = Math.max(...dataBlocks.map((block) => block.length));
    for (let index = 0; index < longest; index += 1) {
        for (const block of dataBlocks) if (index < block.length) out.push(block[index]);
    }
    for (let index = 0; index < structure.ecCodewordsPerBlock; index += 1) {
        for (const block of ecBlocks) out.push(block[index]);
    }
    return Uint8Array.from(out);
}

// --- Format / version information --------------------------------------------

/** BCH(15,5) format information for Level L and `mask`, already XORed with 0x5412. */
export function formatInfoBits(mask: number): number {
    const data = (0b01 << 3) | (mask & 7);
    let remainder = data << 10;
    for (let bit = 14; bit >= 10; bit -= 1) {
        if (getBit(remainder, bit)) remainder ^= 0b10100110111 << (bit - 10);
    }
    return ((data << 10) | remainder) ^ 0x5412;
}

/** BCH(18,6) version information for Version ≥ 7. */
export function versionInfoBits(version: number): number {
    let remainder = version << 12;
    for (let bit = 17; bit >= 12; bit -= 1) {
        if (getBit(remainder, bit)) remainder ^= 0b1111100100101 << (bit - 12);
    }
    return (version << 12) | remainder;
}

/** Writes both format-information copies (Level L, `mask`), the dark module, and for Version ≥ 7 both version-information copies. */
export function applyFormatAndVersionInfo(modules: Uint8Array, size: number, version: number, mask: number): void {
    const set = (row: number, col: number, dark: boolean) => {
        modules[row * size + col] = dark ? 1 : 0;
    };
    const bits = formatInfoBits(mask);
    for (let bit = 0; bit <= 5; bit += 1) set(bit, 8, getBit(bits, bit) === 1);
    set(7, 8, getBit(bits, 6) === 1);
    set(8, 8, getBit(bits, 7) === 1);
    set(8, 7, getBit(bits, 8) === 1);
    for (let bit = 9; bit < 15; bit += 1) set(8, 14 - bit, getBit(bits, bit) === 1);
    for (let bit = 0; bit < 8; bit += 1) set(8, size - 1 - bit, getBit(bits, bit) === 1);
    for (let bit = 8; bit < 15; bit += 1) set(size - 15 + bit, 8, getBit(bits, bit) === 1);
    set(size - 8, 8, true); // the dark module, (4V + 9, 8)
    if (version >= 7) {
        const versionBits = versionInfoBits(version);
        for (let index = 0; index < 18; index += 1) {
            const a = size - 11 + (index % 3);
            const b = Math.floor(index / 3);
            const dark = getBit(versionBits, index) === 1;
            set(b, a, dark);
            set(a, b, dark);
        }
    }
}

// --- Masking + penalty ---------------------------------------------------------

function maskBit(mask: number, row: number, col: number): number {
    switch (mask) {
        case 0: return (row + col) % 2 === 0 ? 1 : 0;
        case 1: return row % 2 === 0 ? 1 : 0;
        case 2: return col % 3 === 0 ? 1 : 0;
        case 3: return (row + col) % 3 === 0 ? 1 : 0;
        case 4: return (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0 ? 1 : 0;
        case 5: return ((row * col) % 2) + ((row * col) % 3) === 0 ? 1 : 0;
        case 6: return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0 ? 1 : 0;
        default: return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0 ? 1 : 0;
    }
}

const PATTERN_1011101_LEFT = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
const PATTERN_1011101_RIGHT = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];

/** ISO 18004 penalty score (rules N1–N4) of a complete symbol; lower is better. */
export function penaltyScore(modules: Uint8Array, size: number): number {
    let score = 0;
    const scoreLine = (read: (index: number) => number) => {
        let runColor = -1;
        let run = 0;
        for (let index = 0; index < size; index += 1) {
            const value = read(index);
            if (value === runColor) {
                run += 1;
                if (run === 5) score += 3;
                else if (run > 5) score += 1;
            } else {
                runColor = value;
                run = 1;
            }
        }
        for (let start = 0; start + 11 <= size; start += 1) {
            let left = true;
            let right = true;
            for (let offset = 0; offset < 11; offset += 1) {
                const value = read(start + offset);
                if (value !== PATTERN_1011101_LEFT[offset]) left = false;
                if (value !== PATTERN_1011101_RIGHT[offset]) right = false;
            }
            if (left) score += 40;
            if (right) score += 40;
        }
    };
    for (let row = 0; row < size; row += 1) scoreLine((col) => modules[row * size + col]);
    for (let col = 0; col < size; col += 1) scoreLine((row) => modules[row * size + col]);
    for (let row = 0; row < size - 1; row += 1) {
        for (let col = 0; col < size - 1; col += 1) {
            const value = modules[row * size + col];
            if (modules[row * size + col + 1] === value && modules[(row + 1) * size + col] === value && modules[(row + 1) * size + col + 1] === value) score += 3;
        }
    }
    let dark = 0;
    for (let index = 0; index < modules.length; index += 1) dark += modules[index];
    score += Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5) * 10;
    return score;
}

// --- Matrix assembly ----------------------------------------------------------

/** Places the codeword bits in the standard two-column zigzag (bottom-right, upwards first). */
export function placeCodewords(modules: Uint8Array, size: number, functionMap: Uint8Array, codewords: Uint8Array): void {
    let bitIndex = 0;
    const totalBits = codewords.length * 8;
    for (let right = size - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        for (let vert = 0; vert < size; vert += 1) {
            for (let side = 0; side < 2; side += 1) {
                const col = right - side;
                const upward = ((right + 1) & 2) === 0;
                const row = upward ? size - 1 - vert : vert;
                const index = row * size + col;
                if (functionMap[index]) continue;
                modules[index] = bitIndex < totalBits ? getBit(codewords[bitIndex >>> 3], 7 - (bitIndex & 7)) : 0;
                bitIndex += 1;
            }
        }
    }
}

/**
 * Builds the complete symbol: function patterns, codewords, the best of the eight masks by penalty
 * score, then format and version information. `functionModules` receives the function-pattern
 * modules (without format/version bits) so tests can verify the placement region.
 */
function assembleSymbol(bytes: Uint8Array, version: number): { modules: Uint8Array; size: number; mask: number } {
    const size = sizeOf(version);
    const functionMap = buildFunctionMap(size, version);
    const codewords = buildQrCodewords(bytes, version);
    const base = new Uint8Array(size * size);
    // Function patterns (format / version areas stay light until the mask is chosen).
    for (let index = 0; index < functionMap.length; index += 1) {
        if (!functionMap[index]) continue;
        const row = Math.floor(index / size);
        const col = index % size;
        // Finder, alignment and timing patterns have fixed colours; format / version cells are reserved (0).
        base[index] = fixedFunctionColor(size, version, row, col);
    }
    placeCodewords(base, size, functionMap, codewords);

    let best: Uint8Array | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    let bestMask = 0;
    for (let mask = 0; mask < 8; mask += 1) {
        const candidate = base.slice();
        for (let index = 0; index < candidate.length; index += 1) {
            if (!functionMap[index]) candidate[index] ^= maskBit(mask, Math.floor(index / size), index % size);
        }
        applyFormatAndVersionInfo(candidate, size, version, mask);        const score = penaltyScore(candidate, size);
        if (score < bestScore) {
            bestScore = score;
            best = candidate;
            bestMask = mask;
        }
    }
    return { modules: best as Uint8Array, size, mask: bestMask };
}

/** Dark/light colour of a function module that does not depend on format or version bits. */
function fixedFunctionColor(size: number, version: number, row: number, col: number): number {
    const inFinderBox = (top: number, left: number) => row >= top && row < top + 7 && col >= left && col < left + 7;
    const inFinder = (top: number, left: number) => (col - left === 0 || col - left === 6 || row - top === 0 || row - top === 6 || (col - left >= 2 && col - left <= 4 && row - top >= 2 && row - top <= 4)) ? 1 : 0;
    if (inFinderBox(0, 0)) return inFinder(0, 0);
    if (inFinderBox(0, size - 7)) return inFinder(0, size - 7);
    if (inFinderBox(size - 7, 0)) return inFinder(size - 7, 0);
    const centers = ALIGNMENT_CENTERS[version - 1];
    for (const rowCenter of centers) {
        for (const colCenter of centers) {
            if (Math.abs(row - rowCenter) <= 2 && Math.abs(col - colCenter) <= 2) {
                const overlapsFinder = (rowCenter === 6 && colCenter === 6) || (rowCenter === 6 && colCenter === size - 7) || (rowCenter === size - 7 && colCenter === 6);
                if (!overlapsFinder) return Math.max(Math.abs(row - rowCenter), Math.abs(col - colCenter)) !== 1 ? 1 : 0;
            }
        }
    }
    if (row === 6 && col >= 8 && col < size - 8) return col % 2 === 0 ? 1 : 0;
    if (col === 6 && row >= 8 && row < size - 8) return row % 2 === 0 ? 1 : 0;
    return 0;
}

/** Byte-mode QR symbol for `text`, or `null` when the text is empty or exceeds Version 40 capacity. */
export function generateQrMatrix(text: string): QrMatrix | null {
    if (typeof text !== 'string' || text.length === 0) return null;
    const bytes = utf8Encode(text);
    if (bytes.length === 0) return null;
    const version = qrVersionForBytes(bytes.length);
    if (version === null) return null;
    const { modules, size } = assembleSymbol(bytes, version);
    const rows: boolean[][] = [];
    for (let row = 0; row < size; row += 1) {
        const line: boolean[] = new Array(size);
        for (let col = 0; col < size; col += 1) line[col] = modules[row * size + col] === 1;
        rows.push(line);
    }
    return { version, size, modules: rows };
}

/** The symbol as one `<path d>` plus a viewBox that includes the 4-module quiet zone; `null` like `generateQrMatrix`. */
export function renderQrSvgData(text: string): QrSvgData | null {
    const matrix = generateQrMatrix(text);
    if (!matrix) return null;
    const { size, modules, version } = matrix;
    const quiet = QR_QUIET_ZONE_MODULES;
    let pathD = '';
    for (let row = 0; row < size; row += 1) {
        let col = 0;
        while (col < size) {
            if (!modules[row][col]) {
                col += 1;
                continue;
            }
            let end = col + 1;
            while (end < size && modules[row][end]) end += 1;
            pathD += `M${col} ${row}h${end - col}v1h-${end - col}z`;
            col = end;
        }
    }
    return {
        viewBox: `${-quiet} ${-quiet} ${size + quiet * 2} ${size + quiet * 2}`,
        size,
        pathD,
        version
    };
}
