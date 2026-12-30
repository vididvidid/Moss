'use strict';

import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { plan } from '../src/lib/bundler.js';
import { export_extension } from '../src/lib/exporter.js';
import { find_header, MISSING_HEADER, parse_meta } from '../src/lib/meta.js';
import { resolve_settings } from '../src/lib/settings.js';
import { BUILTIN_MODULES } from '../src/shared/features.js';

const SETTINGS = resolve_settings({});
const SOURCES = {
    text: function (path) {
        return readFile(new URL('../' + path, import.meta.url), 'utf8');
    },
    binary: function (path) {
        return readFile(new URL('../' + path, import.meta.url));
    },
    module: function (name) {
        if (!Object.hasOwn(BUILTIN_MODULES, name)) {
            return null;
        }
        return SOURCES.text(BUILTIN_MODULES[name]);
    },
};

/*
 * plan_message(code, message) -> locate a missing module mentioned in the header
 */
function plan_message(code, message) {
    const missing = /^Module "([^"]+)" not found/.exec(message);
    const header = find_header(code);
    if (missing === null || header === null) {
        return message;
    }
    const first = code.slice(0, header.start).split('\n').length;
    const lines = header.block.split('\n');
    for (let i = 0; i < lines.length; i++) {
        const entry = /^\s*\/\/\s*(?:@use\s+|use:\s*|-\s+)(\S+)/.exec(lines[i]);
        if (entry !== null && entry[1] === missing[1]) {
            return `line ${first + i}: ${message}`;
        }
    }
    return message;
}

/*
 * check_script(path) -> read and validate a Moss or userscript file
 */
async function check_script(path) {
    const code = await readFile(path, 'utf8');
    const parsed = parse_meta(code);
    if (parsed.errors.includes(MISSING_HEADER)) {
        const lines = code.split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
            const opener = /^\s*\/\/\s*==(Moss|UserScript)==\s*$/.exec(lines[i]);
            if (opener !== null) {
                throw new Error(`line ${i + 1}: Add the closing "// ==/${opener[1]}==" marker.`);
            }
        }
    }
    if (parsed.errors.length > 0) {
        throw new Error(parsed.errors.join('\n'));
    }
    const script = { id: 'local', code: code, enabled: true, options: {} };
    const result = await plan(script, { sources: SOURCES, settings: SETTINGS, target: 'export' });
    if (result.errors.length > 0) {
        const messages = [];
        for (const message of result.errors) {
            messages.push(plan_message(code, message));
        }
        throw new Error(messages.join('\n'));
    }
    return script;
}

/*
 * build_script(script, output) -> export the script into a new directory
 */
async function build_script(script, output) {
    const result = await export_extension(script, { sources: SOURCES, settings: SETTINGS });
    await mkdir(output);
    try {
        for (const file of result.files) {
            const path = join(output, file.path);
            await mkdir(dirname(path), { recursive: true });
            await writeFile(path, file.content, { flag: 'wx' });
        }
    } catch (error) {
        await rm(output, { recursive: true, force: true });
        throw error;
    }
}

/*
 * main() -> run the selected command
 */
async function main() {
    const args = parseArgs({ allowPositionals: true, options: { out: { type: 'string' } } });
    const [command, path] = args.positionals;
    const output = args.values.out;
    if (!path || args.positionals.length !== 2 || !(
        (command === 'check' && output === undefined) || (command === 'build' && output)
    )) {
        throw new Error('Usage: node tools/moss.js check <file> | build <file> --out <dir>');
    }
    try {
        const script = await check_script(path);
        if (command === 'build') {
            await build_script(script, output);
            console.log(output);
        } else {
            console.log(`${path}: ${parse_meta(script.code).meta.name}`);
        }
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
