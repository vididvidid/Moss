'use strict';

import { copyFile, cp, lstat, mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { Script } from 'node:vm';
import { plan } from '../src/lib/bundler.js';
import { export_extension } from '../src/lib/exporter.js';
import { find_header, MISSING_HEADER, parse_meta, parse_resources } from '../src/lib/meta.js';
import { resolve_settings } from '../src/lib/settings.js';
import { check_integrity } from '../src/lib/sources.js';
import { actions_for } from '../src/lib/studio-actions.js';
import { compile_studio, studio_action } from '../src/lib/studio.js';
import { zip } from '../src/lib/zip.js';
import { BUILTIN_MODULES } from '../src/shared/features.js';

import { start_bridge } from './moss-bridge.js';
import { capability_index } from './moss-capabilities.js';
import { export_project, project_contains, read_project, validate_references } from './moss-project.js';
import { review_package } from './moss-review.js';
import { build_report, diff_reports } from './moss-report.js';

const SETTINGS = resolve_settings({});
const STARTERS = {
    'page-toast': ['page-toast.moss', 'moss-toast.html', 'README.md'],
    'selection-collector': ['moss.json', 'worker.js', 'popup.html', 'popup.moss', 'options.html', 'options.moss', 'smoke.html', 'README.md'],
};
const SOURCES = {
    text: function (path) {
        return readFile(new URL('../' + path, import.meta.url), 'utf8');
    },
    binary: function (path) {
        return readFile(new URL('../' + path, import.meta.url));
    },
};

/*
 * store_files(root) -> the files of Moss itself for the Chrome Web Store, manifest.json first
 */
async function store_files(root) {
    const files = [];
    for (const path of ['manifest.json', 'news.json', 'personal/recipe.js', 'personal/target.js', 'LICENSE']) {
        const content = await readFile(join(root, path), 'utf8').catch(function (error) {
            if (path === 'LICENSE' && error.code === 'ENOENT') {
                return null;
            }
            throw error;
        });
        if (content !== null) {
            files.push({ path, content });
        }
    }
    for (const folder of ['icons', 'src']) {
        const entries = await readdir(join(root, folder), { recursive: true, withFileTypes: true });
        for (const entry of entries) {
            if (entry.isFile() && !entry.name.startsWith('.')) {
                const path = join(entry.parentPath, entry.name);
                files.push({ path: path.slice(root.length + 1).replaceAll('\\', '/'), content: await readFile(path) });
            }
        }
    }
    return files;
}

/*
 * file_stamp(path) -> a change detector for edits, replacement and removal
 */
async function file_stamp(path) {
    try {
        const info = await stat(path, { bigint: true });
        return `${info.ino}:${info.mtimeNs}:${info.size}`;
    } catch (error) {
        if (error.code === 'ENOENT') {
            return 'missing';
        }
        throw error;
    }
}

/*
 * file_sources(path, inputs) -> bundle sources for one script and its local modules
 */
function file_sources(path, inputs) {
    const root = dirname(resolve(path));
    const manifest = join(root, 'moss-dependencies.json');
    const cache = new Map();

    /*
     * dependency(url) -> load a declared local copy of a remote dependency
     */
    async function dependency(url) {
        if (!cache.has(url)) {
            if (!inputs.has(manifest)) {
                inputs.set(manifest, await file_stamp(manifest));
            }
            const entries = inputs.get(manifest) === 'missing' ? {} : JSON.parse(await readFile(manifest, 'utf8'));
            const entry = Object.hasOwn(entries, url) ? entries[url] : null;
            if (!entry || typeof entry.file !== 'string') {
                throw new Error(`Missing offline dependency ${url}. Map it to a local file in ${manifest}.`);
            }
            const file = await output_file(root, entry.file);
            const stamp = await file_stamp(file);
            inputs.set(file, stamp);
            if (stamp === 'missing') {
                throw new Error(`Missing offline dependency ${url}: supply the file ${file}.`);
            }
            const bytes = await readFile(file);
            await check_integrity(url, bytes);
            cache.set(url, { bytes: bytes, mime: entry.mime || 'application/octet-stream' });
        }
        return cache.get(url);
    }

    return Object.assign({}, SOURCES, {
        module: async function (name) {
            if (/^[\w-]+(?:\/[\w-]+)*$/.test(name)) {
                const local = join(root, 'modules', name + '.js');
                const stamp = await file_stamp(local);
                if (!inputs.has(local)) {
                    inputs.set(local, stamp);
                }
                if (stamp !== 'missing') {
                    return readFile(local, 'utf8');
                }
            }
            if (!Object.hasOwn(BUILTIN_MODULES, name)) {
                return null;
            }
            return SOURCES.text(BUILTIN_MODULES[name]);
        },
        require: async function (url) {
            return (await dependency(url)).bytes.toString('utf8');
        },
        resource: async function (url) {
            const file = await dependency(url);
            return { mime: file.mime, data: file.bytes.toString('base64') };
        },
    });
}

/*
 * plan_message(code, message) -> diagnostic for a shared planner error
 */
function plan_message(code, message) {
    const missing = /^Module "([^"]+)" not found/.exec(message);
    const header = find_header(code);
    if (missing === null || header === null) {
        return { code: 'BUILD_PLAN', message: message };
    }
    const first = code.slice(0, header.start).split('\n').length;
    const lines = header.block.split('\n');
    for (let i = 0; i < lines.length; i++) {
        const entry = /^\s*\/\/\s*(?:@use\s+|use:\s*|-\s+)(\S+)/.exec(lines[i]);
        if (entry !== null && entry[1] === missing[1]) {
            return { code: 'MODULE_MISSING', line: first + i, message: message, fix: 'Add the module under modules/ or correct its import.' };
        }
    }
    return { code: 'MODULE_MISSING', message: message, fix: 'Add the module under modules/ or correct its import.' };
}

