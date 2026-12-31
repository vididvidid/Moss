'use strict';

import { audit_package } from './moss-audit.js';

/*
 * ordered_entries(entries) -> { name, reason } rows sorted by name and reason
 */
function ordered_entries(entries) {
    return entries.sort(function (a, b) {
        const x = JSON.stringify([a.name, a.scope, a.reason]);
        const y = JSON.stringify([b.name, b.scope, b.reason]);
        return x < y ? -1 : Number(x > y);
    });
}

/*
 * build_report(result) -> deterministic file, module, and permission inventory
 */
export function build_report(result) {
    const files = [];
    const modules = Array.from(result.modules || []);
    const reasons = new Map(result.access);
    const plan = result.plan;
    if (plan) {
        const features = new Map();
        for (const entry of plan.features) {
            features.set(entry.name + ' feature', entry.reason);
        }
        for (const permission of plan.permissions.concat(plan.host_permissions)) {
            const source = features.get(permission.reason);
            reasons.set(permission.name, source ? permission.reason + ' — ' + source : permission.reason);
        }
        for (const module of plan.modules) {
            modules.push(module.name);
        }
    }
    for (const file of result.files) {
        files.push(file.path);
    }
    const permissions = [];
    const hosts = [];
    const fields = {
        permissions: permissions,
        optional_permissions: permissions,
        host_permissions: hosts,
        optional_host_permissions: hosts,
    };
    for (const [field, list] of Object.entries(fields)) {
        for (const name of result.manifest[field] || []) {
            list.push({ name: name, scope: field.startsWith('optional_') ? 'optional' : 'required', reason: reasons.get(name) || 'manifest.' + field });
        }
    }
    const matches = new Set();
    for (const entry of result.manifest.content_scripts || []) {
        for (const pattern of entry.matches) {
            matches.add(pattern);
        }
    }
    for (const pattern of matches) {
        hosts.push({ name: pattern, scope: 'content-script', reason: plan ? 'script match rules' : 'manifest.content_scripts.matches' });
    }
    const external = result.manifest.externally_connectable || {};
    for (const pattern of external.matches || []) {
        hosts.push({ name: pattern, scope: 'external', reason: 'Incoming website messages' });
    }
    if (result.native_host) {
        permissions.push({ name: result.native_host, scope: 'native-host', reason: 'Native companion' });
    }
    return { version: 1, findings: audit_package(result), files: files.sort(), modules: modules.sort(), permissions: ordered_entries(permissions), hosts: ordered_entries(hosts) };
}

/*
 * diff_reports(before, after) -> file, module, and access changes
 */
export function diff_reports(before, after) {
    if (!before || !after || before.version !== 1 || after.version !== 1) {
        throw new Error('Expected two version 1 Moss build reports.');
    }
    const changes = {};
    for (const key of ['files', 'modules', 'permissions', 'hosts']) {
        if (!Array.isArray(before[key]) || !Array.isArray(after[key])) {
            throw new Error(`Invalid build report field: ${key}`);
        }
        const original = new Map();
        const updated = new Map();
        for (const value of before[key]) {
            original.set(JSON.stringify(value), value);
        }
        for (const value of after[key]) {
            updated.set(JSON.stringify(value), value);
        }
        const added = [];
        const removed = [];
        for (const [id, value] of updated) {
            if (!original.has(id)) {
                added.push(value);
            }
        }
        for (const [id, value] of original) {
            if (!updated.has(id)) {
                removed.push(value);
            }
        }
        if (added.length > 0 || removed.length > 0) {
            changes[key] = { added: added, removed: removed };
        }
    }
    return changes;
}
