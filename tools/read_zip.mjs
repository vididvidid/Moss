'use strict';
/*
 * Reading a zip back, to check the very files that people get.
 */
import { inflateRawSync } from 'node:zlib';

const ENTRY = 0x02014b50;
const END = Buffer.from([0x50, 0x4b, 5, 6]);

/*
 * read_zip(bytes) -> [[name, content]] in the order of its list of files
 */
export function read_zip(bytes) {
    const end = bytes.lastIndexOf(END);
    if (end < 0) {
        throw new Error('This is not a zip.');
    }
    const out = [];
    let at = bytes.readUInt32LE(end + 16);
    for (let left = bytes.readUInt16LE(end + 10); left > 0; left--) {
        if (bytes.readUInt32LE(at) !== ENTRY) {
            throw new Error('The list of files in this zip is damaged.');
        }
        const length = bytes.readUInt16LE(at + 28);
        const start = bytes.readUInt32LE(at + 42);
        const from = start + 30 + bytes.readUInt16LE(start + 26) + bytes.readUInt16LE(start + 28);
        const packed = bytes.subarray(from, from + bytes.readUInt32LE(at + 20));
        out.push([bytes.toString('utf8', at + 46, at + 46 + length), bytes.readUInt16LE(at + 10) === 0 ? packed : inflateRawSync(packed)]);
        at += 46 + length + bytes.readUInt16LE(at + 30) + bytes.readUInt16LE(at + 32);
    }
    return out;
}
