'use strict';
/*
 * Generates the Moss icons (no dependencies): node tools/make-icons.mjs
 * Rasterizes the Forest Calm "Moss M refined" mark into RGBA PNGs at 16, 48, 128.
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

const BUMPS = [
    [98, 214, 24],
    [114, 174, 27],
    [146, 142, 29],
    [190, 124, 31],
    [232, 132, 22],
    [256, 148, 14],
    [280, 132, 22],
    [322, 124, 31],
    [366, 142, 29],
    [398, 174, 27],
    [414, 214, 24],
    [106, 392, 22],
    [256, 420, 23],
    [390, 366, 22],
];

const C_BG = [14, 59, 44];
const C_MOSS = [61, 180, 109];
const C_SHADE = [30, 122, 76];
const C_SPORE = [242, 181, 68];
const C_WHITE = [255, 255, 255];
const C_INK = [19, 32, 26];

/*
 * dist2(x0, y0, x1, y1) -> squared Euclidean distance
 */
function dist2(x0, y0, x1, y1) {
    const dx = x0 - x1;
    const dy = y0 - y1;
    return dx * dx + dy * dy;
}

/*
 * in_ellipse(u, v, cx, cy, rx, ry) -> true if (u, v) is inside axis-aligned ellipse
 */
function in_ellipse(u, v, cx, cy, rx, ry) {
    const dx = (u - cx) / rx;
    const dy = (v - cy) / ry;
    return dx * dx + dy * dy <= 1;
}

/*
 * in_rot_ellipse(u, v, cx, cy, rx, ry, deg) -> true if (u, v) is inside rotated ellipse
 */
function in_rot_ellipse(u, v, cx, cy, rx, ry, deg) {
    const rad = (-deg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const dx = u - cx;
    const dy = v - cy;
    const lx = (dx * cos - dy * sin) / rx;
    const ly = (dx * sin + dy * cos) / ry;
    return lx * lx + ly * ly <= 1;
}

/*
 * in_moss_body(u, v_raw) -> true if (u, v_raw) is inside the M body silhouette
 */
function in_moss_body(u, v_raw) {
    const v = v_raw - 16;
    if (u < 66 || u > 446 || v < 90 || v > 450) {
        return false;
    }
    for (let i = 0; i < BUMPS.length; i++) {
        const b = BUMPS[i];
        if (dist2(u, v, b[0], b[1]) <= b[2] * b[2]) {
            return true;
        }
    }
    // Left, center, and right vertical pillars + rounded end caps
    if (u >= 90 && u <= 156 && v >= 238 && v <= 388) {
        return true;
    }
    if (dist2(u, v, 123, 388) <= 33 * 33) {
        return true;
    }
    if (u >= 222 && u <= 290 && v >= 240 && v <= 414) {
        return true;
    }
    if (dist2(u, v, 256, 414) <= 34 * 34) {
        return true;
    }
    if (u >= 356 && u <= 422 && v >= 238 && v <= 362) {
        return true;
    }
    if (dist2(u, v, 389, 362) <= 33 * 33) {
        return true;
    }
    // Upper double-arch body (outer arches minus inner arch cutouts)
    const in_left_outer = (u >= 90 && u <= 256 && v >= 124 && v <= 258) &&
        (u >= 198 ? v >= 124 + 28 * ((u - 198) / 58) * ((u - 198) / 58) : dist2(u, v, 198, 238) <= 108 * 108 || v >= 238);
    const in_right_outer = (u >= 256 && u <= 422 && v >= 124 && v <= 258) &&
        (u <= 314 ? v >= 124 + 28 * ((314 - u) / 58) * ((314 - u) / 58) : dist2(u, v, 314, 238) <= 108 * 108 || v >= 238);
    if (!in_left_outer && !in_right_outer) {
        return false;
    }
    if (u > 156 && u < 222 && v > 220 && in_ellipse(u, v, 189, 258, 33, 38)) {
        return false;
    }
    if (u > 290 && u < 356 && v > 220 && in_ellipse(u, v, 323, 258, 33, 38)) {
        return false;
    }
    return true;
}

/*
 * near_quad(u, v, x0, y0, cx, cy, x1, y1, r) -> true if within radius r of quadratic Bezier
 */
function near_quad(u, v, x0, y0, cx, cy, x1, y1, r) {
    const r2 = r * r;
    for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        const s = 1 - t;
        const bx = s * s * x0 + 2 * s * t * cx + t * t * x1;
        const by = s * s * y0 + 2 * s * t * cy + t * t * y1;
        if (dist2(u, v, bx, by) <= r2) {
            return true;
        }
    }
    return false;
}

