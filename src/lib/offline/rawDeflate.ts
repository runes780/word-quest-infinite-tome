/**
 * Pure TypeScript raw DEFLATE (RFC 1951) · Classroom Ecosystem V4 / R02.
 *
 * The share-link codec compresses a reviewed pack before it goes into a URL fragment. That has to
 * happen synchronously (a teacher clicks once and sees the link), identically in Jest's jsdom and
 * in every modern browser, and with no new npm dependency — `zlib` does not exist in the browser
 * bundle and `CompressionStream` is asynchronous and absent from jsdom. So both directions of the
 * most widely deployed "lightweight LZ77 + Huffman" format live here, dependency-free:
 *
 *  - `deflateRaw`: LZ77 with a 32 KiB window and hash-chain match finding (greedy with one-step
 *    lazy matching, like zlib), emitted as fixed-Huffman blocks. Deterministic: the same bytes
 *    always produce the same bytes. The output is a standard raw stream that any inflate
 *    implementation (Node `zlib.inflateRawSync`, a browser `DecompressionStream`) can read.
 *  - `inflateRaw`: a complete, bounded inflater (stored, fixed, and dynamic-Huffman blocks) for
 *    untrusted input. A URL is attacker-controllable, so every step is bounded: the output is
 *    capped by `maxOutputBytes` (a 600-byte "zip bomb" can never expand past the cap), a
 *    back-reference may never reach before the start of the output, every Huffman decode consumes
 *    at least one bit or throws, and running past the end of the input throws. It never loops
 *    forever and never throws anything but `RawInflateError`.
 */

export type RawInflateErrorCode = 'corrupt' | 'output-too-large';

export class RawInflateError extends Error {
    readonly code: RawInflateErrorCode;

    constructor(code: RawInflateErrorCode) {
        super(code === 'output-too-large' ? 'DEFLATE output exceeded the allowed size' : 'Corrupt DEFLATE stream');
        this.name = 'RawInflateError';
        this.code = code;
    }
}

// --- Shared tables (RFC 1951 §3.2.5) -----------------------------------------

const LENGTH_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LENGTH_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DISTANCE_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DISTANCE_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
/** Code-length alphabet order for the dynamic-Huffman header (RFC 1951 §3.2.7). */
const CODE_LENGTH_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
const END_OF_BLOCK = 256;

/** Largest index whose base is `<= length` (3..257); 258 is the dedicated zero-extra code 285. */
function lengthCodeIndex(length: number): number {
    if (length === 258) return 28;
    let index = 27;
    while (LENGTH_BASE[index] > length) index -= 1;
    return index;
}

function distanceCodeIndex(distance: number): number {
    let index = 29;
    while (DISTANCE_BASE[index] > distance) index -= 1;
    return index;
}

// --- Inflate: bit reader + canonical Huffman decoding (puff-style) -----------

class BitReader {
    private bitBuffer = 0;
    private bitCount = 0;
    private position = 0;

    constructor(private readonly input: Uint8Array) {}

    /** Reads `count` (0..16) bits, least-significant bit first. */
    readBits(count: number): number {
        while (this.bitCount < count) {
            if (this.position >= this.input.length) throw new RawInflateError('corrupt');
            this.bitBuffer |= this.input[this.position] << this.bitCount;
            this.position += 1;
            this.bitCount += 8;
        }
        const value = this.bitBuffer & ((1 << count) - 1);
        this.bitBuffer >>>= count;
        this.bitCount -= count;
        return value;
    }

    readBit(): number {
        return this.readBits(1);
    }

    /** Drops the bits of the current partially consumed byte, then reads a 16-bit little-endian value. */
    alignToByteAndReadUint16(): number {
        this.bitBuffer = 0;
        this.bitCount = 0;
        if (this.position + 1 >= this.input.length) throw new RawInflateError('corrupt');
        const value = this.input[this.position] | (this.input[this.position + 1] << 8);
        this.position += 2;
        return value;
    }

    /** Copies `count` raw bytes after byte alignment. */
    readBytes(count: number, write: (byte: number) => void): void {
        this.bitBuffer = 0;
        this.bitCount = 0;
        if (this.position + count > this.input.length) throw new RawInflateError('corrupt');
        for (let index = 0; index < count; index += 1) {
            write(this.input[this.position + index]);
        }
        this.position += count;
    }
}

interface HuffmanTable {
    /** Number of codes of each length (index 1..15). */
    counts: Uint16Array;
    /** Symbols sorted by code length, then by symbol value. */
    symbols: Uint16Array;
}