/*
 * diagnostic_error(diagnostics) -> an error that carries structured diagnostics
 */
function diagnostic_error(diagnostics) {
    const messages = [];
    for (const entry of diagnostics) {
        messages.push(entry.line ? `line ${entry.line}: ${entry.message}` : entry.message);
    }
    return Object.assign(new Error(messages.join('\n')), { diagnostics: diagnostics });
}

/*
 * check_script(path, sources) -> validated script and compatibility warnings
 */
async function check_script(path, sources) {
    const code = await readFile(path, 'utf8');
    const parsed = parse_meta(code);
    if (parsed.errors.includes(MISSING_HEADER)) {
        const lines = code.split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
            const opener = /^\s*\/\/\s*==(Moss|UserScript)==\s*$/.exec(lines[i]);
            if (opener !== null) {
                const fix = `Add the closing "// ==/${opener[1]}==" marker.`;
                throw diagnostic_error([{ code: 'HEADER_UNCLOSED', line: i + 1, message: fix, fix: fix }]);
            }
        }
    }
    if (parsed.errors.length > 0) {
        const diagnostics = [];
        for (const message of parsed.errors) {
            diagnostics.push({ code: 'METADATA_INVALID', message: message });
        }
        throw diagnostic_error(diagnostics);
    }
    const script = { id: 'local', code: code, enabled: true, options: {} };
    const result = await plan(script, { sources: sources, settings: SETTINGS, target: 'export' });
    if (result.errors.length > 0) {
        const messages = [];
        for (const message of result.errors) {
            messages.push(plan_message(code, message));
        }
        throw diagnostic_error(messages);
    }
    for (const url of parsed.meta.require) {
        await sources.require(url);
    }
    for (const resource of parse_resources(parsed.meta)) {
        await sources.resource(resource.url);
    }
    return { script: script, warnings: result.warnings };
}

/*
 * output_entry(path) -> file metadata, or null when absent
 */
async function output_entry(path) {
    try {
        return await lstat(path);
    } catch (error) {
        if (error.code !== 'ENOENT') {
            throw error;
        }
        return null;
    }
}

/*
 * publish_files(files, output) -> replace a Moss build after staging the new files
 */
