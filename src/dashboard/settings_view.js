'use strict';
/*
 * Settings, drawn from the SETTINGS table and grouped by SETTINGS_PAGES.
 */
import { parse_meta } from '../lib/meta.js';
import { load_update } from '../lib/moss_update.js';
import { bring_back, list_copies } from '../lib/safety_copy.js';
import { resolve_settings, SETTINGS, SETTINGS_PAGES } from '../lib/settings.js';
import * as store from '../lib/store.js';
import { $, app, apply_appearance, h, hooks, schema_input, toast, value_or } from '../workspace/common.js';
import { download_diagnostics, export_backup, export_scripts_zip, open_backup_picker } from './backup.js';
import { render_improve } from './improve.js';
import { install_split } from './split.js';

let view = null;

/*
 * save_setting(key, value) — store one global setting
 */
export async function save_setting(key, value) {
    app.settings = Object.assign({}, app.settings);
    app.settings[key] = value;
    await store.save_settings(app.settings);
    apply_appearance();
    toast('Setting saved');
    void render_improve();
}

/*
 * render_trash() — the Trash section: restore or delete scripts for good
 */
async function render_trash() {
    const trash = await store.load_trash();
    const ids = Object.keys(trash);
    ids.sort(function (a, b) {
        return trash[b].deleted_at - trash[a].deleted_at;
    });
    const rows = [];
    for (const id of ids) {
        const item = trash[id];
        rows.push(h('div', { class: 'row' },
            h('span', { class: 'spacer' }, parse_meta(item.script.code).meta.name || '(unnamed)'),
            h('span', { class: 'hint' }, new Date(item.deleted_at).toLocaleString()),
            h('button', {
                class: 'btn',
                on_click: async function () {
                    const s = await store.restore_script(id);
                    if (s !== null) {
                        app.scripts[id] = s;
                        hooks.changed();
                        toast('Restored');
                    }
                    render_trash();
                },
            }, 'Restore'),
            h('button', {
                class: 'btn danger',
                on_click: async function () {
                    if (confirm('Delete it for good?')) {
                        await store.purge_trash(id);
                        render_trash();
                    }
                },
            }, 'Delete for good')));
    }
    if (rows.length === 0) {
        rows.push(h('p', { class: 'hint' }, 'The trash is empty.'));
    } else {
        rows.push(h('div', { class: 'row' }, h('button', {
            class: 'btn danger',
            on_click: async function () {
                if (confirm(`Delete all ${ids.length} extension(s) in the trash for good?`)) {
                    await store.purge_trash(null);
                    render_trash();
                }
            },
        }, 'Empty trash')));
    }
    if ($('trash')) {
        $('trash').replaceChildren(...rows);
    }
}

/*
 * render_safety() — the copies Moss made by itself
 */
async function render_safety() {
    const rows = [];
    for (const copy of await list_copies()) {
        rows.push(h('div', { class: 'list-row' },
            h('span', { class: 'row-text' }, new Date(copy.saved).toLocaleDateString(), h('small', null, copy.count + (copy.count === 1 ? ' extension' : ' extensions'))),
            h('button', { class: 'btn', on_click: async function () {
                const count = await bring_back(copy);
                toast(count === 0 ? 'Nothing is missing. All of them are here.' : 'Brought back ' + count + (count === 1 ? ' extension' : ' extensions'));
            } }, 'Bring back missing')));
    }
    if ($('safety')) {
        $('safety').replaceChildren(...(rows.length > 0 ? rows : [h('div', { class: 'list-row' }, 'The first copy comes soon after you add an extension.')]));
    }
}

/*
 * reset_settings() — back to the defaults
 */
async function reset_settings() {
    if (!confirm('Reset all settings to their defaults? Your extensions are not touched.')) {
        return;
    }
    app.settings = resolve_settings({});
    await store.save_settings({});
    apply_appearance();
    view.redraw();
}

/*
 * check_all() — "Check now"
 */
async function check_all() {
    $('check-all').disabled = true;
    $('check-all-result').textContent = 'Checking…';
    let reply;
    try {
        reply = await chrome.runtime.sendMessage({ type: 'updates.run' });
    } catch (e) {
        reply = { ok: false, error: e.message };
    }
    $('check-all').disabled = false;
    if (!reply || !reply.ok) {
        $('check-all-result').textContent = (reply && reply.error) || 'Failed';
        return;
    }
    const r = reply.value;
    if (r.checked === 0) {
        $('check-all-result').textContent = 'No imported extensions to check.';
        return;
    }
    let text = `Checked ${r.checked}. `;
    text += r.updated.length > 0 ? `Updated: ${r.updated.join(', ')}.` : 'Nothing new.';
    if (r.errors.length > 0) {
        text += ` Problems: ${r.errors.join('; ')}`;
    }
    $('check-all-result').textContent = text;
}

/*
 * show_waiting() — when Chrome has downloaded a new Moss, the check button becomes "Restart Moss"
 */
async function show_waiting() {
    const { ready } = await load_update();
    const row = $('moss-check');
    if (ready && row) {
        row.textContent = 'Restart Moss to get ' + ready;
        row.dataset.ready = ready;
    }
}

/*
 * check_moss() — look for a new Moss, or switch to the one that is waiting
 */
