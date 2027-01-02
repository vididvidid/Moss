'use strict';

import { access_report } from '../src/lib/access_report.js';
import { audit_package } from './moss-audit.js';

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
    const access = access_report(result.manifest, { reasons, runs_why: plan ? 'script match rules' : '', native_host: result.native_host });
    return { version: 1, findings: audit_package(result), files: files.sort(), modules: modules.sort(), permissions: access.permissions, hosts: access.hosts };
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
