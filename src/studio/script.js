'use strict';
/*
 * Studio for an extension written in code: an imported userscript, one made by hand, or a
 * module that extensions share. Its three steps match the visual editor: make, use, export.
 */
import { plan, slugify } from '../lib/bundler.js';
import { convert_format, file_extension, format_label, script_format } from '../lib/formats.js';
import { glyph, mount_wordmark } from '../lib/glyphs.js';
import { format_js } from '../lib/js_format.js';
import { parse_meta } from '../lib/meta.js';
import { request_permissions_for } from '../lib/permissions.js';
import { resolve_settings } from '../lib/settings.js';
import { load_text } from '../lib/sources.js';
import * as store from '../lib/store.js';
import { install_ambient } from '../lib/ambient.js';
import { install_motion } from '../lib/motion.js';
import { init_theme } from '../lib/theme.js';
import { install_watch } from '../lib/watch.js';
import { effective_source } from '../lib/updater.js';
import { BUILTIN_MODULES } from '../shared/features.js';
import { COMMANDS, event_key, keymap, trim_trailing } from '../dashboard/editor_keys.js';
import { highlight } from '../dashboard/highlight.js';
import {
    $, app, apply_appearance, current, debounce, download, first_line, h, hooks, load_all, load_status,
    MODULE_NAME_RE, mode_of, script_uses, sources, toast,
} from '../workspace/common.js';
import { export_only, site_address } from '../lib/ai-site.js';
import { is_local, watch_local_files } from '../workspace/local_watch.js';
import { module_template, template } from '../workspace/new_code.js';
import { install_ai } from './ai_ui.js';
import { install_beside, open_beside } from './beside.js';
import { install_page_blocks } from './page_blocks_ui.js';
import { forget_made, made_here, remember_made } from './just_made.js';
import { install_panel_bar, open_new, remember_site } from './panel_bar.js';
import { new_page } from './side_panel.js';
import { check_code } from './check_code.js';
import { colors_in, swap_color } from '../lib/code_colors.js';
import { change_value, values_in } from '../lib/code_values.js';
import { install_detail } from './detail.js';
import { matching_tab } from './site_layout.js';
import { make_look } from './site_look.js';
import { fill_choices, open_choice } from './picker.js';
import { render_basics, wire_basics } from './script_basics.js';
import { clear_values, render_bundle, render_values, save_values } from './script_bundle.js';
import { open_export, wire_export } from './script_export.js';
import { render_options, source_box, update_from_source } from './script_options.js';

install_watch();

// Commands that don't change the text, so they also work on read-only built-in modules.
const READ_ONLY_COMMANDS = ['find', 'find_next', 'find_previous', 'jump_to_line', 'matching_bracket', 'save'];
const editor_search = { query: '', replacement: '' };

/*
 * select(kind, id, force) — open an item in the editor (asks first if there are unsaved edits)
 */
export async function select(kind, id, force) {
    if (app.dirty && !force && !confirm('Discard unsaved changes?')) {
        return;
    }
    app.sel = { kind: kind, id: id };
    app.dirty = false;
    $('dirty').hidden = true;
    const beside = new URLSearchParams(location.search).get('tab');
    history.replaceState(null, '', kind === 'script' ? `?id=${id}${beside ? '&tab=' + beside : ''}` : `?module=${encodeURIComponent(id)}`);

    let code = '';
    if (kind === 'script') {
        code = app.scripts[id] ? app.scripts[id].code : '';
    } else if (kind === 'module') {
        code = app.modules[id] ? app.modules[id].code : '';
    } else {
        code = await load_text(BUILTIN_MODULES[id]);
    }

    $('editor-menu').open = false;
    $('item').hidden = false;
    $('code').value = code;
    $('code').readOnly = kind === 'builtin';
    $('code').scrollTop = 0;
    for (const button of $('tabs').querySelectorAll('[data-for="script"]')) {
        button.hidden = kind !== 'script';
    }
    if (kind !== 'script' && ['basics', 'options', 'values'].includes(app.tab)) {
        app.tab = 'code';
    }
    render_toolbar();
    render_tabs();
    update_gutter();
    hooks.changed();
    refresh_problems();
    render_ready();
}

/*
 * render_toolbar() — name, mode chip and buttons for the selected item
 */
