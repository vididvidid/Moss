'use strict';

import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { plan } from '../src/lib/bundler.js';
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
