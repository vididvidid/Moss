'use strict';

import { readFile } from 'node:fs/promises';
import { BUILTIN_MODULES, FEATURES } from '../src/shared/features.js';

/*
 * capability_index(query) -> local feature, module, and recipe references
 */
export async function capability_index(query) {
    const data = await readFile(new URL('../examples/recipes/index.json', import.meta.url), 'utf8');
    const entries = JSON.parse(data);
    for (const [id, feature] of Object.entries(FEATURES)) {
        entries.push({
            id: id,
            name: feature.label,
            api: feature.api,
            required_permissions: feature.permissions || [],
            source: 'src/shared/features.js',
        });
    }
    for (const [id, source] of Object.entries(BUILTIN_MODULES)) {
        const entry = { id: id, name: id, source: source };
        if (id === 'moss/ui/toast') {
            entry.input = 'examples/page-toast/page-toast.moss';
        } else if (/^moss\/ui\/(button|panel|modal|form)$/.test(id)) {
            entry.input = 'examples/ui-preview/preview.moss';
        } else {
            entry.example = 'Coverage not recorded in this index.';
        }
        entries.push(entry);
    }
    const results = [];
    const needle = (query || '').toLowerCase();
    for (const entry of entries) {
        if (JSON.stringify(entry).toLowerCase().includes(needle)) {
            results.push(entry);
        }
    }
    return results;
}