export function render_toolbar() {
    const kind = app.sel.kind;
    const id = app.sel.id;
    const s = current();
    $('editor-menu').hidden = kind === 'builtin';
    const name = $('item-name');
    if (kind === 'script') {
        const meta = parse_meta($('code').value).meta;
        const mode = mode_of(s, meta);
        name.value = meta.name || '(unnamed)';
        name.readOnly = true;
        name.title = 'Change the name under Basics';
        $('item-chip').className = `chip ${mode}`;
        $('item-chip').textContent = mode;
        const format = script_format($('code').value);
        $('item-format').hidden = format === null;
        $('item-format').textContent = format === null ? '' : format_label(format);
        $('convert').hidden = format === null;
        $('convert').textContent = format === 'moss' ? '⇄ Userscript' : '⇄ .moss';
        $('convert').title = format === 'moss'
            ? 'Rewrite the header as "// ==UserScript==" (for Tampermonkey / Violentmonkey)'
            : 'Rewrite the header in Moss\'s own format';
    } else {
        name.value = id;
        name.readOnly = kind === 'builtin';
        name.title = kind === 'module' ? 'Module path — edit to rename or move to another folder' : 'Built-in module';
        $('item-chip').className = 'chip';
        $('item-chip').textContent = kind === 'builtin' ? 'built-in' : 'module';
        $('item-format').hidden = true;
        $('convert').hidden = true;
    }
    const src = s !== null ? effective_source(s, app.settings) : null;
    $('enabled-wrap').hidden = kind !== 'script';
    $('enabled').checked = s !== null && !!s.enabled;
    $('steps').hidden = kind !== 'script';
    $('use').ariaPressed = String(s !== null && !!s.enabled);
    $('download-file').hidden = kind === 'builtin';
    $('earlier').hidden = kind !== 'script';
    $('format').hidden = kind === 'builtin';
    $('update').hidden = src === null;
    $('update').title = src !== null ? `Fetch the latest version from ${src.label || src.url}` : '';
    $('update').textContent = is_local(s) ? '↻ Reload file' : '↻ Update';
    $('save').hidden = kind === 'builtin';
    $('delete').hidden = kind === 'builtin';
    $('delete').textContent = kind === 'module' && BUILTIN_MODULES[id] ? 'Revert to built-in' : 'Delete';
    $('override').hidden = kind !== 'builtin';
    $('override').textContent = app.modules[id] ? 'Open my copy' : 'Make my own copy';
}

/*
 * render_tabs() — show the selected tab's pane and fill it
 */
export function render_tabs() {
    for (const button of $('tabs').querySelectorAll('button')) {
        button.ariaPressed = String(button.dataset.tab === app.tab);
        button.classList.toggle('active', button.dataset.tab === app.tab);
    }
    for (const pane of document.querySelectorAll('[data-pane]')) {
        pane.hidden = pane.dataset.pane !== app.tab;
    }
    if (app.tab === 'basics') {
        render_basics();
    } else if (app.tab === 'options') {
        render_options();
    } else if (app.tab === 'bundle') {
        render_bundle(null);
    } else if (app.tab === 'values') {
        render_values();
    } else if (app.tab === 'blocks' && page_blocks !== null) {
        page_blocks.refresh();
    }
}

/*
 * show_detail(detail) — the simple view has only the basics, so leave the other tabs
 */
function show_detail(detail) {
    if (detail === 'simple' && app.sel !== null && app.sel.kind === 'script' && app.tab !== 'basics') {
        app.tab = 'basics';
        render_tabs();
    }
}

let highlight_frame = 0;

/*
 * render_highlight() — recolour the copy of the code shown under the textarea
 */
export function render_highlight() {
    highlight_frame = 0;
    if (!app.settings['editor.highlight']) {
        $('code-hl').textContent = '';
        return;
    }
    const code = $('code').value;
    // A trailing newline needs something after it, or the copy is one line short.
    $('code-hl').innerHTML = highlight(code) + (code.endsWith('\n') ? ' ' : '');
    sync_highlight_scroll();
}

/*
 * schedule_highlight() — recolour once before the next frame, however often it is asked
 */
export function schedule_highlight() {
    if (highlight_frame === 0) {
        highlight_frame = requestAnimationFrame(render_highlight);
    }
}

/*
 * sync_highlight_scroll() — keep the coloured copy exactly under the textarea's text
 */
export function sync_highlight_scroll() {
    const el = $('code');
    const copy = $('code-hl');
    copy.style.transform = `translate(${-el.scrollLeft}px, ${-el.scrollTop}px)`;
    copy.style.width = app.settings['editor.wrap'] ? `${el.clientWidth}px` : '';
    $('gutter').scrollTop = el.scrollTop;
}

/*
 * format_editor(quiet) — auto-format the editor's code as one undoable edit
 *   quiet: say nothing when it was already formatted (format on save)
 */
export function format_editor(quiet) {
    if (app.sel === null || app.sel.kind === 'builtin') {
        return;
    }
    const el = $('code');
    const before = el.value;
    const line = before.slice(0, el.selectionStart).split('\n').length - 1;
    const tabs = app.settings['editor.indent_with'] === 'tabs';
    const after = format_js(before, {
        indent: tabs ? '\t' : ' '.repeat(app.settings['editor.tab_size'] || 4),
        spacing: app.settings['editor.format_spacing'] !== false,
        max_blank: Math.max(0, Number(app.settings['editor.format_blank_lines'])),
    });
    if (after === before) {
        if (!quiet) {
            toast('Already formatted');
        }
        return;
    }
    replace_code(after);
    // Put the caret back on the same line, after its indent.
    const lines = after.split('\n');
    const n = Math.min(line, lines.length - 1);
    let at = 0;
    for (let i = 0; i < n; i++) {
        at += lines[i].length + 1;
    }
    at += lines[n].length - lines[n].trimStart().length;
    el.setSelectionRange(at, at);
}