/*
 * sample_color(u, v, detail) -> [r, g, b] at 512x512 coordinates (u, v)
 */
function sample_color(u, v, detail) {
    if (detail) {
        const vf = v - 16;
        // Eyes and smile on top of body
        if (in_ellipse(u, vf, 200, 170, 29, 34)) {
            if (dist2(u, vf, 202, 158) <= 6.5 * 6.5 || dist2(u, vf, 214, 175) <= 2.8 * 2.8) {
                return C_WHITE;
            }
            if (dist2(u, vf, 208, 166) <= 19 * 19) {
                return C_INK;
            }
            return C_WHITE;
        }
        if (in_ellipse(u, vf, 312, 170, 29, 34)) {
            if (dist2(u, vf, 314, 158) <= 6.5 * 6.5 || dist2(u, vf, 326, 175) <= 2.8 * 2.8) {
                return C_WHITE;
            }
            if (dist2(u, vf, 320, 166) <= 19 * 19) {
                return C_INK;
            }
            return C_WHITE;
        }
        if (near_quad(u, vf, 243, 204, 256, 216, 269, 204, 3.5)) {
            return C_INK;
        }
    }
    if (in_moss_body(u, v)) {
        return C_MOSS;
    }
    if (detail) {
        if (in_moss_body(u, v - 14)) {
            return C_SHADE;
        }
        const vs = v - 16;
        if (in_rot_ellipse(u, vs, 129, 52, 11, 15, -18) || in_rot_ellipse(u, vs, 379, 32, 11, 15, 16)) {
            return C_SPORE;
        }
        if (near_quad(u, vs, 150, 120, 143, 92, 132, 64, 4.5) || near_quad(u, vs, 356, 118, 365, 81, 376, 44, 4.5)) {
            return C_MOSS;
        }
    }
    return C_BG;
}

/*
 * draw(size, raw, row) -> antialiased RGBA rows with a one-byte PNG filter
 */
function draw(size, raw, row) {
    const samples = 8;
    const scale = 512 / (samples * size);
    const detail = size >= 48;
    for (let y = 0; y < size; y++) {
        const cov = new Uint16Array(size);
        const r_sum = new Uint32Array(size);
        const g_sum = new Uint32Array(size);
        const b_sum = new Uint32Array(size);
        for (let j = 0; j < samples; j++) {
            const v = (y * samples + j + 0.5) * scale;
            const dy = Math.max(0, Math.abs(v - 256) - 140);
            const inset = 116 - Math.sqrt(116 * 116 - dy * dy);
            for (let i = 0; i < size * samples; i++) {
                const u = (i + 0.5) * scale;
                if (u < inset || u > 512 - inset) {
                    continue;
                }
                const pixel = Math.floor(i / samples);
                const rgb = sample_color(u, v, detail);
                cov[pixel]++;
                r_sum[pixel] += rgb[0];
                g_sum[pixel] += rgb[1];
                b_sum[pixel] += rgb[2];
            }
        }
        for (let x = 0; x < size; x++) {
            const offset = y * row + 1 + x * 4;
            const c = cov[x];
            if (c === 0) {
                continue;
            }
            raw[offset] = Math.round(r_sum[x] / c);
            raw[offset + 1] = Math.round(g_sum[x] / c);
            raw[offset + 2] = Math.round(b_sum[x] / c);
            raw[offset + 3] = Math.round((255 * c) / (samples * samples));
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
    header[8] = 8;
    header[9] = 6;
    const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    return Buffer.concat([signature, chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

for (const size of [16, 48, 128]) {
    writeFileSync(new URL(`../icons/icon${size}.png`, import.meta.url), png(size));
}