function buildHuffman(codeLengths: ArrayLike<number>): HuffmanTable {
    const counts = new Uint16Array(16);
    for (let index = 0; index < codeLengths.length; index += 1) {
        const length = codeLengths[index];
        if (length < 0 || length > 15) throw new RawInflateError('corrupt');
        counts[length] += 1;
    }
    // Over-subscribed codes (more codes than the tree can hold) are rejected; incomplete codes are
    // tolerated because an unassigned code throws when it is met during decoding.
    let remaining = 1;
    for (let length = 1; length <= 15; length += 1) {
        remaining <<= 1;
        remaining -= counts[length];
        if (remaining < 0) throw new RawInflateError('corrupt');
    }
    const offsets = new Uint16Array(16);
    for (let length = 1; length < 15; length += 1) {
        offsets[length + 1] = offsets[length] + counts[length];
    }
    const symbols = new Uint16Array(codeLengths.length);
    for (let symbol = 0; symbol < codeLengths.length; symbol += 1) {
        if (codeLengths[symbol] > 0) {
            symbols[offsets[codeLengths[symbol]]] = symbol;
            offsets[codeLengths[symbol]] += 1;
        }
    }
    return { counts, symbols };
}

/** Decodes one canonical Huffman symbol, most-significant bit first. */
function decodeSymbol(reader: BitReader, table: HuffmanTable): number {
    let code = 0;
    let first = 0;
    let index = 0;
    for (let length = 1; length <= 15; length += 1) {
        code |= reader.readBit();
        const count = table.counts[length];
        if (code - first < count) return table.symbols[index + (code - first)];
        index += count;
        first = (first + count) << 1;
        code <<= 1;
    }
    throw new RawInflateError('corrupt');
}

const FIXED_LITERAL_LENGTHS: Uint8Array = (() => {
    const lengths = new Uint8Array(288);
    for (let symbol = 0; symbol < 144; symbol += 1) lengths[symbol] = 8;
    for (let symbol = 144; symbol < 256; symbol += 1) lengths[symbol] = 9;
    for (let symbol = 256; symbol < 280; symbol += 1) lengths[symbol] = 7;
    for (let symbol = 280; symbol < 288; symbol += 1) lengths[symbol] = 8;
    return lengths;
})();
const FIXED_DISTANCE_LENGTHS = new Uint8Array(30).fill(5);
const FIXED_LITERAL_TABLE: HuffmanTable = buildHuffman(FIXED_LITERAL_LENGTHS);
const FIXED_DISTANCE_TABLE: HuffmanTable = buildHuffman(FIXED_DISTANCE_LENGTHS);

/** Bounded, growable output buffer; throws `output-too-large` instead of exceeding the cap. */
class OutputBuffer {
    private buffer: Uint8Array;
    length = 0;

    constructor(initialCapacity: number, private readonly maxBytes: number) {
        this.buffer = new Uint8Array(Math.min(maxBytes, Math.max(256, initialCapacity)));
    }

    private ensure(extra: number): void {
        if (this.length + extra > this.maxBytes) throw new RawInflateError('output-too-large');
        if (this.length + extra > this.buffer.length) {
            let capacity = this.buffer.length * 2;
            while (capacity < this.length + extra) capacity *= 2;
            const next = new Uint8Array(Math.min(capacity, this.maxBytes));
            next.set(this.buffer.subarray(0, this.length));
            this.buffer = next;
        }
    }

    push(byte: number): void {
        this.ensure(1);
        this.buffer[this.length] = byte;
        this.length += 1;
    }

    /** Copies `count` bytes from `distance` back (may overlap itself, like a run). */
    backReference(distance: number, count: number): void {
        if (distance < 1 || distance > this.length) throw new RawInflateError('corrupt');
        this.ensure(count);
        let source = this.length - distance;
        for (let index = 0; index < count; index += 1) {
            this.buffer[this.length] = this.buffer[source];
            this.length += 1;
            source += 1;
        }
    }

    toBytes(): Uint8Array {
        return this.buffer.subarray(0, this.length);
    }
}

/**
 * Inflates a raw DEFLATE stream. Throws `RawInflateError` (`corrupt`, or `output-too-large` once
 * the output would pass `maxOutputBytes`) on any malformed or oversized input; never anything else.
 */