/*
 * update_gutter() — line numbers next to the editor (and its colours, which follow the text)
 */
export function update_gutter() {
    schedule_highlight();
    const count = $('code').value.split('\n').length;
    let text = '';
    for (let i = 1; i <= count; i++) {
        text += i === 1 ? '1' : `\n${i}`;
    }
    $('gutter').textContent = text;
}

/*
 * editor_ctx() -> struct editor_ctx for the shortcut commands (see editor_keys.js)
 */
export function editor_ctx() {
    const tabs = app.settings['editor.indent_with'] === 'tabs';
    return {
        el: $('code'),
        indent: tabs ? '\t' : ' '.repeat(app.settings['editor.tab_size'] || 4),
        save: function () {
            if (app.sel !== null && app.sel.kind !== 'builtin') {
                save();
            }
        },
        format: function () {
            format_editor(false);
        },
        ask: function (question, value) {
            if (value === null) {
                toast(question);
                return null;
            }
            return prompt(question, value || '');
        },
        search: editor_search,
    };
}

/*
 * on_editor_key(event) — run the command bound to the pressed keys (Settings → Editor)
 */
export function on_editor_key(event) {
    const command = keymap(app.settings['editor.keys']).map[event_key(event)];
    if (command === undefined || COMMANDS[command] === undefined) {
        return;
    }
    if ($('code').readOnly && !READ_ONLY_COMMANDS.includes(command)) {
        return;
    }
    event.preventDefault();
    COMMANDS[command].run(editor_ctx());
}

/*
 * refresh_problems_now() — re-plan the editor's code and list errors, warnings and runtime errors
 */
export async function refresh_problems_now() {
    if (app.sel === null) {
        return;
    }
    const out = [];
    if (app.sel.kind === 'script') {
        const draft = Object.assign({}, current(), { code: $('code').value });
        const p = await plan(draft, { sources: sources(), settings: app.settings, device_enabled: chrome.runtime.getManifest().permissions.includes('debugger') });
        for (const message of p.errors) {
            out.push(h('div', { class: 'err' }, `✖ ${message}`));
        }
        for (const message of p.warnings) {
            out.push(h('div', { class: 'warn' }, `▲ ${message}`));
        }
        const sync_errors = app.status.sync_status ? app.status.sync_status.errors || {} : {};
        if (sync_errors[app.sel.id] && p.errors.length === 0) {
            out.push(h('div', { class: 'err' }, `✖ Last install: ${sync_errors[app.sel.id]}`));
        }
        const runtime_errors = app.status.script_errors ? app.status.script_errors[app.sel.id] || [] : [];
        for (const e of runtime_errors) {
            const when = new Date(e.at).toLocaleTimeString();
            out.push(h('div', { class: 'err', title: e.message }, `✖ Runtime error at ${when}: ${first_line(e.message)}`));
        }
        render_toolbar();
        if (app.tab === 'basics') {
            render_basics();
        }
        if (app.tab === 'bundle') {
            render_bundle(p);
        }
    }
    $('problems').replaceChildren(...out);
}
export const refresh_problems = debounce(refresh_problems_now, 250);

/*
 * save_module(code) — save the selected module, renaming it if its path changed
 */
export async function save_module(code) {
    const id = app.sel.id;
    const new_name = $('item-name').value.trim();
    if (!MODULE_NAME_RE.test(new_name)) {
        toast('Module paths look like "folder/name" (letters, digits, - and _).', 'error');
        return false;
    }
    if (new_name !== id) {
        if (app.modules[new_name] && !confirm(`Replace the existing module "${new_name}"?`)) {
            return false;
        }
        await store.remove_module(id);
        delete app.modules[id];
        app.sel.id = new_name;
    }
    await store.put_module(new_name, code);
    app.modules[new_name] = { name: new_name, code: code };
    toast('Module saved — extensions using it are rebuilt');
    return true;
}

/*
 * save() — save the editor (Ctrl+S)
 */
export async function save() {
    if (app.settings['editor.format_on_save'] && app.sel.kind !== 'builtin') {
        format_editor(true);
    }
    if (app.settings['editor.trim_trailing'] && trim_trailing($('code').value) !== $('code').value) {
        const at = $('code').selectionStart;
        $('code').value = trim_trailing($('code').value);
        $('code').setSelectionRange(at, at);
        update_gutter();
    }
    const code = $('code').value;
    if (app.sel.kind === 'script') {
        const missing = await request_permissions_for(code); // first await: keeps the user gesture
        const id = app.sel.id;
        app.scripts[id] = await store.put_script(Object.assign({}, app.scripts[id], { code: code }));
        if (missing.length > 0) {
            toast(`Saved, but without permission for: ${missing.join(', ')}. Those browser APIs will fail.`, 'error');
        } else {
            toast('Saved');
        }
    } else if (!(await save_module(code))) {
        return;
    }
    app.dirty = false;
    $('dirty').hidden = true;
    hooks.changed();
    render_toolbar();
}