async function publish_files(files, output) {
    const dest = resolve(output);
    const lock = join(dirname(dest), `.${basename(dest)}.moss-lock`);
    const inventory = join(dirname(dest), `.${basename(dest)}.moss-files.json`);
    await mkdir(lock);
    let retain_stage = false;
    try {
        const existing = await output_entry(dest);
        const previous = new Set();
        if (existing !== null) {
            const owner = await output_entry(inventory);
            if (!existing.isDirectory() || owner === null || !owner.isFile()) {
                throw new Error(`Output already exists and has no Moss inventory: ${dest}`);
            }
            const paths = JSON.parse(await readFile(inventory, 'utf8'));
            if (!Array.isArray(paths)) {
                throw new Error(`Invalid Moss inventory: ${inventory}`);
            }
            for (const path of paths) {
                if (typeof path !== 'string') {
                    throw new Error(`Invalid Moss inventory entry: ${inventory}`);
                }
                previous.add(path);
            }
        }
        const stage = await mkdtemp(join(lock, 'stage-'));
        const next = join(stage, 'next');
        const backup = join(stage, 'previous');
        if (existing === null) {
            await mkdir(next);
        } else {
            await cp(dest, next, { recursive: true, verbatimSymlinks: true });
        }
        for (const path of previous) {
            await remove_generated(next, path);
        }
        const paths = [];
        for (const file of files) {
            const path = await output_file(next, file.path);
            if (await output_entry(path) !== null) {
                throw new Error(`Output would overwrite an unmanaged file: ${file.path}`);
            }
            await mkdir(dirname(path), { recursive: true });
            await writeFile(path, file.content, { flag: 'wx' });
            paths.push(file.path);
        }
        const next_inventory = join(stage, 'inventory.json');
        await writeFile(next_inventory, JSON.stringify(paths) + '\n');
        if (existing !== null) {
            await rename(dest, backup);
        }
        let installed = false;
        try {
            await rename(next, dest);
            installed = true;
            await rename(next_inventory, inventory);
        } catch (error) {
            try {
                if (installed) {
                    await rename(dest, next);
                }
                if (existing !== null) {
                    await rename(backup, dest);
                }
            } catch (restore_error) {
                retain_stage = true;
                throw new Error(`Could not restore the output. Recover files from ${stage}: ${restore_error.message}`);
            }
            throw error;
        }
    } finally {
        if (!retain_stage) {
            await rm(lock, { recursive: true, force: true });
        }
    }
}

/*
 * output_file(root, file) -> a relative build path with no symlink parents
 */
async function output_file(root, file) {
    const parts = file.split('/');
    let path = root;
    for (let i = 0; i < parts.length; i++) {
        const part = parts[i];
        if (!part || part === '.' || part === '..' || part.includes('\\')) {
            throw new Error(`Invalid output path: ${file}`);
        }
        path = join(path, part);
        if (i + 1 < parts.length) {
            const entry = await output_entry(path);
            if (entry !== null && !entry.isDirectory()) {
                throw new Error(`Invalid output directory: ${path}`);
            }
        }
    }
    return path;
}

/*
 * remove_generated(root, file) -> remove a previously generated file from staging
 */
async function remove_generated(root, file) {
    const path = await output_file(root, file);
    const entry = await output_entry(path);
    if (entry !== null) {
        if (!entry.isFile()) {
            throw new Error(`Generated file has been replaced: ${file}`);
        }
        await rm(path);
    }
}

/*
 * init_starter(name, output) -> copy a checked-in starter into a new directory
 */
async function init_starter(name, output) {
    await mkdir(output);
    try {
        for (const file of STARTERS[name]) {
            const source = new URL(`../examples/${name}/${file}`, import.meta.url);
            await copyFile(source, join(output, file), constants.COPYFILE_EXCL);
        }
    } catch (error) {
        await rm(output, { recursive: true, force: true });
        throw error;
    }
}

/*
 * export_script(path, inputs) -> validated extension files
 */
async function export_script(path, inputs) {
    const sources = file_sources(path, inputs);
    const checked = await check_script(path, sources);
    return export_extension(checked.script, { sources: sources, settings: SETTINGS });
}

