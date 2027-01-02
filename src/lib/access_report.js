'use strict';
/*
 * What an extension can reach, read from its finished manifest. Used by the export dialog and by
 * tools/moss-report.js, so that both always say the same.
 *
 * struct access_entry { name: string; scope: string; reason: string; }   scope is a key of SCOPES
 */
export const SCOPES = {
    'required': 'Asked when it is added',
    'optional': 'Asked later, when it is needed',
    'content-script': 'Runs on',
    'external': 'May send it messages',
    'native-host': 'Talks to a program on this computer',
};

/*
 * ordered(entries) -> the entries sorted by name, scope and reason
 */
function ordered(entries) {
    return entries.sort(function (a, b) {
        const x = JSON.stringify([a.name, a.scope, a.reason]);
        const y = JSON.stringify([b.name, b.scope, b.reason]);
        return x < y ? -1 : Number(x > y);
    });
}

/*
 * access_report(manifest, options) -> { permissions, hosts }, both lists of struct access_entry.
 * options: { reasons: Map(name -> why), runs_why: string, native_host: string }
 */
export function access_report(manifest, options = {}) {
    const reasons = options.reasons || new Map();
    const permissions = [];
    const hosts = [];
    const fields = { permissions, optional_permissions: permissions, host_permissions: hosts, optional_host_permissions: hosts };
    for (const [field, list] of Object.entries(fields)) {
        for (const name of manifest[field] || []) {
            list.push({ name, scope: field.startsWith('optional_') ? 'optional' : 'required', reason: reasons.get(name) || 'manifest.' + field });
        }
    }
    const matches = new Set();
    for (const entry of manifest.content_scripts || []) {
        for (const pattern of entry.matches) {
            matches.add(pattern);
        }
    }
    for (const pattern of matches) {
        hosts.push({ name: pattern, scope: 'content-script', reason: options.runs_why || 'manifest.content_scripts.matches' });
    }
    for (const pattern of (manifest.externally_connectable || {}).matches || []) {
        hosts.push({ name: pattern, scope: 'external', reason: 'Incoming website messages' });
    }
    if (options.native_host) {
        permissions.push({ name: options.native_host, scope: 'native-host', reason: 'Native companion' });
    }
    return { permissions: ordered(permissions), hosts: ordered(hosts) };
}