/*
 * delete_selected() — delete the selected script or module (after asking)
 */
export async function delete_selected() {
    const kind = app.sel.kind;
    const id = app.sel.id;
    if (kind === 'script') {
        const name = parse_meta(app.scripts[id].code).meta.name;
        const to_trash = app.settings['general.trash'];
        const question = to_trash ? `Move "${name}" to the trash? You can restore it from Settings → Trash.` : `Delete "${name}" and its stored values for good?`;
        if (!confirm(question)) {
            return;
        }
        if (to_trash) {
            await store.trash_script(id);
        } else {
            await store.remove_script(id);
        }
        delete app.scripts[id];
    } else {
        let users = 0;
        for (const sid of Object.keys(app.scripts)) {
            if (script_uses(app.scripts[sid], id)) {
                users++;
            }
        }
        let message = `Delete module "${id}"?`;
        if (BUILTIN_MODULES[id]) {
            message = `Drop your override of "${id}" and go back to the built-in?`;
        } else if (users > 0) {
            message += ` ${users} extension(s) use it and will stop working.`;
        }
        if (!confirm(message)) {
            return;
        }
        await store.remove_module(id);
        delete app.modules[id];
    }
    app.dirty = false;
    location.href = '../dashboard/index.html';
}

/*
 * override_builtin() — copy a built-in module into "My modules" under the same name
 */
export async function override_builtin() {
    const id = app.sel.id;
    if (!app.modules[id]) {
        const code = await load_text(BUILTIN_MODULES[id]);
        await store.put_module(id, code);
        app.modules[id] = { name: id, code: code };
    }
    select('module', id, true);
}

/*
 * toggle_enabled() — the "Enabled" switch
 */
export async function toggle_enabled() {
    const on = $('enabled').checked;
    if (on) {
        await request_permissions_for($('code').value); // first await: keeps the user gesture
    }
    app.scripts[app.sel.id] = await store.patch_script(app.sel.id, { enabled: on });
    hooks.changed();
}

/*
 * replace_code(code) — put new text in the editor as one undoable edit
 */
export function replace_code(code) {
    const el = $('code');
    if (el.value === code) {
        return;
    }
    if (el.offsetParent === null) {
        // Another tab is showing: typing commands would land in that tab's field.
        el.value = code;
        el.dispatchEvent(new Event('input'));
        return;
    }
    const top = el.scrollTop;
    el.focus();
    el.select();
    if (!document.execCommand('insertText', false, code)) {
        el.value = code;
    }
    el.scrollTop = top;
    el.dispatchEvent(new Event('input'));
}

/*
 * convert_selected() — the ⇄ button: rewrite the header in the other format
 */
export function convert_selected() {
    const code = $('code').value;
    const to = script_format(code) === 'moss' ? 'userscript' : 'moss';
    try {
        replace_code(convert_format(code, to));
        toast(`Header rewritten as ${format_label(to)} — Save to keep it`);
    } catch (e) {
        toast(e.message, 'error');
    }
}

/*
 * download_selected() — save the open script or module as a file
 */
export function download_selected() {
    const code = $('code').value;
    if (app.sel.kind === 'script') {
        const format = script_format(code);
        const name = slugify(parse_meta(code).meta.name) + file_extension(format === null ? 'userscript' : format);
        download(new Blob([code], { type: 'text/javascript' }), name);
        return;
    }
    download(new Blob([code], { type: 'text/javascript' }), `${slugify(app.sel.id)}.js`);
}

/*
 * create_script(code) -> the new struct script, opened in the editor
 */
export async function create_script(code) {
    const s = await store.put_script({ id: store.new_id(), code: code, enabled: false, created_at: Date.now() });
    app.scripts[s.id] = s;
    await select('script', s.id, true);
    return s;
}

/*
 * on_storage_change(changes, area) — keep the page in step with the popup, the service
 * worker and auto-updates
 */
