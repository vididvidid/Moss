'use strict';

import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { parse_meta } from '../src/lib/meta.js';

/*
 * check_script(path) -> read and validate a Moss or userscript file
 */
async function check_script(path) {
    const code = await readFile(path, 'utf8');
    const parsed = parse_meta(code);
    if (parsed.errors.length > 0) {
        throw new Error(parsed.errors.join('\n'));
    }
    return { id: 'local', code: code, enabled: true, options: {} };
}

/*
 * main() -> run the selected command
 */
async function main() {
    const args = parseArgs({ allowPositionals: true });
    const [command, path] = args.positionals;
    if (command !== 'check' || !path || args.positionals.length !== 2) {
        throw new Error('Usage: node tools/moss.js check <file>');
    }
    try {
        const script = await check_script(path);
        console.log(`${path}: ${parse_meta(script.code).meta.name}`);
    } catch (error) {
        throw new Error(`${path}: ${error.message}`);
    }
}

try {
    await main();
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
