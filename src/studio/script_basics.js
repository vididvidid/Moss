'use strict';
/*
 * Studio's Basics tab: the parts of a code extension that need no code. Each change is
 * written into the header, so the code stays the only source of truth.
 */
import { set_header_values } from '../lib/formats.js';
import { parse_meta } from '../lib/meta.js';
import { plain_access } from '../lib/plain_access.js';
import { plain_site, site_pattern } from '../lib/site_rules.js';
import { plan } from '../lib/bundler.js';
import { $, app, current, h, mode_of, sources } from '../workspace/common.js';
import { install_icon } from './icon_ui.js';
import { replace_code } from './script.js';

let show_icon = null;

/*
 * show(id, value) — fill a field unless the person is typing in it
 */
function show(id, value) {
    if (document.activeElement !== $(id)) {
        $(id).value = value;
    }
}

/*
 * change(key, values) — write one header key and report a problem beside the form
 */
function change(key, values) {
    $('basics-error').textContent = '';
    try {
        replace_code(set_header_values($('code').value, key, values));
    } catch (error) {
        $('basics-error').textContent = error.message;
    }
}

/*
 * change_sites() — accept plain website names, one per line
 */
function change_sites() {
    const patterns = [];
    $('basics-error').textContent = '';
    try {
        for (const line of $('basic-sites').value.split('\n')) {
            if (line.trim()) {
                patterns.push(site_pattern(line));
            }
        }
    } catch (error) {
        $('basics-error').textContent = error.message;
        return;
    }
    change('match', patterns);
}

/*
 * render_basics() — show the current header as a form, plus the access it asks for
 */
export async function render_basics() {
    const s = current();
    if (s === null) {
        return;
    }
    const code = $('code').value;
    const meta = parse_meta(code).meta;
    show_icon(s.id, meta.icon);
    show('basic-name', meta.name);
    show('basic-description', meta.description);
    show('basic-version', meta.version);
    const sites = [];
    for (const pattern of meta.match) {
        sites.push(plain_site(pattern));
    }
    show('basic-sites', sites.join('\n'));
    const background = mode_of(s, meta) === 'extension';
    $('basic-sites-row').hidden = background;
    $('basic-background').hidden = !background;
    $('basic-include').hidden = background || meta.include.length === 0;
    const p = await plan(Object.assign({}, s, { code: code }), { sources: sources(), settings: app.settings });
    const rows = [];
    for (const text of plain_access(p)) {
        rows.push(h('li', null, text));
    }
    $('basic-access').replaceChildren(...(rows.length ? rows : [h('li', null, 'Nothing beyond the websites above.')]));
}

/*
 * wire_basics() — connect the form
 */
export function wire_basics() {
    show_icon = install_icon($('icon-field'));
    $('basic-name').addEventListener('change', function (event) {
        if (event.target.value.trim()) {
            change('name', [event.target.value]);
        } else {
            $('basics-error').textContent = 'Give the extension a name.';
        }
    });
    $('basic-description').addEventListener('change', function (event) {
        change('description', event.target.value.trim() ? [event.target.value] : []);
    });
    $('basic-version').addEventListener('change', function (event) {
        change('version', event.target.value.trim() ? [event.target.value] : []);
    });
    $('basic-sites').addEventListener('change', change_sites);
}