/*
 * export_input(path, inputs) -> exported files for a project or userscript
 */
async function export_input(path, inputs) {
    if (extname(path) !== '.json') {
        const result = await export_script(path, inputs);
        validate_references(result.manifest, result.files);
        return result;
    }
    const descriptor = JSON.parse(new TextDecoder().decode(await readFile(path)));
    if (basename(path) === 'studio.json' || (descriptor && Object.hasOwn(descriptor, 'places'))) {
        const result = compile_studio(descriptor);
        for (const action of actions_for(descriptor)) {
            new Script("'use strict';\n" + studio_action(action.code), { filename: 'Studio action ' + action.id });
        }
        inputs.set(path, await file_stamp(path));
        validate_references(result.manifest, result.files);
        return result;
    }
    const project = await read_project(path, descriptor);
    return export_project(project, async function (source) {
        const result = await export_script(source, inputs);
        if (result.manifest.background || result.manifest.content_scripts.length !== 1 ||
            result.manifest.content_scripts[0].world !== 'ISOLATED') {
            throw Object.assign(
                new Error(`${source}: a UI entry needs one isolated bundle without a background host. Move privileged work to the project worker and use an isolated UI script.`),
                { code: 'UI_EXPORT_UNSUPPORTED', fix: 'Move privileged work to the project worker and use an isolated UI script.' },
            );
        }
        for (const file of result.files) {
            if (file.path === 'content.js') {
                return { content: file.content, modules: result.plan.modules };
            }
        }
        throw new Error(`${source}: no UI script was generated.`);
    }, async function (source) {
        if (!inputs.has(source)) {
            inputs.set(source, await file_stamp(source));
        }
    });
}

/*
 * build_script(path, output, inputs) -> check and publish a script
 */
async function build_script(path, output, inputs) {
    const result = await export_input(path, inputs);
    await publish_files(result.files, output);
}

/*
 * inputs_changed(inputs) -> whether a tracked input changed
 */
async function inputs_changed(inputs) {
    for (const [path, previous] of inputs) {
        if (await file_stamp(path) !== previous) {
            return true;
        }
    }
    return false;
}

/*
 * watch_script(path, output) -> rebuild after source saves
 */
async function watch_script(path, output) {
    let inputs = new Map([[path, null]]);
    while (true) {
        if (await inputs_changed(inputs)) {
            inputs = new Map([[path, await file_stamp(path)]]);
            try {
                await build_script(path, output, inputs);
                console.log(`Built ${output}. Reload the extension, then reload the page.`);
            } catch (error) {
                console.error(`${path}: ${error.message}`);
            }
        }
        await setTimeout(200);
    }
}

/*
 * main() -> run the selected command
 */