async function check_moss() {
    const row = $('moss-check');
    const state = $('moss-state');
    const waiting = !!row.dataset.ready;
    row.disabled = true;
    state.textContent = waiting ? '' : 'Checking…';
    const reply = await chrome.runtime.sendMessage({ type: waiting ? 'moss.restart' : 'moss.check' }).catch(function () { return null; });
    row.disabled = false;
    if (!reply || !reply.ok) {
        state.textContent = 'Could not check. Try again later.';
        return;
    }
    if (waiting) {
        state.textContent = reply.value === 'studio' ? 'Studio is open. Save your work and close it, then press again.' : '';
        return;
    }
    const { status, version } = reply.value;
    state.textContent = {
        coming: 'Moss ' + version + ' is on its way. It installs by itself.',
        folder: 'Moss ' + version + ' is out. You added this copy from a folder, so download the new one from its GitHub page.',
        later: 'Chrome checked a moment ago. Try again later.',
    }[status] || 'You have the newest version.';
}

/*
 * button(id, label, on_click, danger) -> a full-width row that does something
 */
function button(id, label, on_click, danger) {
    return h('button', { class: 'list-row action' + (danger ? ' danger' : ''), id, type: 'button', on_click }, label);
}

/*
 * page_of(section) -> the page that shows a section
 */
function page_of(section) {
    for (const group of SETTINGS_PAGES) {
        for (const page of group.items) {
            if ((page.sections || []).includes(section)) {
                return page;
            }
        }
    }
    return null;
}

/*
 * setting_row(def) -> label and explanation on one side, the control on the other
 */
function setting_row(def) {
    const input = schema_input(def, app.settings[def.key], function (value) {
        void save_setting(def.key, value_or(value, def.default));
    });
    input.id = 'setting-' + def.key;
    const wide = ['list', 'textarea', 'text', 'password'].includes(def.type);
    return h('div', { class: 'setting-row' + (wide ? ' wide' : '') },
        h('label', { for: input.id }, def.label, def.help ? h('small', null, def.help) : null), input);
}

// Parts of a page that are actions rather than stored values.
const EXTRAS = {
    ai: function () {
        return [h('div', { class: 'list-card' }, h('a', { class: 'list-row action', href: '../studio/index.html?ai' }, 'Set up an AI connection')),
            h('p', { class: 'list-note' }, 'Use Claude Code or Codex in your terminal, an API key, a model on this computer, or a chat you are signed in to. You review everything an AI makes before it is used.')];
    },
    updates: function () {
        return [h('div', { class: 'list-card' }, button('check-all', 'Check for updates now', check_all)),
            h('p', { class: 'list-note', id: 'check-all-result', role: 'status' })];
    },
    backup: function () {
        void render_safety();
        return [h('div', { class: 'list-card' },
            button('backup-export', 'Download a backup', export_backup),
            button('backup-import', 'Restore a backup…', function () { $('backup-file').click(); }),
            button('backup-select', 'Back up some extensions…', open_backup_picker),
            button('scripts-zip', 'Download all code as a zip', export_scripts_zip)),
        h('h2', null, 'Safety copies'),
        h('div', { class: 'list-card', id: 'safety' }),
        h('p', { class: 'list-note' }, 'Once a day Moss keeps a copy inside this browser, in case its storage is damaged. Removing Moss removes them, so download a backup too.'),
        h('p', { class: 'list-note' }, 'A backup is one file with your code extensions, shared code, settings and saved data. For an extension built with parts, also choose Export → Download editable source in Studio.')];
    },
    trash: function () {
        void render_trash();
        return [h('div', { class: 'list-card padded', id: 'trash' })];
    },
    about: function () {
        void show_waiting();
        void render_improve();
        return [h('p', { class: 'list-note' }, h('strong', null, 'Make the web yours.')), h('div', { class: 'list-card' },
            h('div', { class: 'list-row' }, h('span', { class: 'row-text' }, 'Moss version'), h('span', null, chrome.runtime.getManifest().version)),
            button('moss-check', 'Check for a new version', check_moss),
            button('diagnostics', 'Download a status report', download_diagnostics),
            button('settings-reset', 'Reset all settings', reset_settings, true)),
        h('p', { class: 'list-note', id: 'moss-state', role: 'status' }),
        h('div', { id: 'moss-problems' }),
        h('p', { class: 'list-note' }, 'The report holds counts only. It leaves out code, names, addresses and error messages.')];
    },
};

/*
 * render_page(id) -> the cards of one settings page
 */
function render_page(id) {
    const nodes = [];
    for (const group of SETTINGS_PAGES) {
        for (const page of group.items) {
            if (page.id !== id) {
                continue;
            }
            for (const section of page.sections || []) {
                const rows = [];
                for (const def of SETTINGS) {
                    if (def.section === section) {
                        rows.push(setting_row(def));
                    }
                }
                if (page.sections.length > 1) {
                    nodes.push(h('h2', { class: 'list-title' }, section));
                }
                nodes.push(h('div', { class: 'list-card' }, rows));
            }
            if (page.extra) {
                nodes.push(...EXTRAS[page.extra]());
            }
        }
    }
    return nodes;
}

/*
 * search_settings(query) -> pages and single settings that mention the words
 */
function search_settings(query) {
    const hits = [];
    for (const group of SETTINGS_PAGES) {
        for (const page of group.items) {
            if ((page.title + ' ' + (page.words || '')).toLowerCase().includes(query)) {
                hits.push({ id: page.id, title: page.title, note: '', focus: '' });
            }
        }
    }
    for (const def of SETTINGS) {
        if ((def.label + ' ' + (def.help || '') + ' ' + def.key).toLowerCase().includes(query)) {
            const page = page_of(def.section);
            hits.push({ id: page.id, title: def.label, note: page.title, focus: 'setting-' + def.key });
        }
    }
    return hits;
}

/*
 * install_settings(root) -> the settings view
 */
export function install_settings(root) {
    view = install_split(root, {
        name: 'settings', title: 'Settings', search_label: 'Search settings', groups: SETTINGS_PAGES, render: render_page, search: search_settings,
    });
    return view;
}
