'use strict';
/*
 * Generates the Moss icons (no dependencies): node tools/make-icons.mjs
 * Writes RGBA PNGs by hand: signature, IHDR, one zlib-compressed IDAT, IEND.
 */
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

/*
 * crc_table_create() -> the 256-entry CRC-32 lookup table
 */
function crc_table_create() {
    const table = [];
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) {
            c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
        }
        table.push(c >>> 0);
    }
    return table;
}
const CRC_TABLE = crc_table_create();

/*
 * crc32(buf) -> CRC-32 of buf
 */
function crc32(buf) {
    let c = ~0;
    for (const byte of buf) {
        c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
    }
    return ~c >>> 0;
}

/*
 * chunk(type, data) -> one PNG chunk: length, type, data, CRC
 */
function chunk(type, data) {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
}

// The same four cubic curves as icons/moss.svg, in its 48-unit drawing space.
const EDGE = [
    [10, 32, 6, 14, 22, 13, 37, 8],
    [37, 8, 37, 29, 28, 40, 15, 35],
    [15, 35, 19, 27, 27, 22, 30, 17],
    [30, 17, 22, 23, 16, 25, 10, 32],
];

/*
 * curve(a, b, c, d, t) -> one coordinate on a cubic Bezier
 */
function curve(a, b, c, d, t) {
    const s = 1 - t;
    return s * s * s * a + 3 * s * s * t * b + 3 * s * t * t * c + t * t * t * d;
}

/*
 * scan(y) -> horizontal intersections with the leaf and its round stem
 */
function scan(y) {
    const spans = [];
    for (const [x0, y0, x1, y1, x2, y2, x3, y3] of EDGE) {
        let px = x0;
        let py = y0;
        for (let i = 1; i <= 64; i++) {
            const x = curve(x0, x1, x2, x3, i / 64);
            const v = curve(y0, y1, y2, y3, i / 64);
            if ((v > y) !== (py > y)) {
                spans.push(px + (x - px) * (y - py) / (v - py));
            }
            px = x;
            py = v;
        }
    }
    spans.sort(function (a, b) { return a - b; });
    let left = Infinity;
    let right = -Infinity;
    for (let i = 0; i <= 256; i++) {
        const t = i / 256;
        const x = 9 + 14 * t + 4 * t * t;
        const dy = y - (39 - 24 * t + 7 * t * t);
        if (Math.abs(dy) <= 1.2) {
            const dx = Math.sqrt(1.44 - dy * dy);
            left = Math.min(left, x - dx);
            right = Math.max(right, x + dx);
        }
    }
    spans.push(left, right);
    return spans;
}

/*
 * draw(size, raw, row) -> antialiased RGBA rows with a one-byte PNG filter
 */
function draw(size, raw, row) {
    const samples = 8;
    const scale = 48 / (samples * size);
    for (let y = 0; y < size; y++) {
        const coverage = new Uint8Array(size);
        const leaf = new Uint8Array(size);
        for (let j = 0; j < samples; j++) {
            const v = (y * samples + j + 0.5) * scale;
            const spans = scan(v);
            const dy = Math.max(0, Math.abs(v - 24) - 12);
            const inset = 12 - Math.sqrt(144 - dy * dy);
            for (let i = 0; i < size * samples; i++) {
                const u = (i + 0.5) * scale;
                if (u < inset || u > 48 - inset) {
                    continue;
                }
                const pixel = Math.floor(i / samples);
                coverage[pixel]++;
                for (let k = 0; k < spans.length; k += 2) {
                    if (spans[k] <= u && u < spans[k + 1]) {
                        leaf[pixel]++;
                        break;
                    }
                }
            }
        }
        const t = (y + 0.5) / size;
        const rgb = [37 - 37 * t, 181 - 64 * t, 149 - 52 * t];
        for (let x = 0; x < size; x++) {
            const offset = y * row + 1 + x * 4;
            const white = leaf[x] / (coverage[x] || 1);
            for (let i = 0; i < 3; i++) {
                raw[offset + i] = Math.round(white * 255 + (1 - white) * rgb[i]);
            }
            raw[offset + 3] = Math.round(255 * coverage[x] / (samples * samples));
        }
    }
}

/*
 * png(size) -> Buffer holding a size×size PNG
 */
function png(size) {
    const row = size * 4 + 1;
    const raw = Buffer.alloc(size * row);
    draw(size, raw, row);
    const header = Buffer.alloc(13);
    header.writeUInt32BE(size, 0);
    header.writeUInt32BE(size, 4);
    header[8] = 8; // bit depth
    header[9] = 6; // RGBA
    const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    return Buffer.concat([signature, chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

for (const size of [16, 48, 128]) {
    writeFileSync(new URL(`../icons/icon${size}.png`, import.meta.url), png(size));
}
