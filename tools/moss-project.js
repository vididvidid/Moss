'use strict';

import { readFile, realpath } from 'node:fs/promises';
import { dirname, extname, isAbsolute, posix, relative, resolve, sep } from 'node:path';
import { is_significant, tokenize } from '../src/lib/js_tokens.js';

/*
 * project_path(value) -> whether a path is a relative package file
 */
function project_path(value) {
    if (typeof value !== 'string' || /[\\:\u0000-\u001f]/.test(value)) {
        return false;
    }
    for (const part of value.split('/')) {
        if (!part || part === '.' || part === '..') {
            return false;
        }
    }
    return true;
}

/*
 * read_project(path) -> a validated version 1 project descriptor
 */
export async function read_project(path) {
    const spec = JSON.parse(await readFile(path, 'utf8'));
    if (!spec || spec.version !== 1) {
        throw new Error('version: supported project version is 1.');
    }
    if (!spec.manifest || typeof spec.manifest !== 'object' || Array.isArray(spec.manifest)) {
        throw new Error('manifest: provide an object with the MV3 manifest fields.');
    }
    if (spec.manifest.manifest_version !== 3 || !spec.manifest.name || !spec.manifest.version) {
        throw new Error('manifest: provide manifest_version 3, name, and version.');
    }
    if (!Array.isArray(spec.entries) || spec.entries.length === 0) {
        throw new Error('entries: provide a list of project files.');
    }
    const destinations = new Map([['manifest.json', 'manifest']]);
    const roles = new Set();
    for (let i = 0; i < spec.entries.length; i++) {
        const entry = spec.entries[i];
        const field = `entries[${i}]`;
        if (!entry || !['worker', 'popup', 'options', 'ui', 'asset'].includes(entry.role)) {
            throw new Error(`${field}.role: use worker, popup, options, ui, or asset.`);
        }
        if (['worker', 'popup', 'options'].includes(entry.role)) {
            if (roles.has(entry.role)) {
                throw new Error(`${field}.role: ${entry.role} already has an entry.`);
            }
            roles.add(entry.role);
        }
        if (!project_path(entry.source)) {
            throw new Error(`${field}.source: use a relative file inside the project.`);
        }
        if (!project_path(entry.output)) {
            throw new Error(`${field}.output: use a relative package file.`);
        }
        for (const [other, owner] of destinations) {
            if (entry.output === other || entry.output.startsWith(other + '/') || other.startsWith(entry.output + '/')) {
                throw new Error(`${field}.output: "${entry.output}" conflicts with ${owner} ("${other}").`);
            }
        }
        destinations.set(entry.output, field + '.output');
    }
    return { root: dirname(resolve(path)), manifest: spec.manifest, entries: spec.entries };
}

/*
 * project_contains(root, path) -> whether a resolved file belongs to the project
 */
export function project_contains(root, path) {
    const suffix = relative(root, path);
    return suffix !== '' && suffix !== '..' && !suffix.startsWith('..' + sep) && !isAbsolute(suffix);
}

/*
 * set_entry(manifest, group, field, output) -> assign a generated Chrome entry
 */
function set_entry(manifest, group, field, output) {
    if (manifest[group] !== undefined && (!manifest[group] || typeof manifest[group] !== 'object' || Array.isArray(manifest[group]))) {
        throw new Error(`manifest.${group}: expected an object.`);
    }
    const config = manifest[group] || {};
    if (config[field] !== undefined && config[field] !== output) {
        throw Object.assign(
            new Error(`manifest.${group}.${field}: "${config[field]}" conflicts with the ${group} entry output "${output}". Remove the manual field or use the same path.`),
            { code: 'MANIFEST_CONFLICT', fix: 'Remove the manual field or use the same path.' },
        );
    }
    config[field] = output;
    manifest[group] = config;
    return config;
}

/*
 * project_manifest(project) -> MV3 manifest with declared roles wired up
 */
export function project_manifest(project) {
    const manifest = structuredClone(project.manifest);
    for (const entry of project.entries) {
        if (entry.role === 'worker') {
            const worker = set_entry(manifest, 'background', 'service_worker', entry.output);
            if (worker.type !== undefined && worker.type !== 'module') {
                throw new Error('manifest.background.type: worker entries use type "module".');
            }
            worker.type = 'module';
        } else if (entry.role === 'popup') {
            set_entry(manifest, 'action', 'default_popup', entry.output);
        } else if (entry.role === 'options') {
            if (manifest.options_page !== undefined) {
                throw new Error('manifest.options_page: use options_ui with the options entry.');
            }
            const options = set_entry(manifest, 'options_ui', 'page', entry.output);
            if (options.open_in_tab === undefined) {
                options.open_in_tab = true;
            }
        }
    }
    return manifest;
}

/*
 * validate_references(manifest, files) -> check declared package paths
 */