export function inflateRaw(input: Uint8Array, maxOutputBytes: number): Uint8Array {
    if (!Number.isInteger(maxOutputBytes) || maxOutputBytes < 0) throw new RawInflateError('output-too-large');
    const reader = new BitReader(input);
    const output = new OutputBuffer(Math.min(maxOutputBytes, Math.max(1024, input.length * 4)), maxOutputBytes);
    let finalBlock = false;
    while (!finalBlock) {
        finalBlock = reader.readBit() === 1;
        const blockType = reader.readBits(2);
        if (blockType === 0) {
            const length = reader.alignToByteAndReadUint16();
            const inverse = reader.alignToByteAndReadUint16();
            if (length !== (~inverse & 0xffff)) throw new RawInflateError('corrupt');
            reader.readBytes(length, (byte) => output.push(byte));
            continue;
        }
        let literalTable = FIXED_LITERAL_TABLE;
        let distanceTable = FIXED_DISTANCE_TABLE;
        if (blockType === 2) {
            const literalCount = reader.readBits(5) + 257;
            const distanceCount = reader.readBits(5) + 1;
            const codeLengthCount = reader.readBits(4) + 4;
            const codeLengthLengths = new Uint8Array(19);
            for (let index = 0; index < codeLengthCount; index += 1) {
                codeLengthLengths[CODE_LENGTH_ORDER[index]] = reader.readBits(3);
            }
            const codeLengthTable = buildHuffman(codeLengthLengths);
            const lengths = new Uint8Array(literalCount + distanceCount);
            let index = 0;
            while (index < lengths.length) {
                const symbol = decodeSymbol(reader, codeLengthTable);
                if (symbol < 16) {
                    lengths[index] = symbol;
                    index += 1;
                } else if (symbol === 16) {
                    if (index === 0) throw new RawInflateError('corrupt');
                    const repeat = 3 + reader.readBits(2);
                    if (index + repeat > lengths.length) throw new RawInflateError('corrupt');
                    lengths.fill(lengths[index - 1], index, index + repeat);
                    index += repeat;
                } else if (symbol === 17) {
                    const repeat = 3 + reader.readBits(3);
                    if (index + repeat > lengths.length) throw new RawInflateError('corrupt');
                    index += repeat;
                } else {
                    const repeat = 11 + reader.readBits(7);
                    if (index + repeat > lengths.length) throw new RawInflateError('corrupt');
                    index += repeat;
                }
            }
            literalTable = buildHuffman(lengths.subarray(0, literalCount));
            distanceTable = buildHuffman(lengths.subarray(literalCount));
        } else if (blockType === 3) {
            throw new RawInflateError('corrupt');
        }

        for (;;) {
            const symbol = decodeSymbol(reader, literalTable);
            if (symbol < END_OF_BLOCK) {
                output.push(symbol);
                continue;
            }
            if (symbol === END_OF_BLOCK) break;
            const lengthIndex = symbol - 257;
            if (lengthIndex >= LENGTH_BASE.length) throw new RawInflateError('corrupt');
            const length = LENGTH_BASE[lengthIndex] + reader.readBits(LENGTH_EXTRA[lengthIndex]);
            const distanceIndex = decodeSymbol(reader, distanceTable);
            if (distanceIndex >= DISTANCE_BASE.length) throw new RawInflateError('corrupt');
            const distance = DISTANCE_BASE[distanceIndex] + reader.readBits(DISTANCE_EXTRA[distanceIndex]);
            output.backReference(distance, length);
        }
    }
    return output.toBytes();
}

// --- Deflate: hash-chain LZ77 with fixed-Huffman output ------------------------

const MIN_MATCH = 3;
const MAX_MATCH = 258;
const WINDOW_SIZE = 32768;
const HASH_BITS = 15;
const HASH_SIZE = 1 << HASH_BITS;
/** How many earlier positions with the same hash are compared at most (speed / ratio trade-off). */
const MAX_CHAIN = 128;
/** Above this length a match is taken immediately without looking for a lazy one. */
const GOOD_MATCH = 32;

class BitWriter {
    private bytes: number[] = [];
    private bitBuffer = 0;
    private bitCount = 0;

    /** Writes `count` (0..16) bits, least-significant bit first. */
    writeBits(value: number, count: number): void {
        this.bitBuffer |= (value & ((1 << count) - 1)) << this.bitCount;
        this.bitCount += count;
        while (this.bitCount >= 8) {
            this.bytes.push(this.bitBuffer & 0xff);
            this.bitBuffer >>>= 8;
            this.bitCount -= 8;
        }
    }

