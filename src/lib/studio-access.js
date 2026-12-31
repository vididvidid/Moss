'use strict';

import { CAPABILITIES } from './studio-capabilities.js';
import { parse_web_origins } from './studio-web.js';

/*
 * access_items(spec, built) -> plain sentences for everything an extension can reach
 */
export function access_items(spec, built) {
    const items = [...built.access.values()];
    if (built.manifest.externally_connectable) {
        items.push('Accept messages from ' + spec.external_origin);
    }
    if (built.manifest.optional_permissions) {
        items.push(CAPABILITIES.download.detail);
    }
    if (spec.capabilities.includes('web')) {
        items.push('Fetch text from ' + parse_web_origins(spec.web_origins).join(', ') + '.');
    }
    if (spec.places.includes('page')) {
        items.push('Show the on-page panel on ' + spec.scope);
        if (spec.automation && spec.automation.companion) {
            const companion = new URL(spec.automation.companion);
            items.push('Access ' + companion.protocol + '//' + companion.hostname + ' for the companion.');
            items.push('Run the companion recording only on ' + companion.href + '.');
            items.push(spec.automation.note ? 'Share this note with the companion action: ' + spec.automation.note :
                'The companion action receives an empty note.');
        }
    }
    if (!items.length) {
        items.push('No site or browser permissions needed.');
    }
    return items;
}