export async function on_storage_change(changes, area) {
    if (area === 'session' && (changes.sync_status || changes.script_errors)) {
        if (changes.sync_status) {
            app.status.sync_status = changes.sync_status.newValue;
        }
        if (changes.script_errors) {
            app.status.script_errors = changes.script_errors.newValue || {};
        }
        hooks.changed();
        refresh_problems();
    }
    if (area !== 'local') {
        return;
    }
    if (changes.moss_enabled) {
        app.enabled = changes.moss_enabled.newValue !== false;
        $('off-banner').hidden = app.enabled;
    }
    if (changes.settings) {
        app.settings = resolve_settings(changes.settings.newValue || {});
        apply_appearance();
    }
    if (changes.updates) {
        app.updates = changes.updates.newValue || {};
        if (app.tab === 'options' && current() !== null) {
            $('options-source').replaceChildren(source_box(current()));
        }
    }
    if (!changes.scripts && !changes.modules) {
        return;
    }
    if (changes.scripts) {
        const before = current() !== null ? current().code : null;
        app.scripts = changes.scripts.newValue || {};
        const after = current() !== null ? current().code : null;
        // Changed elsewhere (e.g. an auto-update) while open here.
        const outside = before !== null && after !== null && before !== after && after !== $('code').value && after !== app.own_write;
        if (outside && !app.dirty) {
            await select('script', app.sel.id, true);
            toast('This extension was updated from its source');
        } else if (outside) {
            toast('This extension was updated from its source. Saving now would overwrite that update.', 'error');
        }
    }
    if (changes.modules) {
        app.modules = changes.modules.newValue || {};
    }
    if (current() !== null) {
        $('enabled').checked = !!current().enabled;
        render_ready();
    }
    hooks.changed();
}

/*
 * use_extension() — step 2: save, switch it on and say where to see it
 */
async function use_extension() {
    const meta_now = parse_meta($('code').value).meta;
    if (export_only($('code').value)) {
        toast('Chrome allows this only in an extension of its own. Choose 3 Export.', 'error');
        return;
    }
    if (mode_of(current(), meta_now) !== 'extension' && !meta_now.match.length && !meta_now.include.length) {
        app.tab = 'basics';
        render_tabs();
        $('basics-error').textContent = 'Say which website it is for, such as example.com.';
        $('basic-sites').focus();
        return;
    }
    if (app.dirty) {
        await save();
        if (app.dirty) {
            return;
        }
    }
    const s = current();
    if (!s.enabled) {
        $('enabled').checked = true;
        await toggle_enabled();
        render_toolbar();
    }
    // Say so only once Chrome has it, or a website opened right away would miss it.
    await chrome.runtime.sendMessage({ type: 'sync.wait' });
    const meta = parse_meta(s.code).meta;
    toast(mode_of(s, meta) === 'extension'
        ? 'It is on and works in the background.'
        : 'It is on. Open or reload one of its websites to see it.');
    render_ready();
}

/*
 * earlier_row(version, title) -> one earlier version with a button to bring it back. What it
 * replaces becomes an earlier version itself, so this can be taken back too.
 */
function earlier_row(version, title) {
    const meta = parse_meta(version.code).meta;
    return h('div', { class: 'earlier-row' },
        h('span', null, h('strong', null, title), h('small', null, meta.name + (meta.version ? ', version ' + meta.version : ''))),
        h('button', { class: 'btn', type: 'button', on_click: async function () {
            replace_code(version.code);
            await save();
            $('earlier-dialog').close();
        } }, 'Bring back'));
}

/*
 * show_earlier() — the last version that ran without errors, then the earlier ones
 */
async function show_earlier() {
    const rows = [];
    const worked = await store.load_worked(app.sel.id);
    if (worked !== null && worked.code !== $('code').value) {
        const row = earlier_row(worked, 'Last one that ran without errors, ' + new Date(worked.saved).toLocaleString());
        row.id = 'last-worked';
        rows.push(row);
    }
    for (const version of await store.load_versions(app.sel.id)) {
        rows.push(earlier_row(version, new Date(version.saved).toLocaleString()));
    }
    $('earlier-list').replaceChildren(...(rows.length > 0 ? rows : [h('p', null, 'No earlier versions yet. Each change you save adds one.')]));
    $('earlier-dialog').showModal();
}

/*
 * render_ready() — offer to open its website with Studio beside it, switched on
 */
function render_ready() {
    const s = current();
    const waiting = s !== null && export_only(s.code);
    const address = s !== null ? site_address(s.code) : '';
    const visible = s !== null && !waiting && mode_of(s, parse_meta(s.code).meta) !== 'extension' && (s.enabled || address !== '');
    $('ready').hidden = !visible && !waiting;
    $('open-site').hidden = !visible;
    const where = address ? new URL(address).host : 'the websites below';
    $('ready-text').textContent = waiting ? 'This kind starts working after 3 Export. Fill in its settings above first.' :
        s !== null && s.enabled ? 'It is on for ' + where + '. See it there and improve it.' : 'Open ' + where + ' with Studio next to it, and see every change there.';
    $('open-site').onclick = function () {
        open_beside(s.id, s.code, address).catch(function (error) { toast(error.message, 'error'); });
        if (!s.enabled) {
            $('enabled').click(); // the same switch the person would press
        }
    };
}

const START_WITH_BLOCKS = new URLSearchParams(location.search).has('blocks'); // selecting a script rewrites the address
let page_blocks = null; // the Blocks tab, only beside a website
let show_change = null; // beside a website: loads it again with the new code
let website = null; // beside a website: what beside.js gives

