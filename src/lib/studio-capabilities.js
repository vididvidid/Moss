'use strict';

import { append_entry, collection_items, merge_collection } from './studio-collection.js';
import { parse_web_origins, web_request } from './studio-web.js';
import { hide_on_page, read_page } from './studio-page.js';

export const CAPABILITIES = {
    collection: { label: 'Local collection', detail: 'Store and retrieve up to 100 text entries on this device.', permission: 'storage' },
    download: { label: 'Download text', detail: 'Ask for Downloads access when the user chooses Allow downloads.', permission: 'downloads (optional)' },
    html: { label: 'Read an HTML title', detail: 'Parse text locally in an offscreen document.', permission: 'offscreen' },
    page: { label: 'Use the current page', detail: 'Read or hide parts of the tab you are on, only when you run an action from the toolbar, menu or shortcut.', permission: 'activeTab, scripting' },
    web: { label: 'Get from the web', detail: 'Fetch text from the sites you list, without cookies.' },
    native: { label: 'Native companion', detail: 'Connect to one installed native host.', permission: 'nativeMessaging', advanced: true },
    external: { label: 'Website messages', detail: 'Allow one HTTPS origin to invoke a selected action.', advanced: true },
    image_rule: { label: 'Block one image URL', detail: 'Add an exact browser request rule for the chosen image.', permission: 'declarativeNetRequest' },
};

const METHOD_CAPABILITY = {
    entries: 'collection', append: 'collection', clear: 'collection',
    download: 'download', title: 'html', native: 'native', page: 'page', hide: 'page', web: 'web',
};

/*
 * needed_capabilities(codes) -> capability IDs for the studio.* methods these action bodies call
 */
export function needed_capabilities(codes) {
    const found = new Set();
    for (const code of codes) {
        for (const match of String(code).matchAll(/\bstudio\s*\.\s*([a-z]+)/g)) {
            if (Object.hasOwn(METHOD_CAPABILITY, match[1])) {
                found.add(METHOD_CAPABILITY[match[1]]);
            }
        }
    }
    return [...found];
}

/*
 * validate_capabilities(spec) -> a list of capability IDs and validated rule metadata
 */
export function validate_capabilities(spec) {
    const ids = spec.capabilities === undefined ? [] : spec.capabilities;
    if (!Array.isArray(ids) || new Set(ids).size !== ids.length) {
        throw new Error('capabilities: choose distinct capabilities.');
    }
    for (const id of ids) {
        if (typeof id !== 'string' || !Object.hasOwn(CAPABILITIES, id)) {
            throw new Error('capabilities: unknown capability.');
        }
    }
    if (spec.kind === 'recorder' && ids.length) {
        throw new Error('The click recorder has its own local recording storage.');
    }
    if (ids.includes('native') && (typeof spec.native_host !== 'string' || !/^[a-z0-9_]+(?:\.[a-z0-9_]+)+$/.test(spec.native_host) || spec.native_host.length > 160)) {
        throw new Error('Native host: enter the exact registered name, such as org.example.companion.');
    }
    if (ids.includes('web')) {
        parse_web_origins(spec.web_origins);
    }
    if (ids.includes('page')) {
        let reachable = false;
        for (const place of ['popup', 'menu', 'shortcut', 'toolbar']) {
            reachable = reachable || spec.places.includes(place);
        }
        if (!reachable) {
            throw new Error('Use the current page: add Toolbar popup, Toolbar click, Right-click menu or Keyboard shortcut. Chrome shares the page only after one of those.');
        }
    }
    if (ids.includes('external')) {
        let site;
        try {
            site = new URL(spec.external_origin);
        } catch (error) {
            throw new Error('Website origin: enter one HTTPS origin.');
        }
        if (site.protocol !== 'https:' || site.origin !== spec.external_origin) {
            throw new Error('Website origin: enter only one HTTPS origin without a path or trailing slash.');
        }
    }
    if (ids.includes('image_rule')) {
        let url;
        try {
            url = new URL(spec.image_url);
        } catch (error) {
            throw new Error('Image URL: enter a complete HTTP or HTTPS URL.');
        }
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.hash ||
            url.href.length > 500) {
            throw new Error('Image URL: use HTTP or HTTPS without a password or fragment, up to 500 characters.');
        }
    }
    return ids;
}

/*
 * capability_client(request) -> methods available to an installed or preview action
 */
export function capability_client(request) {
    return Object.freeze({
        entries: function () { return request('entries'); },
        append: function (text) { return request('append', text); },
        clear: function () { return request('clear'); },
        download: function (text) { return request('download', text); },
        native: function (text) { return request('native', text); },
        title: function (html) { return request('title', html); },
        page: function (part) { return request('page', part); },
        hide: function (selector) { return request('hide', selector); },
        web: function (url) { return request('web', url); },
    });
}

/*
 * capability_worker(enabled, native_host, extras) -> bounded worker operations for installed actions
 */