    /** Writes a Huffman code, most-significant bit first (RFC 1951 §3.1.1). */
    writeCode(code: number, count: number): void {
        let reversed = 0;
        for (let index = 0; index < count; index += 1) {
            reversed = (reversed << 1) | ((code >>> index) & 1);
        }
        this.writeBits(reversed, count);
    }

    toBytes(): Uint8Array {
        if (this.bitCount > 0) this.bytes.push(this.bitBuffer & 0xff);
        return Uint8Array.from(this.bytes);
    }
}

function hashTriplet(input: Uint8Array, position: number): number {
    return ((input[position] << 10) ^ (input[position + 1] << 5) ^ input[position + 2]) & (HASH_SIZE - 1);
}

function matchLength(input: Uint8Array, a: number, b: number, limit: number): number {
    let length = 0;
    while (length < limit && input[a + length] === input[b + length]) length += 1;
    return length;
}

/** Fixed-Huffman literal/length code (RFC 1951 §3.2.6). */
function writeLiteralOrLength(writer: BitWriter, symbol: number): void {
    if (symbol < 144) writer.writeCode(0x30 + symbol, 8);
    else if (symbol < 256) writer.writeCode(0x190 + symbol - 144, 9);
    else if (symbol < 280) writer.writeCode(symbol - 256, 7);
    else writer.writeCode(0xc0 + symbol - 280, 8);
}

/**
 * Compresses `input` into one fixed-Huffman raw DEFLATE block. Deterministic and dependency-free;
 * readable by any standard inflater. Empty input yields the 2-byte end-of-block stream.
 */
export function deflateRaw(input: Uint8Array): Uint8Array {
    const writer = new BitWriter();
    writer.writeBits(1, 1); // BFINAL
    writer.writeBits(1, 2); // BTYPE = 01 (fixed Huffman)

    const length = input.length;
    const head = new Int32Array(HASH_SIZE).fill(-1);
    const prev = new Int32Array(length);
    const insert = (position: number) => {
        const hash = hashTriplet(input, position);
        prev[position] = head[hash];
        head[hash] = position;
    };
    const findMatch = (position: number): { distance: number; length: number } | null => {
        let bestLength = MIN_MATCH - 1;
        let bestDistance = 0;
        const limit = Math.min(MAX_MATCH, length - position);
        if (limit < MIN_MATCH) return null;
        let candidate = head[hashTriplet(input, position)];
        let chain = MAX_CHAIN;
        while (candidate >= 0 && position - candidate <= WINDOW_SIZE && chain > 0) {
            const found = matchLength(input, candidate, position, limit);
            if (found > bestLength) {
                bestLength = found;
                bestDistance = position - candidate;
                if (found >= limit || found >= GOOD_MATCH) break;
            }
            candidate = prev[candidate];
            chain -= 1;
        }
        return bestLength >= MIN_MATCH ? { distance: bestDistance, length: bestLength } : null;
    };

    let position = 0;
    while (position < length) {
        let match = findMatch(position);
        if (position + 2 < length) insert(position);
        // Lazy matching: if the next position starts a strictly longer match, emit this byte as a literal
        // and take that longer match instead (the new current position is inserted exactly once).
        if (match && match.length < GOOD_MATCH && position + 1 < length) {
            const next = findMatch(position + 1);
            if (next && next.length > match.length) {
                writeLiteralOrLength(writer, input[position]);
                position += 1;
                match = next;
                if (position + 2 < length) insert(position);
            }
        }
        if (match) {
            const lengthIndex = lengthCodeIndex(match.length);
            writeLiteralOrLength(writer, 257 + lengthIndex);
            writer.writeBits(match.length - LENGTH_BASE[lengthIndex], LENGTH_EXTRA[lengthIndex]);
            const distanceIndex = distanceCodeIndex(match.distance);
            writer.writeCode(distanceIndex, 5);
            writer.writeBits(match.distance - DISTANCE_BASE[distanceIndex], DISTANCE_EXTRA[distanceIndex]);
            // The skipped bytes must still enter the dictionary for later matches.
            for (let skipped = position + 1; skipped < position + match.length; skipped += 1) {
                if (skipped + 2 < length) insert(skipped);
            }
            position += match.length;
        } else {
            writeLiteralOrLength(writer, input[position]);
            position += 1;
        }
    }

    writeLiteralOrLength(writer, END_OF_BLOCK);
    return writer.toBytes();
}