/*
 * save_and_show(always) — what Save does: beside a website, the change shows there too. always: look
 * at the website again even when there was nothing to save
 */
async function save_and_show(always = false) {
    const before = app.sel.kind === 'script' ? current().code : '';
    await save();
    if (show_change === null || app.dirty) {
        return;
    }
    if (current().code !== before) {
        await show_change(before);
    } else {
        await website.again(always);
    }
}

const MOST_COLORS = 10;
const MOST_VALUES = 8;
let look = null;

/*
 * show_look() — the website with this extension's design on it, when there is one to show
 */
async function show_look() {
    const s = current();
    const code = $('code').value;
    const meta = parse_meta(code).meta;
    if (s === null || export_only(code) || mode_of(s, meta) === 'extension' || (meta.match.length === 0 && meta.include.length === 0)) {
        return;
    }
    look = make_look($('site-look'));
    const tab = await matching_tab(code);
    await look.show({ tab_id: tab === null ? 0 : tab.id, address: site_address(code), code });
}

/*
 * show_colors() — one swatch for each of the design's main colours. Picking shows it at once in
 * the preview; closing the picker writes it into the code.
 */
function show_colors() {
    const code = $('code').value;
    const colors = $('code').readOnly ? [] : colors_in(code).slice(0, MOST_COLORS);
    $('colors-row').hidden = colors.length === 0;
    if ($('colors').dataset.shown === colors.join()) {
        return;
    }
    $('colors').dataset.shown = colors.join();
    $('colors').replaceChildren();
    for (const color of colors) {
        const input = h('input', { type: 'color', value: color, 'aria-label': 'Color ' + color, title: color });
        input.addEventListener('input', function () {
            if (look !== null) {
                look.set_code(swap_color($('code').value, color, input.value));
            }
        });
        input.addEventListener('change', function () { replace_code(swap_color($('code').value, color, input.value)); });
        $('colors').append(input);
    }
}

/*
 * show_values() — a plain field for each value the extension lets people change
 */
function show_values() {
    const values = $('code').readOnly ? [] : values_in($('code').value).slice(0, MOST_VALUES);
    $('values-row').hidden = values.length === 0;
    const shown = JSON.stringify(values);
    if ($('own-values').dataset.shown === shown) {
        return;
    }
    $('own-values').dataset.shown = shown;
    $('own-values').replaceChildren();
    for (const item of values) {
        const kind = { string: 'text', number: 'number', boolean: 'checkbox' }[typeof item.value];
        const input = h('input', { type: kind, step: 'any', class: kind === 'checkbox' ? 'switch' : '' });
        input[kind === 'checkbox' ? 'checked' : 'value'] = item.value;
        input.addEventListener('change', function () {
            const value = kind === 'checkbox' ? input.checked : kind === 'number' ? Number(input.value) : input.value;
            const code = change_value($('code').value, item.name, value);
            // These fields are right already. Drawing them again would take the next one away while it is typed in.
            $('own-values').dataset.shown = JSON.stringify(values_in(code).slice(0, MOST_VALUES));
            replace_code(code);
        });
        $('own-values').append(h('label', { class: kind === 'checkbox' ? 'on-line' : '' }, item.label, input, item.note ? h('small', null, item.note) : null));
    }
}

/*
 * ask_keep(name) -> 'keep', 'remove' or 'stay', as the person answers
 */
function ask_keep(name) {
    const dialog = $('back-dialog');
    $('back-title').textContent = 'Keep “' + name + '”?';
    $('back-text').textContent = 'You find it under Extensions when you keep it.' + (app.settings['general.trash'] ? ' A removed one waits in the trash, in Settings.' : '');
    return new Promise(function (resolve) {
        // Not the close event: it comes late, and could answer the next question.
        dialog.querySelector('form').onsubmit = function (event) { resolve(event.submitter.value); };
        dialog.oncancel = function () { resolve('stay'); };
        dialog.showModal();
    });
}

/*
 * go_back(tab_id) — to the New screen when this extension was just made there, otherwise to
 * Extensions. One that is still empty goes; about any other the person decides. tab_id: the website
 * this page is beside, or 0
 */
async function go_back(tab_id) {
    if (page_blocks !== null) {
        await page_blocks.stop_picking();
    }
    const made = app.sel.kind === 'script' ? made_here(app.sel.id) : null;
    if (made === null) {
        location.href = '../dashboard/index.html';
        return;
    }
    const s = current();
    const choice = made.empty && $('code').value === made.code ? 'remove' : await ask_keep(parse_meta(s.code).meta.name);
    if (choice === 'stay') {
        return;
    }
    if (choice === 'keep' && app.dirty) {
        await save();
        if (app.dirty) {
            return; // it says what is wrong with the code
        }
    }
    if (choice === 'remove') {
        app.dirty = false;
        await (app.settings['general.trash'] ? store.trash_script(s.id) : store.remove_script(s.id));
        await chrome.runtime.sendMessage({ type: 'sync.wait' });
    }
    forget_made();
    if (tab_id === 0) {
        const address = site_address(s.code);
        location.href = 'index.html?step=site&new=' + encodeURIComponent(address ? new URL(address).origin : '');
        return;
    }
    const tab = await chrome.tabs.get(tab_id);
    if (choice === 'remove') {
        await chrome.tabs.reload(tab_id); // the website as it was
    }
    // Chrome opens this address when the person comes back to the website's tab.
    await chrome.sidePanel.setOptions({ tabId: tab_id, path: 'src/studio/' + new_page(tab.url || '').address + '&tab=' + tab_id, enabled: true });
    await open_new();
}

