'use strict';
/*
 * Home's extensions: an App Library of folders, or a plain list. Opening one leads to Studio,
 * which is the only editor.
 */
import { app_grid, app_picture, app_sheet, folder_card } from '../lib/app_library.js';
import { category_names } from '../lib/categories.js';
import { by_folder, change_look, list_extensions, load_looks, problem_of, switch_item } from '../lib/extensions_list.js';
import { glyph } from '../lib/glyphs.js';
import * as store from '../lib/store.js';
import { load_studio_apps, remove_studio_from_moss } from '../lib/studio-moss.js';
import { remove_project } from '../lib/studio-projects.js';
import { BUILTIN_MODULES } from '../shared/features.js';
import { $, app, h, toast } from '../workspace/common.js';
import { edit_page } from '../studio/panel_bar.js';
import { tile } from './split.js';

// The dialog shows one folder, or one extension; key and folder say which.
const shown = { items: [], folder: '', key: '' };
let drawing = 0;

/*
 * problem(item) -> what went wrong with an extension, or ''
 */
function problem(item) {
    return problem_of(item, app.status);
}

/*
 * set_enabled(item, on) — switch one extension on or off
 */
async function set_enabled(item, on) {
    await switch_item(item, on);
    app.scripts = await store.load_scripts();
    void render_library();
}

/*
 * remove(item) — delete an extension after asking; code goes to the trash when that is on
 */
async function remove(item) {
    const to_trash = item.script && !item.draft && app.settings['general.trash'];
    if (!confirm(to_trash ? `Move "${item.name}" to the trash? You can restore it in Settings.` : `Delete "${item.name}" and what it saved? This cannot be undone.`)) {
        return;
    }
    if (item.app) {
        await remove_studio_from_moss(item.app.id);
    } else if (item.script && to_trash) {
        await store.trash_script(item.script.id);
    } else if (item.script) {
        await store.remove_script(item.script.id);
    }
    if (item.draft) {
        remove_project(item.draft);
    }
    $('app-dialog').close();
    app.scripts = await store.load_scripts();
    toast(to_trash ? 'Moved to the trash' : 'Deleted');
    void render_library();
}

/*
 * folder_field(item) -> choose or name the folder an extension is in
 */
function folder_field(item) {
    const options = [];
    for (const name of new Set(category_names().concat([...by_folder(shown.items).keys()]))) {
        options.push(h('option', { value: name }));
    }
    const input = h('input', {
        value: item.folder, maxlength: '40', list: 'folder-names',
        on_change: async function (event) {
            await change_look(item.look_key, { folder: event.target.value.trim() });
            void render_library();
        },
    });
    return h('label', { class: 'sheet-switch' }, h('span', null, 'Folder'), input, h('datalist', { id: 'folder-names' }, options));
}

/*
 * draw_dialog() — the open folder or extension, from what is known now
 */
function draw_dialog() {
    let item = null;
    for (const entry of shown.items) {
        if (entry.key === shown.key) {
            item = entry;
        }
    }
    const close = h('button', { class: 'dialog-close', type: 'button', 'aria-label': 'Close', on_click: function () { $('app-dialog').close(); } }, '✕');
    if (item !== null) {
        const actions = [{ label: 'Edit in Studio', style: 'primary', run: function () { location.href = '../' + edit_page(item); } }];
        if (item.app) {
            actions.push({ label: 'Open', run: function () { location.href = '../studio/live.html?app=' + encodeURIComponent(item.app.id); } });
        }
        actions.push({ label: 'New icon', run: async function () {
            await change_look(item.look_key, { seed: crypto.randomUUID() });
            await render_library();
        } }, { label: 'Delete', style: 'danger', run: function () { void remove(item); } });
        const sheet = app_sheet(item, { problem, actions, toggle: function (entry, on) { void set_enabled(entry, on); } });
        sheet.querySelector('.sheet-actions').before(folder_field(item));
        const credit = ((app.scripts[item.look_key] || {}).copied_from) || null;
        if (credit !== null) {
            sheet.querySelector('.sheet-actions').before(h('p', { class: 'hint credit' }, 'Copied from ' + credit.name + ' ' + credit.release + ' by ' + credit.author + ' (' + credit.license + ').'));
        }
        $('app-dialog').replaceChildren(close, sheet);
        return;
    }
    const inside = by_folder(shown.items).get(shown.folder) || [];
    if (inside.length === 0) {
        $('app-dialog').close();
        return;
    }
    $('app-dialog').replaceChildren(close, h('h2', null, shown.folder), app_grid(inside, { problem, open: open_item }));
}

/*
 * open_dialog(folder, key) — show a folder, or the extension with that key
 */
function open_dialog(folder, key) {
    shown.folder = folder;
    shown.key = key;
    draw_dialog();
    if (!$('app-dialog').open) {
        $('app-dialog').showModal();
    }
}

/*
 * open_item(item) — show one extension
 */
function open_item(item) {
    open_dialog(item.folder, item.key);
}

/*
 * extension_row(item) -> one extension in the list layout: open it, switch it, or delete it
 */
