'use strict';

import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { compile_studio } from '../src/lib/studio.js';
import { build_report } from './moss-report.js';

/*
 * inspect_studio(source) -> static access inventory for a Studio data file
 */
export function inspect_studio(source) {
    return build_report(compile_studio(source));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const source = JSON.parse(new TextDecoder().decode(await readFile(process.argv[2])));
    console.log(JSON.stringify(inspect_studio(source), null, 2));
}
