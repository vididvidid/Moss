'use strict';

import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { build_report, diff_reports } from './moss-report.js';

/*
 * new_access(changes) -> the names of access that was not there before, wider scopes included
 */
export function new_access(changes) {
    const names = [];
    for (const key of ['permissions', 'hosts']) {
        for (const entry of (changes[key] || { added: [] }).added) {
            names.push(entry.name + ' (' + entry.scope + ')');
        }
    }
    return names;
}

/*
 * review_package(result, directory, previous, evidence = {}) -> write local evidence for a candidate
 */
export async function review_package(result, directory, previous, evidence = {}) {
    const report = build_report(result);
    const changes = previous ? diff_reports(previous, report) : null;
    const wider = changes === null ? [] : new_access(changes);
    const inventory = [];
    for (const file of result.files) {
        inventory.push({ path: file.path, sha256: createHash('sha256').update(file.content).digest('hex') });
    }
    const summary = {
        name: result.manifest.name,
        release: result.manifest.version,
        purpose: evidence.purpose || result.manifest.description || 'Unknown. Record the intended task.',
        evidence_source: 'Author declarations and static package inspection',
        access_changes: changes === null ? 'No previous report supplied.' : changes,
        new_access: wider,
        decision: wider.length > 0 || changes === null ? 'Open. This access needs a decision of its own. An earlier approval does not cover it.' : 'No new access. The code still needs review.',
        data_flow: evidence.data_flow || 'Unknown. Review inputs, destinations and any network requests.',
        retention: evidence.retention || 'Unknown. Verify retention for each storage location.',
        deletion: evidence.deletion || 'Unknown. Verify the available removal procedure.',
        custom_code: 'Human review required.',
        tests: evidence.tests || 'Not run by this command.',
        findings: report.findings,
        inventory,
    };
    await mkdir(directory);
    for (const [name, data] of [['report.json', report], ['review.json', summary]]) {
        await writeFile(join(directory, name), JSON.stringify(data, null, 4) + '\n', { flag: 'wx' });
    }
}