/*
 * install_code_ai(tab_id) — the same Build with AI card as the visual editor, for changes to this
 * code. tab_id: the website this page is beside, or 0
 */
async function install_code_ai(tab_id) {
    let beside = null;
    const page = new DOMParser().parseFromString(await (await fetch('index.html')).text(), 'text/html');
    $('ai-place').append(document.importNode(page.getElementById('ai-card'), true));
    for (const id of ['ai-settings', 'ai-review']) {
        document.body.append(document.importNode(page.getElementById(id), true));
    }
    $('ai-card').querySelector('h3').textContent = 'Change it with AI';
    $('ai-request').placeholder = 'Make the background a little lighter';
    $('ai-fresh-row').hidden = true;
    /*
     * use_code(code) — put code in the editor and save it
     */
    async function use_code(code) {
        replace_code(code);
        await save();
    }

    const host = {
        draft: function () { return null; },
        accept: function () {},
        check: function () { return Promise.resolve(); },
        can_change: function () { return true; },
        project: function () { return app.sel.id; },
        accept_code: async function (code) {
            const before = current().code;
            await use_code(code);
            if (beside !== null) {
                page_blocks.refresh();
                void beside.changed(before);
                return '';
            }
            // Say it is done only once Chrome has the new code.
            await chrome.runtime.sendMessage({ type: 'sync.wait' });
            render_ready();
            return current().enabled ? 'Done. Reload the website to see it.' : 'Done. Choose 2 Use to try it.';
        },
        check_site: function (code) { return check_code(document.querySelector('iframe[src="sandbox.html"]'), code); },
        code: function () { return $('code').value; },
    };
    if (tab_id === 0) {
        install_ai(host);
        show_colors();
        show_values();
        void show_look();
        return;
    }
    document.body.classList.add('beside');
    remember_site(app.sel.id);
    $('live').hidden = false;
    $('live-name').textContent = parse_meta(current().code).meta.name;
    host.report = function () { return beside === null ? '' : beside.report(); };
    host.tab = function () { return beside === null ? Promise.resolve(null) : beside.tab(); };
    const assistant = install_ai(host);
    beside = install_beside({
        id: app.sel.id, tab_id, code: host.code, use_code, ask: assistant.ask,
        told: function (kind, text) {
            if (page_blocks !== null) {
                page_blocks.told(kind, text);
            }
        },
    });
    website = beside;
    show_change = beside.changed;
    $('tabs').querySelector('[data-tab=basics]').textContent = 'Live';
    $('tabs').append($('save'));
    $('tabs').prepend($('go-back')); // the header does not show there
    page_blocks = install_page_blocks({ tab_id, code: host.code, set_code: replace_code, show: function () { return save_and_show(true); } });
    if (!$('blocks-tab').hidden && START_WITH_BLOCKS) {
        app.tab = 'blocks';
        render_tabs();
    }
}

/*
 * wire() — connect every button and field to its handler
 */