export function validate_references(manifest, files) {
    const paths = new Set();
    for (const file of files) {
        paths.add(file.path);
    }
    const refs = [
        ['background.service_worker', manifest.background && manifest.background.service_worker],
        ['action.default_popup', manifest.action && manifest.action.default_popup],
        ['options_ui.page', manifest.options_ui && manifest.options_ui.page],
        ['options_page', manifest.options_page],
        ['side_panel.default_path', manifest.side_panel && manifest.side_panel.default_path],
        ['chrome_url_overrides.newtab', manifest.chrome_url_overrides && manifest.chrome_url_overrides.newtab],
    ];
    for (const rule of (manifest.declarative_net_request && manifest.declarative_net_request.rule_resources) || []) {
        refs.push(['declarative_net_request.rule_resources.path', rule.path]);
    }
    for (const script of manifest.content_scripts || []) {
        for (const path of (script.js || []).concat(script.css || [])) {
            refs.push(['content_scripts', path]);
        }
    }
    for (const [field, asset] of refs) {
        if (asset !== undefined && !paths.has(asset)) {
            throw new Error(`manifest.${field}: package file "${asset}" does not exist.`);
        }
    }
    for (const file of files) {
        const extension = extname(file.path).toLowerCase();
        if (extension === '.js' || extension === '.mjs') {
            if (!file.path.startsWith('source/')) {
                validate_imports(file, paths);
            }
        }
        if (extension !== '.html') {
            continue;
        }
        const html = file.content.toString('utf8').replace(/<!--[\s\S]*?-->/g, '');
        const tags = html.matchAll(/<(script|img|link)\b[^>]*?\s(?:src|href)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi);
        for (const tag of tags) {
            validate_reference(file.path, tag[2] || tag[3] || tag[4] || '', paths, tag[1].toLowerCase() === 'script');
        }
    }
}

/*
 * validate_reference(file, url, paths, executable) -> check one local or remote reference
 */
function validate_reference(file, url, paths, executable) {
    if (!url || url.startsWith('#')) {
        return;
    }
    if (/^(?:[a-z][\w+.-]*:|\/\/)/i.test(url)) {
        if (executable) {
            throw Object.assign(new Error(`${file}: remote executable input "${url}". Bundle it as a local project file.`), {
                code: 'REMOTE_EXECUTABLE', fix: 'Bundle the executable input as a local project file.',
            });
        }
        return;
    }
    const name = decodeURIComponent(url.split(/[?#]/)[0]);
    const asset = name.startsWith('/') ? posix.normalize(name.slice(1)) : posix.join(posix.dirname(file), name);
    if (!paths.has(asset)) {
        throw new Error(`${file}: referenced package file "${asset}" does not exist.`);
    }
}

/*
 * validate_imports(file, paths) -> check literal JavaScript module and worker imports
 */
function validate_imports(file, paths) {
    const tokens = [];
    for (const token of tokenize(file.content.toString('utf8'))) {
        if (is_significant(token)) {
            tokens.push(token);
        }
    }
    for (let i = 0; i + 1 < tokens.length; i++) {
        const text = tokens[i].text;
        const next = tokens[i + 1];
        if ((text === 'import' && next.text === '(') || (text === 'importScripts' && next.text === '(')) {
            for (let j = i + 2; j < tokens.length && tokens[j].type === 'string'; j += 2) {
                validate_reference(file.path, tokens[j].text.slice(1, -1), paths, true);
                if (!tokens[j + 1] || tokens[j + 1].text !== ',') {
                    break;
                }
            }
        } else if (text === 'import' && next.type === 'string') {
            validate_reference(file.path, next.text.slice(1, -1), paths, true);
        } else if (text === 'from' && next.type === 'string') {
            validate_reference(file.path, next.text.slice(1, -1), paths, true);
        }
    }
}

/*
 * export_project(project, compile_ui, track_input) -> local files and generated manifest
 */
export async function export_project(project, compile_ui, track_input) {
    const manifest = project_manifest(project);
    const root = await realpath(project.root);
    const files = [];
    const modules = new Set();
    for (const entry of project.entries) {
        const declared = resolve(root, entry.source);
        await track_input(declared);
        const path = await realpath(declared);
        if (!project_contains(root, path)) {
            throw new Error(`Source is outside the project: ${entry.source}`);
        }
        let content;
        if (entry.role === 'ui') {
            const bundle = await compile_ui(path);
            content = bundle.content;
            for (const module of bundle.modules) {
                modules.add(module.name);
            }
        } else {
            content = await readFile(path);
        }
        files.push({ path: entry.output, content: content });
    }
    validate_references(manifest, files);
    files.unshift({ path: 'manifest.json', content: JSON.stringify(manifest, null, 4) + '\n' });
    return { manifest: manifest, files: files, modules: Array.from(modules) };
}