function capability_worker(enabled, native_host, extras) {
    let pending = Promise.resolve();
    const collection = new Set(['entries', 'append', 'clear', 'items', 'remove', 'preview_restore', 'restore']);

    /*
     * request(method, value) -> operate on the enabled browser capability
     */
    async function request(method, value, operation) {
        if (Object.hasOwn(extras, method)) {
            return extras[method](value);
        }
        if (collection.has(method) && enabled.includes('collection')) {
            const data = await chrome.storage.local.get(['studio_entries', 'studio_operations', 'studio_items']);
            const stored = data.studio_entries || [];
            const operations = data.studio_operations || [];
            const items = collection_items(stored, data.studio_items);
            if (method === 'items') {
                return items;
            }
            if (method === 'entries') {
                const texts = [];
                for (const item of items) {
                    texts.push(item.text);
                }
                return texts;
            }
            for (const receipt of operations) {
                if (receipt.id === operation) {
                    return receipt.result;
                }
            }
            if (method === 'preview_restore') {
                const preview = merge_collection(items, value);
                return { added: preview.added, skipped: preview.skipped };
            }
            if (method === 'clear' && value !== JSON.stringify(items)) {
                throw new Error('Review the current selections before clearing them.');
            }
            const entries = method === 'restore' ? merge_collection(items, value).next :
                (method === 'append' ? append_entry(items, value) : []);
            if (method === 'remove') {
                for (const item of items) {
                    if (item.id !== value) {
                        entries.push(item);
                    }
                }
            }
            if (method === 'append') {
                entries[0] = { id: operation, text: value };
            }
            const result = method === 'clear' ? true : entries.length;
            const receipts = [{ id: operation, result }, ...operations].slice(0, 100);
            const texts = [];
            for (const item of entries) {
                texts.push(item.text);
            }
            await chrome.storage.local.set({ studio_entries: texts, studio_items: entries, studio_operations: receipts });
            return result;
        }
        if (method === 'download' && enabled.includes('download')) {
            if (typeof value !== 'string' || value.length > 100000) {
                throw new Error('Download text must contain at most 100,000 characters.');
            }
            if (!await chrome.permissions.contains({ permissions: ['downloads'] })) {
                throw new Error('Open an extension view and choose Allow downloads.');
            }
            await chrome.downloads.download({
                url: 'data:text/plain;charset=utf-8,' + encodeURIComponent(value.toWellFormed()),
                filename: 'moss-result.txt', saveAs: true,
            });
            return true;
        }
        if (method === 'native' && enabled.includes('native')) {
            if (typeof value !== 'string' || value.length > 4000) {
                throw new Error('Native companion input must contain at most 4,000 characters.');
            }
            try {
                return await chrome.runtime.sendNativeMessage(native_host, { text: value });
            } catch (error) {
                throw new Error('Native companion ' + native_host + ' could not respond. Check its installation and allowed extension ID. ' + error.message);
            }
        }
        if (method === 'title' && enabled.includes('html')) {
            if (typeof value !== 'string' || value.length > 100000) {
                throw new Error('HTML must contain at most 100,000 characters.');
            }
            if (!await chrome.offscreen.hasDocument()) {
                await chrome.offscreen.createDocument({
                    url: 'parser.html', reasons: ['DOM_PARSER'], justification: 'Extract a title from local input text.',
                });
            }
            try {
                const response = await chrome.runtime.sendMessage({ target: 'studio-parser', text: value });
                if (!response || typeof response.title !== 'string') {
                    throw new Error('The parser did not respond.');
                }
                return response.title;
            } finally {
                if (await chrome.offscreen.hasDocument()) {
                    await chrome.offscreen.closeDocument();
                }
            }
        }
        throw new Error('Enable the capability for ' + method + ' in Studio.');
    }

    return function (method, value, operation = crypto.randomUUID()) {
        const next = pending.then(function () { return request(method, value, operation); });
        pending = next.catch(function () {});
        return next;
    };
}

/*
 * studio_parser() -> read text in an inert document inside the packaged offscreen page
 */
function studio_parser() {
    chrome.runtime.onMessage.addListener(function (message, sender, reply) {
        if (sender.id === chrome.runtime.id && sender.url === chrome.runtime.getURL('worker.js') &&
            message && message.target === 'studio-parser' && typeof message.text === 'string' && message.text.length <= 100000) {
            const source = new DOMParser().parseFromString(message.text, 'text/html');
            reply({ title: source.title });
        }
    });
}

/*
 * allow_download(root) -> install a user-gesture entry point for optional permission
 */
export function allow_download(root) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Allow downloads';
    const status = document.createElement('output');
    status.setAttribute('aria-live', 'polite');
    button.addEventListener('click', async function () {
        try {
            const granted = await chrome.permissions.request({ permissions: ['downloads'] });
            status.textContent = granted ? 'Downloads allowed.' : 'Download access declined.';
        } catch (error) {
            status.textContent = error.message;
        }
    });
    root.append(button, status);
}

/*
 * package_capabilities(spec, manifest, access, add) -> emit capability-specific assets and code
 */
