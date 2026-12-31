'use strict';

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
 * validate_project(spec) -> a validated version 1 project descriptor
 */
export function validate_project(spec) {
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
    return spec;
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
 * release_version(value, previous) -> validate a Chrome version and optional predecessor
 */
export function release_version(value, previous) {
    if (typeof value !== 'string' || !/^(0|[1-9][0-9]{0,4})(\.(0|[1-9][0-9]{0,4})){0,3}$/.test(value)) {
        throw new Error('Use one to four version numbers without leading zeros.');
    }
    const parts = value.split('.');
    let positive = false;
    for (const part of parts) {
        if (Number(part) > 65535) {
            throw new Error('Each version number must be at most 65535.');
        }
        positive = positive || Number(part) > 0;
    }
    if (!positive) {
        throw new Error('The release version must be greater than zero.');
    }
    if (previous !== undefined) {
        const earlier = release_version(previous).split('.');
        for (let i = 0; i < 4; i++) {
            const difference = Number(parts[i] || 0) - Number(earlier[i] || 0);
            if (difference > 0) {
                return value;
            }
            if (difference < 0) {
                break;
            }
        }
        throw new Error('Use a version higher than the previous release.');
    }
    return value;
}