async function main() {
    const args = parseArgs({ allowPositionals: true, options: { evidence: { type: 'string' }, previous: { type: 'string' }, key: { type: 'string' }, out: { type: 'string' }, json: { type: 'boolean' }, port: { type: 'string' }, 'new-code': { type: 'boolean' } } });
    const [command, path] = args.positionals;
    const output = args.values.out;
    const json = args.values.json;
    if (json && command !== 'check') {
        throw new Error('--json is available for check.');
    }
    if ((args.values.port !== undefined || args.values['new-code']) && command !== 'bridge') {
        throw new Error('--port and --new-code are available for bridge.');
    }
    if (command === 'bridge' && args.positionals.length === 1 && output === undefined) {
        const port = args.values.port === undefined ? undefined : Number(args.values.port);
        if (port !== undefined && (!Number.isInteger(port) || port < 1024 || port > 65535)) {
            throw new Error('Choose a port from 1024 to 65535.');
        }
        await start_bridge({ port, renew: args.values['new-code'] });
        return;
    }
    if (command === 'store' && args.positionals.length === 1 && output) {
        const files = await store_files(resolve(import.meta.dirname, '..'));
        if (args.values.key) {
            // Dragged onto the extensions page, a package with a key takes the place of the older one.
            const key = (await readFile(args.values.key, 'utf8')).replace(/-----[^-]+-----|\s/g, '');
            files[0].content = JSON.stringify({ ...JSON.parse(files[0].content), key }, null, 2);
        }
        await writeFile(output, zip(files), { flag: 'wx' });
        console.log(output + ': Moss ' + JSON.parse(files[0].content).version + ', ' + files.length + ' files. Upload it at https://chrome.google.com/webstore/devconsole');
        return;
    }
    if (command === 'capabilities' && args.positionals.length <= 2 && output === undefined) {
        console.log(JSON.stringify(await capability_index(path), null, 2));
        return;
    }
    if (command === 'diff' && args.positionals.length === 3 && output === undefined) {
        const before = JSON.parse(await readFile(path, 'utf8'));
        const after = JSON.parse(await readFile(args.positionals[2], 'utf8'));
        console.log(JSON.stringify(diff_reports(before, after), null, 2));
        return;
    }
    if (command === 'init' && Object.hasOwn(STARTERS, path) && args.positionals.length === 3 && output === undefined) {
        await init_starter(path, args.positionals[2]);
        console.log(args.positionals[2]);
        return;
    }
    if (!path || args.positionals.length !== 2 || !(
        (command === 'check' && output === undefined) || command === 'report' || (['build', 'dev', 'pack', 'review'].includes(command) && output)
    )) {
        throw new Error('Usage: node tools/moss.js init <page-toast|selection-collector> <dir> | check <file> | report <file> [--out <json>] | review <file> --out <dir> [--previous <report>] [--evidence <json>] | bridge [--port <number>] [--new-code] | capabilities [query] | diff <before.json> <after.json> | <build|dev|pack> <file> --out <path> | store --out <new zip> [--key <public key>]');
    }
    try {
        if (command === 'review') {
            const result = await export_input(path, new Map());
            const previous = args.values.previous ? JSON.parse(await readFile(args.values.previous, 'utf8')) : null;
            const evidence = args.values.evidence ? JSON.parse(await readFile(args.values.evidence, 'utf8')) : {};
            await review_package(result, output, previous, evidence);
            console.log(output);
        } else if (command === 'dev') {
            await watch_script(path, output);
        } else if (command === 'build') {
            await build_script(path, output, new Map());
            console.log(output);
        } else if (command === 'pack') {
            const result = await export_input(path, new Map());
            const files = result.files.sort(function (a, b) {
                return a.path < b.path ? -1 : Number(a.path > b.path);
            });
            await writeFile(output, zip(files, new Date(1980, 0, 1)), { flag: 'wx' });
            console.log(output);
        } else if (command === 'report') {
            const result = await export_input(path, new Map());
            const report = JSON.stringify(build_report(result), null, 2) + '\n';
            if (output) {
                await writeFile(output, report, { flag: 'wx' });
            } else {
                process.stdout.write(report);
            }
        } else if (extname(path) === '.json') {
            const result = await export_input(path, new Map());
            print_check(path, result.manifest.name, json, []);
        } else {
            const checked = await check_script(path, file_sources(path, new Map()));
            print_check(path, parse_meta(checked.script.code).meta.name, json, checked.warnings);
        }
    } catch (error) {
        if (json) {
            const diagnostics = [];
            for (const entry of error.diagnostics || [{ code: error.code || 'CHECK_FAILED', message: error.message, fix: error.fix }]) {
                diagnostics.push(Object.assign({ path: path }, entry));
            }
            console.log(JSON.stringify({ ok: false, diagnostics: diagnostics }));
            process.exitCode = 1;
            return;
        }
        throw new Error(`${path}: ${error.message}`);
    }
}

/*
 * print_check(path, name, json, warnings) -> display a successful check and its warnings
 */
function print_check(path, name, json, warnings) {
    if (json) {
        console.log(JSON.stringify({ ok: true, path: path, name: name, diagnostics: [], warnings: warnings }));
    } else {
        console.log(`${path}: ${name}`);
        for (const warning of warnings) {
            console.warn(`${path}: ${warning}`);
        }
    }
}

try {
    await main();
} catch (error) {
    console.error(error.message);
    process.exitCode = 1;
}