function wire() {
    $('tabs').addEventListener('click', function (event) {
        const button = event.target.closest('button');
        if (button !== null && button.dataset.tab) {
            app.tab = button.dataset.tab;
            render_tabs();
        }
    });
    $('code').addEventListener('scroll', sync_highlight_scroll);
    new ResizeObserver(sync_highlight_scroll).observe($('code'));
    $('code').addEventListener('input', function () {
        app.dirty = true;
        $('dirty').hidden = false;
        if (website !== null) {
            website.edited();
        }
        update_gutter();
        refresh_problems();
        show_colors();
        show_values();
        if (look !== null) {
            look.set_code($('code').value);
        }
    });
    $('code').addEventListener('keydown', on_editor_key);
    $('code').addEventListener('blur', function () {
        if (app.settings['editor.save_on_blur'] && app.dirty && app.sel !== null && app.sel.kind !== 'builtin') {
            save();
        }
    });
    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && $('editor-menu').open) {
            $('editor-menu').open = false;
            $('editor-menu').querySelector('summary').focus();
        }
        if (event.defaultPrevented) {
            return; // the editor already handled it
        }
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
            event.preventDefault();
            if (app.sel !== null && app.sel.kind !== 'builtin') {
                void save_and_show();
            }
        }
    });
    window.addEventListener('beforeunload', function (event) {
        if (app.dirty) {
            event.preventDefault();
        }
    });
    document.addEventListener('click', function (event) {
        if (!event.target.closest('#editor-menu summary')) {
            $('editor-menu').open = false;
        }
    });
    $('format').addEventListener('click', function () {
        app.tab = 'code';
        render_tabs();
        format_editor(false);
    });
    $('save').addEventListener('click', save_and_show);
    $('use').addEventListener('click', use_extension);
    $('export').addEventListener('click', open_export);
    $('enabled').addEventListener('change', async function () {
        await toggle_enabled();
        render_toolbar();
    });
    $('delete').addEventListener('click', delete_selected);
    $('earlier').addEventListener('click', show_earlier);
    $('override').addEventListener('click', override_builtin);
    $('convert').addEventListener('click', convert_selected);
    $('download-file').addEventListener('click', download_selected);
    $('update').addEventListener('click', function () {
        update_from_source(current());
    });
    $('values-save').addEventListener('click', save_values);
    $('values-clear').addEventListener('click', clear_values);
    $('fix').addEventListener('click', function () {
        chrome.tabs.create({ url: `chrome://extensions/?id=${chrome.runtime.id}` });
    });
    $('project').addEventListener('change', function (event) {
        const value = event.target.value;
        event.target.value = 'code:' + app.sel.id; // stays right if leaving is cancelled
        open_choice(value);
    });
    wire_basics();
    install_detail($('detail-place'), show_detail);
    wire_export();
    chrome.storage.onChanged.addListener(on_storage_change);
}

/*
 * refresh_picker() — list every extension, whichever way it was made
 */
async function refresh_picker() {
    const extra = app.sel.kind === 'script' ? null : new Option('Shared code · ' + app.sel.id, 'code:' + app.sel.id);
    await fill_choices($('project'), 'code:' + app.sel.id, extra);
}

/*
 * open_module(name) — edit a module, or start it when the name is new
 */
async function open_module(name) {
    if (!app.modules[name] && BUILTIN_MODULES[name]) {
        await select('builtin', name);
        return;
    }
    if (!app.modules[name]) {
        if (!MODULE_NAME_RE.test(name)) {
            throw new Error('Use letters, digits, - and _, separated by "/".');
        }
        const code = module_template(name);
        await store.put_module(name, code);
        app.modules[name] = { name: name, code: code };
    }
    await select('module', name);
}

/*
 * main() — load everything and open what the address asks for
 */
async function main() {
    mount_wordmark(document);
    install_panel_bar();
    install_motion();
    void install_ambient();
    init_theme($('theme-toggle'), function (pref) {
        app.settings['editor.theme'] = pref;
        apply_appearance();
    });
    for (const item of document.querySelectorAll('[data-glyph]')) {
        item.prepend(glyph(item.dataset.glyph));
    }
    hooks.appearance = function () {
        const wrap = !!app.settings['editor.wrap'];
        $('code').classList.toggle('wrap', wrap);
        $('code').wrap = wrap ? 'soft' : 'off';
        $('code-hl').classList.toggle('wrap', wrap);
        document.querySelector('.editor').classList.toggle('colored', !!app.settings['editor.highlight']);
        render_highlight();
    };
    hooks.changed = function () {
        if (app.sel !== null) {
            void refresh_picker();
        }
    };
    hooks.replaced = async function (id) {
        if (current() !== null && current().id === id) {
            await select('script', id, true);
        }
    };
    wire();
    $('go-back').addEventListener('click', function () {
        go_back(Number(new URLSearchParams(location.search).get('tab')) || 0).catch(function (error) { toast(error.message, 'error'); });
    });
    await load_all();
    await load_status();
    $('off-banner').hidden = app.enabled;
    const params = new URLSearchParams(location.search);
    const id = params.get('id');
    if (params.has('new')) {
        const site = params.get('new');
        app.tab = 'code';
        await create_script(template(/^https?:\/\/[^/\s]+$/i.test(site) ? site : ''));
        const tab_id = Number(params.get('tab')) || 0;
        remember_made(app.sel.id, current().code, true);
        if (tab_id !== 0) {
            app.scripts[app.sel.id] = await store.patch_script(app.sel.id, { enabled: true }); // next to its website it shows at once
        }
        await install_code_ai(tab_id);
    } else if (params.has('module')) {
        app.tab = 'code';
        await open_module(params.get('module'));
    } else if (id && app.scripts[id]) {
        const source = app.scripts[id].source;
        if (source && source.kind === 'studio') {
            location.replace('index.html?project=' + encodeURIComponent(source.studio_id));
            return;
        }
        await select('script', id);
        await install_code_ai(Number(params.get('tab')) || 0);
    } else {
        location.replace('../dashboard/index.html');
        return;
    }
    setInterval(watch_local_files, 1500);
}

main().catch(function (error) {
    toast(error.message, 'error');
});
