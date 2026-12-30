'use strict';

/*
 * ordered_entries(entries) -> { name, reason } rows sorted by name and reason
 */
function ordered_entries(entries) {
    return entries.sort(function (a, b) {
        const x = JSON.stringify([a.name, a.reason]);
        const y = JSON.stringify([b.name, b.reason]);
        return x < y ? -1 : Number(x > y);
    });
}

/*
 * build_report(result) -> deterministic file, module, and permission inventory
 */
export function build_report(result) {
    const files = [];
    const modules = Array.from(result.modules || []);
    const reasons = new Map();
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
            list.push({ name: name, reason: reasons.get(name) || 'manifest.' + field });
        }
    }
    const matches = new Set();
    for (const entry of result.manifest.content_scripts || []) {
        for (const pattern of entry.matches) {
            matches.add(pattern);
        }
    }
    for (const pattern of matches) {
        hosts.push({ name: pattern, reason: plan ? 'script match rules' : 'manifest.content_scripts.matches' });
    }
    return { version: 1, files: files.sort(), modules: modules.sort(), permissions: ordered_entries(permissions), hosts: ordered_entries(hosts) };
}
