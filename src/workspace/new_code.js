'use strict';
/*
 * Starting code for an extension or a shared module that is written by hand.
 */
import { slugify } from '../lib/bundler.js';
import { render_moss, render_userscript } from '../lib/formats.js';
import { app } from './common.js';

/*
 * template(site) -> code of a new extension, from the "New code" settings
 */
export function template(site) {
    const s = app.settings;
    if (s['new.template'] && s['new.template'].trim() !== '') {
        return fill_template(s['new.template'], site);
    }
    const moss = s['new.format'] !== 'userscript';
    const lines = [
        ['name', 'New extension'], ['namespace', s['new.namespace']], ['version', '0.1.0'], ['description', 'What does it do?'],
    ];
    if (s['new.folder']) {
        lines.push(['folder', s['new.folder']]);
    }
    if (s['new.sandbox'] !== 'extension') {
        lines.push(['match', site ? `${site}/*` : 'https://example.com/*']);
    }
    if (s['new.sandbox'] !== 'isolated') {
        lines.push(['sandbox', s['new.sandbox']]);
    }
    if (s['new.run_at'] !== 'document-idle') {
        lines.push(['run-at', s['new.run_at']]);
    }
    if (!moss) {
        lines.push(['strict', '']); // a .moss script is strict already
    }
    let toast_alias = null;
    for (const use of s['new.uses']) {
        lines.push(['use', use]);
        const m = /^moss\/ui\/toast as (\w+)$/.exec(use);
        if (m !== null) {
            toast_alias = m[1];
        }
    }
    const entries = [];
    for (const line of lines) {
        entries.push({ key: line[0], value: line[1] });
    }
    const header = moss ? render_moss(entries) : render_userscript(entries);
    const body = toast_alias !== null ? `${toast_alias}('Hello from Moss 👋');\n` : 'console.log(\'Hello from Moss 👋\');\n';
    return `${header}\n\n${body}`;
}

/*
 * fill_template(text, site) -> the user's template with its placeholders filled
 */
export function fill_template(text, site) {
    const match = site ? `${site}/*` : 'https://example.com/*';
    const values = {
        NAME: 'New extension',
        URL: site || 'https://example.com',
        MATCH: match,
        DATE: new Date().toISOString().slice(0, 10),
        NAMESPACE: app.settings['new.namespace'],
    };
    return text.replace(/<\$(\w+)\$>/g, function (whole, key) {
        return values[key] !== undefined ? values[key] : whole;
    });
}

/*
 * module_template(name) -> code of a new module
 */
export function module_template(name) {
    const parts = name.split('/');
    const alias = slugify(parts[parts.length - 1]).replace(/-/g, '_');
    return `'use strict';
/*
 * ${name}
 * Use it from an extension with:  // @use ${name} as ${alias}
 * Modules see: module, exports, require, api (the calling code's GM functions).
 */

/*
 * hello(who) -> a greeting for who
 */
function hello(who) {
    return 'Hello, ' + who;
}

exports.hello = hello;
`;
}
