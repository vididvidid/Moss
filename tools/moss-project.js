'use strict';

import { readFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';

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