export function package_capabilities(spec, manifest, access, add) {
    const enabled = spec.capabilities;
    const api = enabled.includes('collection') || enabled.includes('download') || enabled.includes('html') || enabled.includes('native') ||
        enabled.includes('page') || enabled.includes('web');
    const extras = [];
    let extra_code = '';
    if (enabled.includes('page')) {
        access.set('activeTab', CAPABILITIES.page.detail);
        access.set('scripting', 'Read or hide parts of that page.');
        extra_code += read_page.toString() + '\n' + hide_on_page.toString() + '\n';
        extras.push('page: read_page', 'hide: hide_on_page');
    }
    if (enabled.includes('web')) {
        const origins = parse_web_origins(spec.web_origins);
        manifest.host_permissions = [];
        for (const origin of origins) {
            const site = new URL(origin);
            manifest.host_permissions.push(site.protocol + '//' + site.hostname + '/*');
        }
        extra_code += web_request.toString() + '\n';
        extras.push('web: function (url) { return web_request(' + JSON.stringify(origins) + ', url); }');
    }
    if (enabled.includes('native')) {
        access.set('nativeMessaging', CAPABILITIES.native.detail + ' ' + spec.native_host);
    }
    if (enabled.includes('collection')) {
        access.set('storage', CAPABILITIES.collection.detail);
    }
    if (enabled.includes('download')) {
        manifest.optional_permissions = ['downloads'];
    }
    if (enabled.includes('html')) {
        access.set('offscreen', CAPABILITIES.html.detail);
        add('parser.html', '<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\'"><title>Moss parser</title><script src="parser.js"></script></html>');
        add('parser.js', "'use strict';\n(" + studio_parser.toString() + ')();\n');
    }
    if (enabled.includes('image_rule')) {
        access.set('declarativeNetRequest', CAPABILITIES.image_rule.detail + ' ' + new URL(spec.image_url).href);
        const exact = new URL(spec.image_url).href.replace(/[.*+?^\${}()|[\]\\]/g, '\\$&');
        add('rules.json', JSON.stringify([{
            id: 1, priority: 1, action: { type: 'block' },
            condition: { regexFilter: '^' + exact + '$', resourceTypes: ['image'] },
        }], null, 4) + '\n');
        manifest.declarative_net_request = { rule_resources: [{ id: 'studio_image_rule', enabled: true, path: 'rules.json' }] };
    }
    if (!api) {
        return { worker: '', client: '' };
    }
    const common = 'const studio = (' + capability_client.toString() + ')(studio_request);\n';
    const collection_code = enabled.includes('collection') ? append_entry.toString() + '\n' + collection_items.toString() + '\n' + merge_collection.toString() + '\n' : '';
    const worker = collection_code + extra_code + 'const studio_request = (' + capability_worker.toString() + ')(' + JSON.stringify(enabled) + ', ' + JSON.stringify(spec.native_host || '') + ', {' + extras.join(', ') + '});\n' + common +
        'chrome.runtime.onMessage.addListener(function (message, sender, respond) {\n' +
        '    if (!message || message.target !== "studio-capability" || sender.id !== chrome.runtime.id ||\n' +
        '        typeof sender.url !== "string" || !["popup", "options", "panel", "newtab"].includes(sender.url.slice(chrome.runtime.getURL("").length, -5)) ||\n' +
        '        !sender.url.startsWith(chrome.runtime.getURL("")) || !sender.url.endsWith(".html")) { return false; }\n' +
        '    studio_request(message.method, message.value, message.operation).then(function (value) { respond({ value }); },\n' +
        '        function (error) { respond({ error: error.message }); });\n    return true;\n});\n';
    const client = 'async function studio_request(method, value) {\n' +
        '    if (method === "clear") {\n' +
        '        const items = await studio_request("items");\n' +
        '        if (!confirm("Clear " + items.length + " saved selections from this extension?")) { throw new Error("Clear cancelled."); }\n' +
        '        value = JSON.stringify(items);\n    }\n' +
        '    const request = { target: "studio-capability", method, value, operation: crypto.randomUUID() };\n' +
        '    let reply;\n    try { reply = await chrome.runtime.sendMessage(request); } catch (error) { reply = await chrome.runtime.sendMessage(request); }\n' +
        '    if (!reply || reply.error) { throw new Error(reply ? reply.error : "Studio capability unavailable."); }\n' +
        '    return reply.value;\n}\n' + common;
    return { worker, client };
}

/*
 * external_listener(origin, action) -> install the opt-in handler for an exact web origin
 */
export function external_listener(origin, action) {
    const code = function (trusted_origin, action_id) {
        chrome.runtime.onMessageExternal.addListener(function (message, sender, respond) {
            if (sender.origin !== trusted_origin || sender.id || !message || message.type !== 'moss-studio-action' ||
                typeof message.text !== 'string' || message.text.length > 4000) {
                return false;
            }
            dispatch_action(action_id, { text: message.text }).then(function (value) {
                respond({ ok: true, value });
            }, function () {
                respond({ ok: false, error: 'The configured action failed.' });
            });
            return true;
        });
    };
    return '(' + code.toString() + ')(' + JSON.stringify(origin) + ', ' + JSON.stringify(action) + ');\n';
}