function extension_row(item) {
    const wrong = problem(item);
    const picture = app_picture(item);
    picture.classList.add('tile');
    return h('div', { class: 'list-row extension', 'data-key': item.key },
        h('a', { class: 'row-open', href: '../' + edit_page(item) }, picture,
            h('span', { class: 'row-text' }, h('strong', null, item.name),
                h('small', { class: wrong ? 'row-problem' : null, title: wrong || null }, wrong ? 'Needs attention · ' + wrong : item.note))),
        item.script ? h('input', {
            type: 'checkbox', class: 'switch', checked: !!item.script.enabled, 'aria-label': item.name + ' is on',
            on_change: function (event) { void set_enabled(item, event.target.checked); },
        }) : null,
        item.app ? h('a', { class: 'btn', href: '../studio/live.html?app=' + encodeURIComponent(item.app.id) }, 'Open') : null,
        h('button', {
            class: 'row-delete', type: 'button', 'aria-label': 'Delete ' + item.name, title: 'Delete',
            on_click: function () { void remove(item); },
        }, glyph('trash')),
        h('span', { class: 'chevron', 'aria-hidden': 'true' }));
}

/*
 * module_row(name, note) -> a piece of code that extensions share
 */
function module_row(name, note) {
    return h('a', { class: 'list-row', href: '../studio/script.html?module=' + encodeURIComponent(name) }, tile('code', '#64646b'),
        h('span', { class: 'row-text' }, h('strong', null, name), note ? h('small', null, note) : null),
        h('span', { class: 'chevron', 'aria-hidden': 'true' }));
}

/*
 * render_modules(query) — shared code, folded away unless it is searched for
 */
function render_modules(query) {
    const rows = [];
    for (const name of Object.keys(app.modules).sort()) {
        if (name.toLowerCase().includes(query)) {
            rows.push(module_row(name, BUILTIN_MODULES[name] ? 'Replaces the built-in one' : ''));
        }
    }
    const own = rows.length;
    for (const name of Object.keys(BUILTIN_MODULES)) {
        if (!app.modules[name] && name.toLowerCase().includes(query)) {
            rows.push(module_row(name, 'Built in'));
        }
    }
    $('shared-list').replaceChildren(...rows);
    $('shared-code').hidden = rows.length === 0;
    if (query) {
        $('shared-code').open = own > 0;
    }
}

/*
 * as_list(items) -> grouped rows
 */
function as_list(items) {
    const nodes = [];
    for (const [name, inside] of by_folder(items)) {
        const rows = [];
        for (const item of inside) {
            rows.push(extension_row(item));
        }
        nodes.push(h('h2', { class: 'list-title' }, name), h('div', { class: 'list-card' }, rows));
    }
    return nodes;
}

/*
 * as_folders(items) -> the App Library
 */
function as_folders(items) {
    const host = { problem, open: open_item, folder: function (name) { open_dialog(name, ''); } };
    const cards = [];
    for (const [name, inside] of by_folder(items)) {
        cards.push(folder_card(name, inside, host));
    }
    return [h('div', { class: 'folders' }, cards)];
}

/*
 * render_library() — draw what matches the search box in the chosen layout
 */
export async function render_library() {
    const turn = ++drawing;
    const [apps, looks] = await Promise.all([load_studio_apps(), load_looks()]);
    if (turn !== drawing) {
        return; // a newer call is drawing
    }
    const query = $('library-search').value.trim().toLowerCase();
    shown.items = list_extensions(app.scripts, apps, looks);
    const items = [];
    for (const item of shown.items) {
        if (item.search.includes(query) || item.folder.toLowerCase().includes(query)) {
            items.push(item);
        }
    }
    const list = app.settings['home.layout'] === 'list';
    let nodes;
    if (items.length === 0) {
        nodes = [h('p', { class: 'list-empty' }, query ? 'No extension matches.' : 'Your extensions appear here. Make one with New extension, or find one in Discover.')];
    } else if (list) {
        nodes = as_list(items);
    } else if (query) {
        nodes = [app_grid(items, { problem, open: open_item })];
    } else {
        nodes = as_folders(items);
    }
    $('extensions').replaceChildren(...nodes);
    if (turn === 1) {
        // Only the first time: later draws answer a press and should be instant.
        $('extensions').classList.add('arriving');
        setTimeout(function () { $('extensions').classList.remove('arriving'); }, 900);
    }
    $('layout-library').setAttribute('aria-pressed', String(!list));
    $('layout-list').setAttribute('aria-pressed', String(list));
    if ($('app-dialog').open) {
        draw_dialog();
    }
    render_modules(query);
}

/*
 * install_library() — the layout buttons
 */
export function install_library() {
    for (const layout of ['library', 'list']) {
        $('layout-' + layout).addEventListener('click', async function () {
            app.settings['home.layout'] = layout;
            const raw = await store.load_settings_raw();
            await store.save_settings({ ...raw, 'home.layout': layout });
            void render_library();
        });
    }
    // A press outside the sheet closes it, as on a phone.
    $('app-dialog').addEventListener('click', function (event) {
        if (event.target === $('app-dialog')) {
            $('app-dialog').close();
        }
    });
}
