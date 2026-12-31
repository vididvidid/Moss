'use strict';

import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { build_report, diff_reports } from './moss-report.js';

/*
 * review_package(result, directory, previous) -> write local evidence for a candidate
 */
export async function review_package(result, directory, previous) {
    const report = build_report(result);
    const inventory = [];
    for (const file of result.files) {
        inventory.push({ path: file.path, sha256: createHash('sha256').update(file.content).digest('hex') });
    }
    const summary = {
        name: result.manifest.name,
        release: result.manifest.version,
        purpose: result.manifest.description || 'Unknown. Record the intended task.',
        access_changes: previous ? diff_reports(previous, report) : 'No previous report supplied.',
        data_flow: 'Unknown. Review inputs, destinations and any network requests.',
        retention: 'Unknown. Verify retention and deletion for each storage location.',
        custom_code: 'Human review required.',
        tests: 'Not run by this command.',
        findings: report.findings,
        inventory,
    };
    await mkdir(directory);
    for (const [name, data] of [['report.json', report], ['review.json', summary]]) {
        await writeFile(join(directory, name), JSON.stringify(data, null, 4) + '\n', { flag: 'wx' });
    }
}
