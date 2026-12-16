/**
 * Byte helpers for the zero-server sharing tools · Classroom Ecosystem V4 / R02.
 *
 * Jest's jsdom environment exposes neither `TextEncoder` nor `TextDecoder`, while browsers have
 * both. The share-link codec and the offline QR encoder must behave *identically* in a test and in
 * a tablet browser, so UTF-8 and base64url are implemented here in plain TypeScript instead of
 * depending on host globals. Everything is pure, synchronous, deterministic, and dependency-free.
 *
 *  - `utf8Encode` matches `TextEncoder` (a lone surrogate becomes U+FFFD, exactly as the WHATWG
 *    encoder does), so the result is always well-formed UTF-8.
 *  - `utf8Decode` is the strict counterpart: overlong forms, UTF-16 surrogates, code points above
 *    U+10FFFF, truncated sequences, and stray continuation bytes all return `null` instead of being
 *    silently replaced. A share link is an untrusted input; "replace with U+FFFD and carry on"
 *    would let a tampered payload mutate into something that still validates.
 *  - `base64UrlDecode` accepts the unpadded base64url alphabet the encoder emits (and standard
 *    `=` padding), and rejects every other character.
 */

/** WHATWG-identical UTF-8 encoding: a lone surrogate is replaced by U+FFFD (three bytes). */
export function utf8Encode(text: string): Uint8Array {
    let length = 0;
    for (let index = 0; index < text.length; index += 1) {
        const code = text.charCodeAt(index);
        if (code < 0x80) length += 1;
        else if (code < 0x800) length += 2;
        else if (code >= 0xd800 && code <= 0xdbff) {
            const next = index + 1 < text.length ? text.charCodeAt(index + 1) : Number.NaN;
            if (next >= 0xdc00 && next <= 0xdfff) {
                length += 4;
                index += 1;
            } else {
                length += 3;
            }
        } else {
            // A BMP code point, or a lone low surrogate (encoded as U+FFFD).
            length += 3;
        }
    }

    const out = new Uint8Array(length);
    let offset = 0;
    const writeCodePoint = (codePoint: number) => {
        if (codePoint < 0x80) {
            out[offset] = codePoint;
            offset += 1;
        } else if (codePoint < 0x800) {
            out[offset] = 0xc0 | (codePoint >> 6);
            out[offset + 1] = 0x80 | (codePoint & 0x3f);
            offset += 2;
        } else if (codePoint < 0x10000) {
            out[offset] = 0xe0 | (codePoint >> 12);
            out[offset + 1] = 0x80 | ((codePoint >> 6) & 0x3f);
            out[offset + 2] = 0x80 | (codePoint & 0x3f);
            offset += 3;
        } else {
            out[offset] = 0xf0 | (codePoint >> 18);
            out[offset + 1] = 0x80 | ((codePoint >> 12) & 0x3f);
            out[offset + 2] = 0x80 | ((codePoint >> 6) & 0x3f);
            out[offset + 3] = 0x80 | (codePoint & 0x3f);
            offset += 4;
        }
    };
    for (let index = 0; index < text.length; index += 1) {
        const code = text.charCodeAt(index);
        if (code < 0x80) {
            writeCodePoint(code);
        } else if (code < 0x800) {
            writeCodePoint(code);
        } else if (code >= 0xd800 && code <= 0xdbff) {
            const next = index + 1 < text.length ? text.charCodeAt(index + 1) : Number.NaN;
            if (next >= 0xdc00 && next <= 0xdfff) {
                writeCodePoint(0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00));
                index += 1;
            } else {
                writeCodePoint(0xfffd);
            }
        } else if (code >= 0xdc00 && code <= 0xdfff) {
            writeCodePoint(0xfffd);
        } else {
            writeCodePoint(code);
        }
    }
    return out;
}

