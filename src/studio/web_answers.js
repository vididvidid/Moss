'use strict';

import { hide_on_page, read_page } from '../lib/studio-page.js';
import { parse_web_origins, web_request } from '../lib/studio-web.js';

/*
 * answer_request(port, request, spec, tab_id) -> do what a sandboxed action asked for: fetch from
 * the project's sites, or read or change the website tab the user picked
 */
export async function answer_request(port, request, spec, tab_id = 0) {
    let ok = true;
    let value;
    try {
        if (request.method === 'web' && spec.capabilities.includes('web')) {
            value = await web_request(parse_web_origins(spec.web_origins), request.value);
        } else if (['page', 'hide'].includes(request.method) && spec.capabilities.includes('page')) {
            if (!tab_id) {
                throw new Error('Open a website in another tab first.');
            }
            value = await (request.method === 'page' ? read_page : hide_on_page)(request.value, tab_id);
        } else {
            throw new Error('That request is not available here.');
        }
    } catch (error) {
        ok = false;
        value = error.message;
    }
    port.postMessage({ id: request.id, ok, value });
}