/** Strict UTF-8 decoding: `null` for any malformed sequence (never a silent replacement). */
export function utf8Decode(bytes: Uint8Array): string | null {
    let result = '';
    let index = 0;
    const continuation = (byte: number) => (byte & 0xc0) === 0x80;
    while (index < bytes.length) {
        const first = bytes[index];
        if (first < 0x80) {
            result += String.fromCharCode(first);
            index += 1;
            continue;
        }
        let codePoint: number;
        if (first >= 0xc2 && first <= 0xdf) {
            if (index + 1 >= bytes.length || !continuation(bytes[index + 1])) return null;
            codePoint = ((first & 0x1f) << 6) | (bytes[index + 1] & 0x3f);
            index += 2;
        } else if (first >= 0xe0 && first <= 0xef) {
            if (index + 2 >= bytes.length || !continuation(bytes[index + 1]) || !continuation(bytes[index + 2])) return null;
            const second = bytes[index + 1];
            // Overlong 3-byte forms (E0 80..9F) and UTF-16 surrogate code points (ED A0..BF).
            if ((first === 0xe0 && second < 0xa0) || (first === 0xed && second >= 0xa0)) return null;
            codePoint = ((first & 0x0f) << 12) | ((second & 0x3f) << 6) | (bytes[index + 2] & 0x3f);
            index += 3;
        } else if (first >= 0xf0 && first <= 0xf4) {
            if (index + 3 >= bytes.length || !continuation(bytes[index + 1]) || !continuation(bytes[index + 2]) || !continuation(bytes[index + 3])) return null;
            const second = bytes[index + 1];
            // Overlong 4-byte forms (F0 80..8F) and code points above U+10FFFF (F4 90..BF, F5+).
            if ((first === 0xf0 && second < 0x90) || (first === 0xf4 && second > 0x8f)) return null;
            codePoint = ((first & 0x07) << 18) | ((second & 0x3f) << 12) | ((bytes[index + 2] & 0x3f) << 6) | (bytes[index + 3] & 0x3f);
            index += 4;
        } else {
            // 0x80..0xC1 (stray continuation or overlong 2-byte form) and 0xF5..0xFF.
            return null;
        }
        result += codePoint <= 0xffff ? String.fromCharCode(codePoint) : String.fromCodePoint(codePoint);
    }
    return result;
}

const BASE64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const BASE64URL_LOOKUP: Int16Array = (() => {
    const table = new Int16Array(128).fill(-1);
    for (let index = 0; index < BASE64URL_ALPHABET.length; index += 1) {
        table[BASE64URL_ALPHABET.charCodeAt(index)] = index;
    }
    return table;
})();

/** Unpadded base64url (RFC 4648 §5): URL- and fragment-safe, so the payload never needs percent-encoding. */
export function base64UrlEncode(bytes: Uint8Array): string {
    let out = '';
    for (let index = 0; index < bytes.length; index += 3) {
        const remaining = bytes.length - index;
        const a = bytes[index];
        const b = remaining > 1 ? bytes[index + 1] : 0;
        const c = remaining > 2 ? bytes[index + 2] : 0;
        const triple = (a << 16) | (b << 8) | c;
        out += BASE64URL_ALPHABET[(triple >> 18) & 0x3f];
        out += BASE64URL_ALPHABET[(triple >> 12) & 0x3f];
        out += remaining > 1 ? BASE64URL_ALPHABET[(triple >> 6) & 0x3f] : '';
        out += remaining > 2 ? BASE64URL_ALPHABET[triple & 0x3f] : '';
    }
    return out;
}

/** Strict base64url decoding; `null` for anything but canonical unpadded or `=`-padded base64url. */
export function base64UrlDecode(text: string): Uint8Array | null {
    let length = text.length;
    while (length > 0 && text.charCodeAt(length - 1) === 0x3d) length -= 1;
    if (length === 0) return text.length === 0 ? new Uint8Array(0) : null;
    // Padding, when present, must complete a 4-character group (`abc=`, `ab==`), never more.
    if (length % 4 === 1 || (length !== text.length && text.length % 4 !== 0)) return null;
    const out = new Uint8Array(Math.floor((length * 6) / 8));
    let accumulator = 0;
    let bits = 0;
    let offset = 0;
    for (let index = 0; index < length; index += 1) {
        const charCode = text.charCodeAt(index);
        const value = charCode < 128 ? BASE64URL_LOOKUP[charCode] : -1;
        if (value < 0) return null;
        accumulator = (accumulator << 6) | value;
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            out[offset] = (accumulator >> bits) & 0xff;
            offset += 1;
        }
    }
    return offset === out.length ? out : null;
}
