'use strict';

import { recorder_scope_test, compile_studio, DEFAULT_LAYOUT, PLACEMENTS, PLACES, render_view, STARTER, studio_userscript, validate_studio, VIEW_CSS } from '../lib/studio.js';
import { actions_for, MAX_ACTIONS, PRIMARY_ACTION } from '../lib/studio-actions.js';
import { COMPONENTS, make_block, PARTS } from '../lib/studio-components.js';
import { CAPABILITIES, needed_capabilities } from '../lib/studio-capabilities.js';
import { access_items } from '../lib/studio-access.js';
import { block_origins, BLOCKS, compile_blocks } from '../lib/studio-blocks.js';
import { plain_error } from '../lib/live_check.js';
import { make_look } from './site_look.js';
import { tab_site } from './site_layout.js';
import { install_ai } from './ai_ui.js';
import { install_blocks } from './blocks_ui.js';
import { make_drop_list, make_draggable, moved } from './drag.js';
import { answer_request } from './web_answers.js';
import { mount_recorder } from '../lib/studio-recorder.js';
import { TEMPLATES, template_source } from '../lib/studio-templates.js';
import { append_entry } from '../lib/studio-collection.js';
import { compile_recipe } from '../lib/studio-recipe.js';
import { read_recipe } from '../../personal/recipe.js';
import { install_studio_in_moss, load_studio_apps } from '../lib/studio-moss.js';
import { slugify } from '../lib/bundler.js';
import { remember_made } from './just_made.js';
import { add_project, MAX_PROJECTS, PROJECT_ACTIVE, PROJECT_STORAGE, project_ids, project_key, remove_project } from '../lib/studio-projects.js';
import { install_detail } from './detail.js';
import { install_icon } from './icon_ui.js';
import { install_new } from './new_ui.js';
import { export_only, recipe_code } from '../lib/ai-site.js';
import { new_id, put_script } from '../lib/store.js';
import { check_code } from './check_code.js';
import { fill_code_choices, open_choice } from './picker.js';
import { glyph, mount_wordmark } from '../lib/glyphs.js';
import { PLACEMENT_META, render_preview_shell } from '../lib/preview-shell.js';
import { install_ambient } from '../lib/ambient.js';
import { install_motion } from '../lib/motion.js';
import { init_theme } from '../lib/theme.js';
import { install_watch } from '../lib/watch.js';
import { request_permissions_for } from '../lib/permissions.js';
import { parse_meta } from '../lib/meta.js';
import { install_panel_bar, open_new } from './panel_bar.js';
import { new_blocks, new_reading } from '../lib/page_blocks.js';
import { with_icons } from '../lib/app_icon.js';
import { load_looks, seed_for } from '../lib/extensions_list.js';
import { png_icons } from '../lib/icon_png.js';
import { zip } from '../lib/zip.js';

install_watch();

const GROUP_STORAGE = 'moss-studio-groups';
const selected_parts = new Set();
const LAYOUT_STORAGE = 'moss-studio-layouts';
const LAYOUT_FIELDS = ['layout', 'flow', 'theme', 'colors', 'field_label', 'field_type', 'choices'];
const FIELDS = ['release', 'name', 'sample', 'label', 'field_label', 'field_type', 'theme', 'colors', 'flow', 'scope', 'image_url', 'shortcut_key', 'native_host', 'external_origin', 'web_origins'];
const preview_collections = new Map();
const preview_inputs = new Map();
const undo = [];
const panel_tab = Number(new URLSearchParams(location.search).get('tab')) || 0; // the website's tab, in its side panel
const redo = [];
let assistant = null;
let project_id = 'original';
let saved_source = null;
let projects = ['original'];
let selected_action = PRIMARY_ACTION;
let draft = validate_studio(structuredClone(STARTER));
let block_editor = null;
let show_icon = null;           // icon_ui.js, once the page is ready
let arranging = false;

/*
 * by_id(id) -> Studio control
 */
function by_id(id) {
    return document.getElementById(id);
}

/*
 * status(message) -> announce the latest result
 */
function status(message) {
    const line = by_id('status');
    line.textContent = message;
    for (const running of line.getAnimations()) {
        running.cancel();
    }
    // It floats over the page, so it leaves once there was time to read it.
    line.animate([{ opacity: 0 }, { opacity: 1, offset: .02 }, { opacity: 1, offset: .96 }, { opacity: 0 }], { duration: 5000 + message.length * 60, fill: 'forwards' });
}

/*
 * run_sample(code, input, check) -> result from the restricted runner
 */
function run_sample(code, input, check = false, compare = false) {
    const project = project_id;
    if (!preview_collections.has(project)) {
        preview_collections.set(project, []);
    }
    const entries = preview_collections.get(project);
    return new Promise(function (resolve, reject) {
        const channel = new MessageChannel();
        /*
         * stop() -> give up on an action that never answered
         */
        function stop() {
            channel.port1.close();
            reject(new Error('The action runner did not respond.'));
        }

        let timer = setTimeout(stop, 2200);
        channel.port1.onmessage = function (event) {
            if (event.data.request) {
                // The action is waiting for the web, so its answer takes as long as the site does.
                clearTimeout(timer);
                timer = setTimeout(stop, 40000);
                answer_request(channel.port1, event.data.request, draft);
                return;
            }
            clearTimeout(timer);
            channel.port1.close();
            if (event.data.ok) {
                if (!check && !compare && draft.capabilities.includes('collection') && Array.isArray(event.data.entries)) {
                    if (project !== project_id || entries !== preview_collections.get(project)) {
                        reject(new Error('The preview changed. Try again.'));
                        return;
                    }
                    let next = [];
                    try {
                        for (const value of event.data.entries.slice().reverse()) {
                            next = append_entry(next, value);
                        }
                    } catch (error) {
                        reject(error);
                        return;
                    }
                    preview_collections.set(project, next);
                    update_preview_count();
                }
                resolve(event.data.result);
            } else {
                reject(new Error(event.data.result));
            }
        };
        document.querySelector('iframe[src="sandbox.html"]').contentWindow.postMessage(
            { kind: 'moss-studio-action', code, input, check, entries, append: append_entry.toString(), capabilities: draft.capabilities }, '*', [channel.port2],
        );
    });
}

/*
 * known_places(places) -> whether a draft refers to valid placement names
 */
function known_places(places) {
    for (const place of places) {
        if (!Object.hasOwn(PLACES, place)) {
            return false;
        }
    }
    return true;
}

/*
 * load_draft(id) -> normalized draft, including incomplete edits
 */
function load_draft(id) {
    const raw = localStorage.getItem(project_key(id));
    if (!raw) {
        return validate_studio(structuredClone(STARTER));
    }
    const parsed = JSON.parse(raw);
    try {
        return validate_studio(parsed);
    } catch (error) {
        if (!parsed || parsed.version !== 1) {
            throw error;
        }
        // Keep incomplete changes such as an empty name or a site rule without a URL.
        const base = validate_studio(structuredClone(STARTER));
        const partial = {};
        for (const field of FIELDS) {
            if (typeof parsed[field] === 'string') {
                partial[field] = parsed[field];
            }
        }
        if (Array.isArray(parsed.places) && parsed.places.length &&
            known_places(parsed.places)) {
            partial.places = parsed.places;
        }
        for (const field of ['actions', 'bindings', 'layout', 'capabilities', 'choices', 'kind', 'automation', 'blocks']) {
            if (parsed[field] !== undefined) {
                partial[field] = parsed[field];
            }
        }
        return { ...base, ...partial };
    }
}

/*
 * refresh_projects() -> show names from the local project list
 */
function refresh_projects() {
    const select = by_id('project');
    select.replaceChildren();
    for (const id of projects) {
        let name;
        try {
            name = id === project_id ? draft.name : load_draft(id).name;
        } catch (error) {
            name = '';
        }
        select.add(new Option(name || 'Untitled extension', id));
    }
    select.value = project_id;
    if (show_icon !== null) {
        show_icon(project_id, '');
    }
    void fill_code_choices(select);
}

/*
 * switch_project(id) -> select a local draft and reset the session undo list
 */
function switch_project(id) {
    const next = load_draft(id);
    project_id = id;
    saved_source = localStorage.getItem(project_key(id));
    localStorage.setItem(PROJECT_ACTIVE, id);
    selected_action = PRIMARY_ACTION;
    selected_parts.clear();
    undo.length = 0;
    redo.length = 0;
    save_draft(next, true);
    mount_wordmark(document);
    init_theme(by_id('theme-toggle'));
    refresh_projects();
}

/*
 * save_draft(next, sync) -> update the draft and preserve it locally
 */
function save_draft(next, sync = false, refresh_preview = true) {
    draft = next;
    try {
        const key = project_key(project_id);
        const source = JSON.stringify(draft);
        if (localStorage.getItem(key) !== saved_source) {
            by_id('save-state').textContent = 'Changed in another tab. Download source before reopening.';
        } else {
            by_id('save-state').textContent = 'Saving…';
            if (saved_source && saved_source !== source) {
                const history_key = key + ':history';
                const versions = JSON.parse(localStorage.getItem(history_key) || '[]');
                versions.unshift({ version: 1, saved: Date.now(), source: saved_source });
                localStorage.setItem(history_key, JSON.stringify(versions.slice(0, 8)));
            }
            localStorage.setItem(key, source);
            saved_source = source;
            by_id('save-state').textContent = 'Saved';
            status('');
        }
    } catch (error) {
        by_id('save-state').textContent = 'Save failed. Download source to keep your changes.';
    }
    const option = by_id('project').selectedOptions[0];
    if (option && option.value === project_id) {
        option.label = draft.name || 'Untitled extension';
    }
    if (sync) {
        for (const field of FIELDS) {
            by_id(field).value = draft[field] || (field === 'release' ? '1.0.0' : '');
        }
        by_id('choices').value = draft.choices.join('\n');
    }
    refresh(refresh_preview);
}

/*
 * edit(patch, sync) -> record a reversible project edit
 */
function edit(patch, sync, refresh_preview) {
    undo.push(draft);
    if (undo.length > 80) {
        undo.shift();
    }
    redo.length = 0;
    save_draft({ ...draft, ...patch }, sync, refresh_preview);
}

/*
 * replace_project(spec) -> swap in a whole project as one undoable edit, keeping only the release number
 */
function replace_project(spec) {
    const next = { ...spec };
    for (const field of ['release', 'previous_release']) {
        if (next[field] === undefined && draft[field] !== undefined) {
            next[field] = draft[field];
        }
    }
    undo.push(draft);
    if (undo.length > 80) {
        undo.shift();
    }
    redo.length = 0;
    selected_action = PRIMARY_ACTION;
    save_draft(next, true);
}

/*
 * refresh() -> update available previews and browser access
 */
function refresh(refresh_preview = true) {
    const recorder = draft.kind === 'recorder';
    if (!by_id('placement-review').hidden) {
        by_id('cancel-places').click();
    }
    by_id('sample-article').hidden = !draft.places.includes('menu') || !draft.places.includes('panel');
    by_id('preview-collection').hidden = !draft.capabilities.includes('collection');
    by_id('automation').hidden = !recorder;
    by_id('appearance').hidden = recorder;
    const labels = [];
    for (const id of draft.places) {
        labels.push(PLACES[id]);
    }
    by_id('place-summary').textContent = labels.length > 1 ? labels.length + ' places' : labels[0];
    if (recorder) {
        const automation = draft.automation || {};
        by_id('automation-device').checked = automation.device === true;
        by_id('automation-companion').value = automation.companion || '';
        by_id('automation-note').value = automation.note || '';
    }
    const methods = {
        collection: 'studio.entries(), studio.append(text), studio.clear()',
        download: 'studio.download(text)',
        html: 'studio.title(html)',
        page: 'studio.page(part), studio.hide(selector)',
        web: 'studio.web(url)',
        native: 'studio.native(text)',
    };
    const enabled_methods = [];
    for (const capability of draft.capabilities) {
        if (methods[capability]) {
            enabled_methods.push(methods[capability]);
        }
    }
    by_id('action-api').textContent = enabled_methods.length ? 'Available in the export: ' + enabled_methods.join(' · ') : '';
    if (refresh_preview) {
        refresh_actions();
    }
    by_id('action-usage').textContent = recorder ?
        'The recorder calls this before a click. Read step, x and y from JSON.parse(input.text). Return false to stop.' :
        'Read input.text and return text, a number or a boolean.';
    by_id('layout').hidden = recorder;
    by_id('capabilities').hidden = recorder;
    for (const checkbox of by_id('capabilities').querySelectorAll('input[type=checkbox]')) {
        checkbox.checked = draft.capabilities.includes(checkbox.value);
    }
    by_id('native-host-field').hidden = !draft.capabilities.includes('native');
    by_id('external-origin-field').hidden = !draft.capabilities.includes('external');
    by_id('image-url-field').hidden = !draft.capabilities.includes('image_rule');
    by_id('web-origins-field').hidden = !draft.capabilities.includes('web');
    by_id('arrange').hidden = recorder;
    by_id('label').parentElement.hidden = recorder;
    by_id('field_label').parentElement.hidden = recorder;
    by_id('field_type').parentElement.hidden = recorder;
    by_id('choices-field').hidden = recorder || draft.field_type !== 'choice';
    by_id('theme').parentElement.hidden = recorder;
    by_id('colors').parentElement.hidden = recorder;
    for (const checkbox of by_id('places').querySelectorAll('input')) {
        checkbox.checked = draft.places.includes(checkbox.value);
        checkbox.disabled = recorder && checkbox.value !== 'panel';
    }
    by_id('scope-field').hidden = !draft.places.includes('page');
    by_id('export-moss').hidden = !draft.places.includes('page') || recorder || draft.capabilities.length > 0;
    by_id('shortcut-field').hidden = !draft.places.includes('shortcut');
    by_id('undo').disabled = undo.length === 0;
    by_id('redo').disabled = redo.length === 0;
    const select = by_id('preview-place');
    const previous = select.value;
    select.replaceChildren();
    const active_group = document.createElement('optgroup');
    active_group.label = 'Enabled in this extension';
    for (const place of draft.places) {
        active_group.append(new Option(PLACES[place], place));
    }
    select.append(active_group);
    if (!recorder) {
        const other_group = document.createElement('optgroup');
        other_group.label = 'Preview other ways to show it';
        for (const place of Object.keys(PLACES)) {
            if (!draft.places.includes(place)) {
                other_group.append(new Option(PLACES[place], place));
            }
        }
        if (other_group.children.length) {
            select.append(other_group);
        }
    }
    if (previous && (draft.places.includes(previous) || (!recorder && Object.hasOwn(PLACES, previous)))) {
        select.value = previous;
    } else {
        select.value = draft.places[0];
    }
    if (refresh_preview) {
        render_components();
        render_preview();
    }
    const access = by_id('access');
    access.replaceChildren();
    try {
        const built = compile_studio(draft);
        for (const text of access_items(draft, built)) {
            const item = document.createElement('li');
            item.textContent = text;
            access.append(item);
        }
        by_id('export').disabled = false;
        by_id('export-project').disabled = false;
    } catch (error) {
        status(error.message);
        by_id('export').disabled = true;
        by_id('export-project').disabled = true;
    }
}

/*
 * current_action(id) -> action selected for editing or bound to a placement
 */
function current_action(id = selected_action) {
    for (const action of actions_for(draft)) {
        if (action.id === id) {
            return action;
        }
    }
    return actions_for(draft)[0];
}

/*
 * refresh_actions() -> display bindings and the current action's editor
 */
function refresh_actions() {
    const actions = actions_for(draft);
    const action = current_action();
    selected_action = action.id;
    const sample = by_id('test-input');
    if (sample.dataset.project !== project_id || sample.dataset.action !== action.id) {
        sample.dataset.project = project_id;
        sample.dataset.action = action.id;
        sample.value = draft.kind === 'recorder' ? '{"step":1,"x":100,"y":100}' : draft.sample;
        by_id('last-result').textContent = '';
        by_id('test-result').textContent = '';
    }
    const expected = by_id('task-expected');
    if (expected.dataset.action !== action.id || expected.dataset.code !== action.code) {
        expected.dataset.action = action.id;
        expected.dataset.code = action.code;
        expected.value = action.code === STARTER.code ? '2 words' : (draft.kind === 'recorder' && action.code === 'return true;' ? 'true' : '');
    }
    const control = by_id('action');
    control.replaceChildren();
    for (const item of actions) {
        control.add(new Option(item.label, item.id));
    }
    control.value = action.id;
    by_id('code').value = action.code;
    if (block_editor) {
        block_editor.refresh();
    }
    by_id('extra-label').value = action.label;
    by_id('extra-label-field').hidden = action.id === PRIMARY_ACTION;
    by_id('remove-action').hidden = action.id === PRIMARY_ACTION;
    by_id('add-action').disabled = actions.length >= MAX_ACTIONS;
    const uses = [];
    for (const place of draft.places) {
        if ((draft.bindings[place] || PRIMARY_ACTION) === action.id) {
            uses.push(PLACES[place]);
        }
    }
    for (const block of draft.layout) {
        if (block.type === 'action_button' && block.action === action.id) {
            uses.push(block.text);
        }
    }
    if (draft.capabilities.includes('external') && (draft.bindings.external || PRIMARY_ACTION) === action.id) {
        uses.push('Website messages');
    }
    by_id('action-uses').textContent = uses.length ? 'Used by · ' + uses.join(', ') : 'No controls use this action yet.';
    const bindings = by_id('bindings');
    bindings.replaceChildren();
    if (actions.length < 2) {
        return;
    }
    const active = draft.capabilities.includes('external') ? [...draft.places, 'external'] : draft.places;
    for (const place of active) {
        const label = document.createElement('label');
        label.textContent = (PLACES[place] || 'Website messages') + ' action';
        const select = document.createElement('select');
        for (const item of actions) {
            select.add(new Option(item.label, item.id));
        }
        select.value = draft.bindings[place] || PRIMARY_ACTION;
        select.addEventListener('change', function () {
            edit({ bindings: { ...draft.bindings, [place]: select.value } });
            bindings.querySelectorAll('select')[active.indexOf(place)].focus();
        });
        label.append(select);
        bindings.append(label);
    }
}

/*
 * line_steps(blocks) -> how many steps work on separate lines
 */
function line_steps(blocks) {
    let count = 0;
    for (const block of blocks || []) {
        if (BLOCKS[block.type].group === 'lines') {
            count++;
        }
    }
    return count;
}

/*
 * apply_blocks(blocks) -> store the selected action's blocks, their code and the access they need
 */
function apply_blocks(blocks) {
    const code = compile_blocks(blocks);
    const before = current_action();
    const patch = selected_action === PRIMARY_ACTION ? { blocks, code } : { actions: draft.actions.slice() };
    const codes = [selected_action === PRIMARY_ACTION ? code : draft.code];
    const used = block_origins(selected_action === PRIMARY_ACTION ? blocks : draft.blocks);
    for (let i = 0; i < draft.actions.length; i++) {
        const own = draft.actions[i].id === selected_action;
        if (own) {
            patch.actions[i] = { ...draft.actions[i], blocks, code };
        }
        codes.push(own ? code : draft.actions[i].code);
        used.push(...block_origins(own ? blocks : draft.actions[i].blocks));
    }
    // Drop only the access and sites that the previous version of this action brought in.
    const needed = needed_capabilities(codes);
    const released = needed_capabilities([before.code]);
    const capabilities = new Set(needed);
    for (const id of draft.capabilities) {
        if (!released.includes(id)) {
            capabilities.add(id);
        }
    }
    const origins = new Set(used);
    const old_origins = block_origins(before.blocks);
    for (const item of (draft.web_origins || '').split(/[\n,]+/)) {
        if (item.trim() && !old_origins.includes(item.trim())) {
            origins.add(item.trim());
        }
    }
    patch.capabilities = [...capabilities];
    patch.web_origins = [...origins].join(', ');
    // A one-line field would squash a pasted list, so a step for lines brings a field that holds them.
    if (line_steps(blocks) > line_steps(before.blocks) && (draft.field_type || 'text') === 'text') {
        patch.field_type = 'multiline';
    }
    edit(patch, true);
}

/*
 * insert_part(type, index) -> add a new component at a position in the layout
 */
function insert_part(type, index) {
    if (draft.layout.length >= 24) {
        status('Remove a component before adding more.');
        return;
    }
    if (COMPONENTS[type].singleton) {
        for (const block of draft.layout) {
            if (block.type === type) {
                status(COMPONENTS[type].label + ' is already in this layout.');
                return;
            }
        }
    }
    const block = make_block(type);
    if (type === 'action_button') {
        block.action = selected_action;
    }
    const layout = draft.layout.slice();
    layout.splice(index, 0, block);
    edit({ layout });
}

/*
 * drop_part(piece, index) -> move a dragged component or insert a new one
 */
function drop_part(piece, index) {
    if (piece.kind === 'new-part') {
        insert_part(piece.value, index);
    } else if (index !== piece.value && index !== piece.value + 1) {
        edit({ layout: moved(draft.layout, piece.value, index) });
        status('Moved to position ' + (index > piece.value ? index : index + 1) + '.');
    }
}

/*
 * arrange_preview() -> let the preview's own components be dragged while arranging is on
 */
function arrange_preview() {
    const form = by_id('preview').querySelector('form');
    const active = arranging && draft.kind !== 'recorder';
    by_id('preview').classList.toggle('arranging', active);
    by_id('arrange').setAttribute('aria-pressed', String(active));
    if (!form || !active) {
        return;
    }
    for (let i = 0; i < form.children.length; i++) {
        const part = form.children[i];
        part.dataset.part = COMPONENTS[draft.layout[i].type].label;
        // Controls are switched off while they can be dragged.
        part.inert = true;
        const handle = document.createElement('div');
        handle.className = 'arrange-part';
        handle.dataset.part = COMPONENTS[draft.layout[i].type].label;
        part.replaceWith(handle);
        handle.append(part);
        make_draggable(handle, 'part', i);
    }
    make_drop_list(form, ['part', 'new-part'], drop_part);
}

/*
 * edit_action(field, value) -> update the selected body or label as a reversible edit
 */
function edit_action(field, value) {
    if (field === 'code') {
        const expected = by_id('task-expected');
        expected.value = value === STARTER.code ? '2 words' : (draft.kind === 'recorder' && value === 'return true;' ? 'true' : '');
        expected.dataset.code = value;
    }
    if (selected_action === PRIMARY_ACTION) {
        edit({ [field]: value }, true, false);
        return;
    }
    const actions = draft.actions.slice();
    for (let i = 0; i < actions.length; i++) {
        if (actions[i].id === selected_action) {
            actions[i] = { ...actions[i], [field]: value };
        }
    }
    edit({ actions }, false, field !== 'code');
}

/*
 * render_components() -> edit, move or remove components by stable ID
 */
function render_components() {
    const list = by_id('components');
    const layout = draft.layout || DEFAULT_LAYOUT;
    const focused = document.activeElement && document.activeElement.dataset.component;
    const focus_control = document.activeElement && document.activeElement.dataset.control;
    list.replaceChildren();
    by_id('add-heading').hidden = true;
    by_id('add-text').disabled = layout.length >= 24;
    let has_heading = false;
    for (let i = 0; i < layout.length; i++) {
        const block = layout[i];
        has_heading = has_heading || block.type === 'heading';
        const row = document.createElement('li');
        const entry = COMPONENTS[block.type];
        row.dataset.part = block.id;
        make_draggable(row, 'part', i);
        const inspect = document.createElement('button');
        inspect.textContent = entry.label;
        inspect.dataset.component = block.id;
        inspect.dataset.control = 'Inspect';
        inspect.onclick = function () {
            for (const item of list.children) {
                item.classList.toggle('selected', item === row);
            }
            const part = by_id('preview').querySelector('form').children[i];
            if (part) {
                part.scrollIntoView({ block: 'nearest' });
                for (const other of part.parentElement.children) {
                    other.classList.toggle('inspected', other === part);
                }
            }
        };
        row.append(inspect);
        if (block.type === 'button' || block.type === 'action_button') {
            const edit_logic = document.createElement('button');
            edit_logic.textContent = 'Edit action';
            edit_logic.onclick = function () {
                selected_action = block.action || draft.bindings[by_id('preview-place').value] || PRIMARY_ACTION;
                refresh_actions();
                const back = by_id('return-part');
                back.hidden = false;
                back.onclick = function () {
                    by_id('logic').open = false;
                    by_id('layout').open = true;
                    for (const control of list.querySelectorAll('button')) {
                        if (control.dataset.component === block.id && control.dataset.control === 'Inspect') {
                            control.focus();
                            control.click();
                            break;
                        }
                    }
                    back.hidden = true;
                };
                by_id('more').open = true;
                by_id('logic').open = true;
                by_id('code').focus();
            };
            row.append(edit_logic);
        }
        if (!entry.singleton) {
            const select_part = document.createElement('input');
            select_part.type = 'checkbox';
            select_part.setAttribute('aria-label', 'Include ' + entry.label + ' ' + (i + 1) + ' in saved group');
            select_part.checked = selected_parts.has(block.id);
            select_part.addEventListener('change', function () {
                if (select_part.checked) {
                    selected_parts.add(block.id);
                } else {
                    selected_parts.delete(block.id);
                }
            });
            row.prepend(select_part);
        }
        if (block.type === 'action_button') {
            const action = document.createElement('select');
            action.setAttribute('aria-label', 'Action for ' + block.text);
            for (const choice of actions_for(draft)) {
                action.add(new Option(choice.label, choice.id));
            }
            action.value = block.action;
            action.addEventListener('change', function () {
                const next = draft.layout.slice();
                next[i] = { ...next[i], action: action.value };
                edit({ layout: next });
            });
            row.append(action);
        }
        for (const key of ['text', 'detail']) {
            if (entry[key] === undefined) {
                continue;
            }
            const field = document.createElement(block.type === 'list' ? 'textarea' : 'input');
            field.setAttribute('aria-label', entry.label + ' ' + key);
            field.maxLength = 500;
            field.value = block[key];
            field.addEventListener('change', function () {
                const next = draft.layout.slice();
                next[i] = { ...next[i], [key]: field.value };
                edit({ layout: next });
            });
            row.append(field);
        }
        if (!entry.singleton && layout.length < 24) {
            const duplicate = document.createElement('button');
            duplicate.textContent = 'Duplicate';
            duplicate.setAttribute('aria-label', 'Duplicate ' + entry.label);
            duplicate.onclick = function () {
                const next = layout.slice();
                const copy = { ...block, id: crypto.randomUUID() };
                next.splice(i + 1, 0, copy);
                edit({ layout: next });
                list.children[i + 1].querySelector('button').focus();
                status(entry.label + ' copied to position ' + (i + 2) + '.');
            };
            row.append(duplicate);
        }
        for (const [direction, offset] of [['Move up', -1], ['Move down', 1], ['Remove', 0]]) {
            if ((offset === 0 && entry.required) ||
                (offset !== 0 && (i + offset < 0 || i + offset >= layout.length))) {
                continue;
            }
            const button = document.createElement('button');
            button.textContent = direction;
            button.setAttribute('aria-label', direction + ' ' + entry.label);
            button.dataset.component = block.id;
            button.dataset.control = direction;
            button.addEventListener('click', function () {
                const next = layout.slice();
                next.splice(i, 1);
                if (offset !== 0) {
                    next.splice(i + offset, 0, block);
                }
                edit({ layout: next });
                if (offset === 0) {
                    const neighbor = list.children[Math.min(i, list.children.length - 1)];
                    neighbor.querySelector('button').focus();
                    status(entry.label + ' removed.');
                } else {
                    list.children[i + offset].querySelector('button').focus();
                    status(entry.label + ' moved to position ' + (i + offset + 1) + '.');
                }
            });
            row.append(button);
        }
        list.append(row);
    }
    by_id('add-heading').hidden = has_heading || layout.length >= 24;
    for (const button of list.querySelectorAll('button')) {
        if (button.dataset.component === focused && button.dataset.control === focus_control) {
            button.focus();
            break;
        }
    }
}

/*
 * update_preview_count() -> reflect temporary collection state
 */
function update_preview_count() {
    const count = (preview_collections.get(project_id) || []).length;
    by_id('preview-count').textContent = count ? count + ' saved in preview' : 'No selections saved';
    by_id('undo-preview').disabled = !count;
}

/*
 * try_action(action, input) -> its result; when it fails, the preview offers help from the AI.
 * The request is only written down: an error can repeat what was typed, so the person sends it.
 */
async function try_action(action, input) {
    by_id('preview-fix').hidden = true;
    try {
        return await run_sample(action.code, input);
    } catch (error) {
        by_id('preview-fix-text').textContent = plain_error(error.message);
        by_id('preview-fix').hidden = false;
        by_id('preview-fix-ask').onclick = function () {
            assistant.ask('"' + action.label + '" stops with this error: ' + error.message + '\nFix it.', false);
        };
        throw error;
    }
}

/*
 * render_preview() -> draw sample controls for the selected browser placement
 */
function render_preview() {
    by_id('preview-fix').hidden = true;
    update_preview_count();
    const preview = by_id('preview');
    const place = by_id('preview-place').value || draft.places[0];
    preview.dataset.place = place;
    preview.hidden = false;
    by_id('surface-shell').hidden = false;
    by_id('preview-site').hidden = true;
    by_id('reopen-popup').hidden = true;
    render_preview_shell({
        frame: by_id('browser-frame'),
        chrome: by_id('frame-chrome'),
        webpage: by_id('frame-webpage'),
        lead: by_id('surface-lead'),
    }, {
        place,
        name: draft.name,
        sample: draft.sample,
        scope: draft.scope,
        shortcut_key: draft.shortcut_key,
    });
    const strip = by_id('place-strip');
    strip.replaceChildren();
    const strip_places = draft.kind === 'recorder' ? draft.places : Object.keys(PLACES);
    for (const item of strip_places) {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = 'place-pill';
        pill.setAttribute('aria-pressed', String(item === place));
        if (draft.places.includes(item)) {
            const dot = document.createElement('span');
            dot.className = 'dot';
            pill.append(dot);
        }
        pill.append(PLACEMENT_META[item] ? PLACEMENT_META[item].short : PLACES[item]);
        pill.onclick = function () {
            by_id('preview-place').value = item;
            render_preview();
        };
        strip.append(pill);
    }
    const adopt = by_id('preview-adopt');
    const is_enabled = draft.places.includes(place);
    adopt.hidden = is_enabled || draft.kind === 'recorder';
    if (!adopt.hidden) {
        by_id('preview-adopt-text').textContent = 'Previewing as ' + PLACES[place] + ' (not enabled yet)';
        const enable_btn = by_id('enable-preview-place');
        enable_btn.textContent = 'Use ' + PLACES[place];
        enable_btn.onclick = function () {
            const next = draft.places.slice();
            if (place === 'popup' && next.includes('toolbar')) {
                next.splice(next.indexOf('toolbar'), 1);
            } else if (place === 'toolbar' && next.includes('popup')) {
                next.splice(next.indexOf('popup'), 1);
            }
            if (!next.includes(place)) {
                next.push(place);
            }
            edit({ places: next }, true);
            status(PLACES[place] + ' added to extension.');
        };
    }
    by_id('preview-hint').textContent = draft.kind === 'recorder' ?
        'Install the extension to record on your site.' :
        'Test input stays in the preview. Install the extension to use browser features.';
    if (draft.kind === 'recorder') {
        preview.replaceChildren();
        const scope = document.createElement('div');
        preview.append(scope);
        let saved;
        mount_recorder(scope, {
            read: async function () { return saved; },
            write: async function (key, value) { saved = value; },
            remove: async function () { saved = null; },
        }, draft.name, true, false, null, draft.automation);
        return;
    }
    if (place === 'menu' || place === 'shortcut' || place === 'toolbar') {
        const field = preview.querySelector('form input, form textarea, form select');
        if (field) {
            field.addEventListener('input', function () {
                const mark = by_id('frame-webpage').querySelector('mark');
                if (mark) {
                    mark.textContent = field.value.trim() || 'hello moss';
                }
            });
        }
    }
    const action = current_action(draft.bindings[place] || PRIMARY_ACTION);
    const hints = {
        popup: 'Click outside the preview to close the popup. Reopen it to try again.',
        panel: 'The side panel stays open while you use the page.',
        page: 'This panel appears only on pages matching ' + draft.scope + '.',
        options: 'Try a preference here. It is shared across this project’s previews.',
        newtab: 'Installing this extension replaces Chrome’s new tab page. Disable it to restore the previous page.',
        menu: 'Type a selection below to simulate a right-click action.',
        shortcut: 'Simulate the shortcut with selected text. Chrome assigns the actual shortcut after installation.',
        toolbar: 'Simulate clicking the extension icon with the current selection.',
        alarm: 'Simulate one scheduled run. The installed action runs every 15 minutes with the exported initial value.',
    };
    by_id('preview-site').hidden = place !== 'page';
    if (place === 'page') {
        by_id('preview-url').value = draft.scope.replace('://*.', '://').replace('*', 'example');
        by_id('preview-url').dispatchEvent(new Event('input'));
    }
    by_id('preview-hint').textContent = hints[place] || by_id('preview-hint').textContent;
    const input_key = project_id + ':' + (draft.places.includes('options') ? 'preference' : place);
    const example = preview_inputs.get(input_key);
    const spec = { ...draft, label: action.label };
    if (example !== undefined && (place === 'panel' || draft.places.includes('options'))) {
        spec.sample = example;
    }
    render_view(preview, spec, async function (input, id) {
        if (place === 'alarm') {
            input.text = draft.sample;
        }
        if (place === 'menu' && !input.text.trim()) {
            return 'Select some text first.';
        }
        return try_action(current_action(id || action.id), input);
    });
    if (['shortcut', 'toolbar', 'alarm'].includes(place)) {
        const field = preview.querySelector('form input, form textarea, form select');
        const button = preview.querySelector('button[type=submit], form > button');
        if (place === 'alarm') {
            field.disabled = true;
            button.textContent = 'Run scheduled task now';
        } else {
            button.textContent = place === 'shortcut' ? 'Try shortcut' : 'Click toolbar icon';
        }
    }
    if (place === 'panel' || draft.places.includes('options')) {
        const field = preview.querySelector('form input, form textarea, form select');
        field.addEventListener('input', function () {
            preview_inputs.set(input_key, field.type === 'checkbox' ? String(field.checked) : field.value);
        });
    }
    arrange_preview();
}

/*
 * download(name, content, type) -> save generated source or extension locally
 */
function download(name, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
}

/*
 * create_project(starter, site) — open a new extension made from a starter; site is the
 * origin it is for, or ''
 */
function create_project(starter, site) {
    const fresh = template_source(starter, STARTER);
    if (fresh.places.includes('page') && /^https?:\/\/[a-z0-9][a-z0-9.-]*(:[0-9]+)?$/i.test(site)) {
        fresh.scope = site.replace(/:[0-9]+$/, '') + '/*';
    }
    const spec = validate_studio(fresh);
    const id = add_project();
    projects = project_ids();
    switch_project(id);
    save_draft(spec, true);
    by_id('preview-place').value = spec.places[0];
    render_preview();
}

let came = null; // what the New window just made: { id, prior, source, site, step }

/*
 * create_from_new(starter, site, step) — create_project, and remember the way back
 */
function create_from_new(starter, site, step) {
    const prior = project_id;
    create_project(starter, site);
    came = { id: project_id, prior, source: JSON.stringify(draft), site, step };
}

/*
 * go_back() — to the New window when the open draft was just made there, otherwise to Extensions. A
 * draft that nobody changed has done its job, so it goes; any other stays in Extensions.
 */
function go_back() {
    const building = document.querySelector('.is-building') !== null;
    if (building && panel_tab === 0 && !confirm('The AI is still writing. Go back and lose its answer?')) {
        return; // in the side panel Chrome asks this itself
    }
    const made = came !== null && came.id === project_id ? came : null;
    if (made !== null && !building && JSON.stringify(draft) === made.source) {
        switch_project(made.prior);
        remove_project(made.id);
    }
    if (panel_tab !== 0) {
        void open_new();
    } else if (made !== null) {
        location.href = 'index.html?new=' + encodeURIComponent(made.site) + '&step=' + made.step;
    } else {
        location.href = '../dashboard/index.html';
    }
}

/*
 * open_code(code, view, empty) — save a website extension and open it, on the Blocks tab for '&blocks': switched off in the code editor, or
 * switched on next to its website when this is the side panel. empty: it does nothing yet
 */
async function open_code(code, view = '', empty = false) {
    if (panel_tab !== 0) {
        await request_permissions_for(code); // first await: keeps the press
    }
    const script = await put_script({ id: new_id(), code, enabled: panel_tab !== 0 && !export_only(code), created_at: Date.now() });
    remember_made(script.id, script.code, empty);
    const page = 'script.html?id=' + encodeURIComponent(script.id);
    if (panel_tab !== 0 && parse_meta(code).meta.sandbox === 'extension') {
        // It works in the background, so this website has nothing to show. Studio has all of it.
        await chrome.tabs.create({ url: 'src/studio/' + page });
        window.close();
        return;
    }
    if (panel_tab !== 0) {
        // Chrome opens this address when the person comes back to the website's tab.
        await chrome.sidePanel.setOptions({ tabId: panel_tab, path: 'src/studio/' + page + '&tab=' + panel_tab + view, enabled: true });
    }
    location.href = page + (panel_tab !== 0 ? '&tab=' + panel_tab : '') + view;
}

/*
 * accept_code(code) — use a website extension the AI made. The empty draft that New
 * extension opened for the request has done its job, so it goes.
 */
async function accept_code(code) {
    const blank = validate_studio(template_source('blank', STARTER));
    const untouched = project_id !== 'original' && draft.name === blank.name && draft.code === blank.code;
    const used = project_id;
    await open_code(code);
    if (untouched) {
        remove_project(used);
    }
}

/*
 * open_project(id) — open a draft; one whose draft is gone comes back from its running copy
 */
async function open_project(id) {
    if (!projects.includes(id)) {
        let spec = null;
        for (const entry of Object.values(await load_studio_apps())) {
            spec = entry.studio_id === id ? entry.spec : spec;
        }
        if (spec === null) {
            throw new Error('Its draft was deleted.');
        }
        if (projects.length >= MAX_PROJECTS) {
            throw new Error('You have ' + MAX_PROJECTS + ' drafts. Delete one in Home to make room.');
        }
        localStorage.setItem(PROJECT_STORAGE, JSON.stringify([...projects, id]));
        localStorage.setItem(project_key(id), JSON.stringify(spec));
        projects = project_ids();
    }
    switch_project(id);
}

/*
 * run_in_moss() -> install the current Studio project into Moss and open its live view
 */
async function run_in_moss() {
    const button = by_id('run-in-moss');
    button.disabled = true;
    const snapshot = { ...draft };
    for (const field of FIELDS) {
        snapshot[field] = by_id(field).value;
    }
    try {
        validate_studio(snapshot);
        for (const action of actions_for(snapshot)) {
            try {
                await run_sample(action.code, { text: '' }, true);
            } catch (error) {
                throw new Error(action.label + ': ' + error.message);
            }
        }
        const installed = await install_studio_in_moss(project_id, snapshot);
        status('It is on. Opening it…');
        const url = 'live.html?app=' + encodeURIComponent(installed.app_id);
        location.href = url;
    } catch (error) {
        status(error.message);
    } finally {
        button.disabled = false;
    }
}

/*
 * export_draft(format) -> check syntax and download a standalone ZIP or editable project
 */
async function export_draft(format) {
    const buttons = [by_id('export'), by_id('export-project')];
    for (const button of buttons) {
        button.disabled = true;
    }
    const snapshot = { ...draft };
    for (const field of FIELDS) {
        snapshot[field] = by_id(field).value;
    }
    try {
        const built = compile_studio(snapshot);
        for (const action of actions_for(snapshot)) {
            try {
                await run_sample(action.code, { text: '' }, true);
            } catch (error) {
                throw new Error(action.label + ': ' + error.message);
            }
        }
        let files = built.files;
        if (format !== 'project') {
            files = with_icons(built.files, await png_icons(seed_for(project_id, await load_looks())));
        } else {
            files = [
                { path: 'moss.json', content: JSON.stringify(built.project, null, 4) + '\n' },
                { path: 'studio.json', content: JSON.stringify(snapshot, null, 4) + '\n' },
                ...built.files.slice(1),
            ];
        }
        download(slugify(snapshot.name) + (format === 'project' ? '-project.zip' : '-extension.zip'),
            zip(files, new Date(1980, 0, 1)), 'application/zip');
        try {
            localStorage.setItem(project_key(project_id) + ':access', JSON.stringify(built.manifest));
        } catch (error) {
            status('Downloaded. The access comparison could not be saved.');
            return;
        }
        status(format === 'project' ? 'Project downloaded. Extract it and build moss.json with the Moss CLI.' :
            'Extension downloaded. Extract the ZIP and load its folder from chrome://extensions.');
    } catch (error) {
        status(error.message);
    } finally {
        for (const button of buttons) {
            button.disabled = false;
        }
    }
}

/*
 * install_layouts() -> save and reuse presentation without reusing project logic or permissions
 */
function install_layouts() {
    const select = by_id('saved-layout');
    const apply = by_id('apply-layout');
    let layouts = [];
    try {
        const list = JSON.parse(localStorage.getItem(LAYOUT_STORAGE) || '[]');
        if (Array.isArray(list)) {
            layouts = list.slice(0, 24);
        }
    } catch (error) {
        status('Saved layouts could not be read.');
    }

    /*
     * options(selected) -> refresh the saved layout selector
     */
    function options(selected = '') {
        select.replaceChildren(new Option('Choose a layout…', ''));
        for (let i = 0; i < layouts.length; i++) {
            select.add(new Option(layouts[i].name, String(i)));
        }
        select.value = selected;
        apply.disabled = selected === '';
    }

    options();
    select.addEventListener('change', function () { apply.disabled = select.value === ''; });
    by_id('save-layout').addEventListener('click', function () {
        try {
            const spec = validate_studio(draft);
            const entry = { name: spec.name };
            for (const field of LAYOUT_FIELDS) {
                entry[field] = spec[field];
            }
            const next = [entry];
            for (const saved of layouts) {
                if (saved.name !== entry.name && next.length < 24) {
                    next.push(saved);
                }
            }
            localStorage.setItem(LAYOUT_STORAGE, JSON.stringify(next));
            layouts = next;
            options('0');
            status('Layout saved.');
        } catch (error) {
            status('Could not save the layout. ' + error.message);
        }
    });
    apply.addEventListener('click', function () {
        try {
            const saved = layouts[Number(select.value)];
            const patch = {};
            for (const field of LAYOUT_FIELDS) {
                patch[field] = saved[field] === undefined ? draft[field] : saved[field];
            }
            patch.layout = [];
            for (const block of saved.layout) {
                patch.layout.push({ ...block, id: crypto.randomUUID() });
            }
            edit(validate_studio({ ...draft, ...patch }), true);
            status('Layout applied.');
        } catch (error) {
            status('Could not apply this layout. ' + error.message);
        }
    });
}

/*
 * install_groups() -> save selected reusable components and insert fresh instances
 */
function install_groups() {
    const select = by_id('saved-group');
    const insert = by_id('insert-group');
    let groups = [];
    try {
        const stored = JSON.parse(localStorage.getItem(GROUP_STORAGE) || '[]');
        if (Array.isArray(stored)) {
            groups = stored.slice(0, 24);
        }
    } catch (error) {
        status('Saved groups could not be read.');
    }

    /*
     * options(value) -> refresh the saved group picker
     */
    function options(value = '') {
        select.replaceChildren(new Option('Choose a group…', ''));
        for (let i = 0; i < groups.length; i++) {
            select.add(new Option(groups[i].name, String(i)));
        }
        select.value = value;
        insert.disabled = !value;
        by_id('download-group').disabled = !value;
    }

    options();
    select.addEventListener('change', function () {
        insert.disabled = !select.value;
        by_id('download-group').disabled = !select.value;
    });
    by_id('download-group').onclick = function () {
        const group = groups[Number(select.value)];
        download('moss-group.json', JSON.stringify({ version: 1, ...group }, null, 4), 'application/json');
    };
    by_id('import-group').onchange = async function (event) {
        try {
            const file = event.target.files[0];
            if (!file || file.size > 50000) {
                throw new Error('Choose a group under 50 KB.');
            }
            const source = JSON.parse(await file.text());
            if (source.version !== 1 || typeof source.name !== 'string' || !source.name.trim() ||
                source.name.length > 80 || !Array.isArray(source.blocks) || !source.blocks.length || groups.length >= 24) {
                throw new Error('Choose a valid group and leave room in your library.');
            }
            const blocks = [];
            const ids = new Set();
            for (const block of source.blocks) {
                if (!block || !Object.hasOwn(COMPONENTS, block.type) || COMPONENTS[block.type].singleton ||
                    typeof block.id !== 'string' || ids.has(block.id)) {
                    throw new Error('Each reusable part needs a unique ID.');
                }
                ids.add(block.id);
                const part = make_block(block.type);
                for (const key of ['text', 'detail']) {
                    if (Object.hasOwn(part, key)) {
                        part[key] = block[key];
                    }
                }
                if (block.type === 'action_button') {
                    part.action = block.action;
                }
                blocks.push(part);
            }
            validate_studio({ ...draft, layout: [...DEFAULT_LAYOUT, ...blocks] });
            const next = [{ name: source.name, blocks }, ...groups];
            localStorage.setItem(GROUP_STORAGE, JSON.stringify(next));
            groups = next;
            options('0');
            status('Group imported.');
        } catch (error) {
            status(error.message);
        } finally {
            event.target.value = '';
        }
    };
    by_id('save-group').addEventListener('click', function () {
        const name = by_id('group-name').value.trim();
        const blocks = [];
        for (const block of draft.layout) {
            if (selected_parts.has(block.id) && !COMPONENTS[block.type].singleton) {
                blocks.push(block);
            }
        }
        if (!name || !blocks.length) {
            status('Name the group and select one or more reusable components.');
            return;
        }
        const next = [{ name, blocks }];
        for (const group of groups) {
            if (group.name !== name && next.length < 24) {
                next.push(group);
            }
        }
        try {
            localStorage.setItem(GROUP_STORAGE, JSON.stringify(next));
            groups = next;
            selected_parts.clear();
            render_components();
            options('0');
            status('Group saved.');
        } catch (error) {
            status('Could not save this group.');
        }
    });
    insert.addEventListener('click', function () {
        const group = groups[Number(select.value)];
        if (!group || !Array.isArray(group.blocks) || draft.layout.length + group.blocks.length > 24) {
            status('This group does not fit. Remove components before inserting it.');
            return;
        }
        const layout = draft.layout.slice();
        for (const block of group.blocks) {
            layout.push({ ...block, id: crypto.randomUUID() });
        }
        try {
            edit(validate_studio({ ...draft, layout }), true);
            status('Group inserted.');
        } catch (error) {
            status(error.message);
        }
    });
}

/*
 * start() -> wire the local Studio editor
 */
function start() {
    chrome.storage.local.get('settings').then(function (stored) {
        const settings = stored.settings || {};
        document.documentElement.dataset.theme = settings['editor.theme'] || 'auto';
    });
    for (const item of document.querySelectorAll('[data-glyph]')) {
        item.prepend(glyph(item.dataset.glyph));
    }
    const menu = by_id('files');
    document.addEventListener('click', function (event) {
        if (!menu.contains(event.target) || event.target.closest('button')) {
            menu.open = false;
        }
    });
    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && menu.open) {
            menu.open = false;
            menu.querySelector('summary').focus();
        }
    });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('@scope (#preview) {\n' + VIEW_CSS + '\n}');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    try {
        projects = project_ids();
        const active = localStorage.getItem(PROJECT_ACTIVE);
        if (projects.includes(active)) {
            project_id = active;
        }
        saved_source = localStorage.getItem(project_key(project_id));
        draft = load_draft(project_id);
    } catch (error) {
        status('The saved draft could not be opened.');
    }
    let pending_places = null;
    const review = by_id('placement-review');
    by_id('cancel-places').onclick = function () {
        pending_places = null;
        review.hidden = true;
        for (const input of by_id('places').querySelectorAll('input')) {
            input.checked = draft.places.includes(input.value);
        }
    };
    by_id('apply-places').onclick = function () {
        if (!pending_places) {
            return;
        }
        const places = pending_places;
        pending_places = null;
        review.hidden = true;
        const last = places[places.length - 1];
        edit({ places });
        by_id('preview-place').value = last;
        render_preview();
    };
    for (const [place, placement] of Object.entries(PLACEMENTS)) {
        const label = document.createElement('label');
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.value = place;
        checkbox.setAttribute('aria-label', placement.label);
        checkbox.addEventListener('change', function () {
            const places = new Set(pending_places || draft.places);
            if (checkbox.checked) {
                if ((place === 'popup' && places.has('toolbar')) || (place === 'toolbar' && places.has('popup'))) {
                    checkbox.checked = false;
                    status('Toolbar popup and Toolbar click share the extension icon. Clear the current choice first.');
                    return;
                }
                places.add(place);
            } else {
                places.delete(place);
            }
            if (!places.size) {
                checkbox.checked = true;
                status('Keep at least one placement.');
                return;
            }
            pending_places = [...places];
            review.hidden = false;
            const names = [];
            for (const id of pending_places) {
                names.push(PLACES[id]);
            }
            try {
                const next = compile_studio({ ...draft, places: pending_places });
                const grants = [...next.access.values()];
                by_id('placement-diff').textContent = names.join(' · ') + '\n' +
                    (grants.length ? grants.join(' ') : 'No browser permissions needed.');
            } catch (error) {
                by_id('placement-diff').textContent = error.message;
            }
        });
        const text = document.createElement('span');
        text.textContent = placement.label;
        const hint = document.createElement('small');
        hint.textContent = placement.hint;
        text.append(hint);
        label.append(checkbox, text);
        by_id('places').append(label);
    }
    for (const field of FIELDS) {
        const control = by_id(field);
        control.value = draft[field] || (field === 'release' ? '1.0.0' : '');
        control.addEventListener('change', function () { edit({ [field]: control.value }, false, field !== 'code'); });
    }
    const code = by_id('code');
    code.addEventListener('change', function () { edit_action('code', code.value); });
    code.addEventListener('keydown', function (event) {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
            event.preventDefault();
            code.blur();
            by_id('test-action').click();
        }
    });
    by_id('test-action').addEventListener('click', async function () {
        try {
            const action = current_action();
            const text = by_id('test-input').value;
            const value = await run_sample(action.code, { text });
            const expected = by_id('task-expected').value;
            const comparison = expected ? (value === expected ? 'Matches expected result' : 'Expected ' + expected) : '';
            by_id('test-result').textContent = comparison;
            by_id('last-result').textContent = 'Last successful result · ' + value;
        } catch (error) {
            by_id('test-result').textContent = error.message;
        }
    });
    by_id('action').addEventListener('change', function (event) {
        selected_action = event.target.value;
        refresh_actions();
    });
    by_id('extra-label').addEventListener('change', function (event) {
        edit_action('label', event.target.value);
    });
    by_id('add-action').addEventListener('click', function () {
        selected_action = crypto.randomUUID();
        edit({ actions: [...draft.actions, { id: selected_action, label: 'New action', code: 'return input.text;' }] });
        by_id('extra-label').focus();
    });
    by_id('remove-action').addEventListener('click', function () {
        const bound = [];
        for (const [place, id] of Object.entries(draft.bindings)) {
            if (id === selected_action && (draft.places.includes(place) || (place === 'external' && draft.capabilities.includes('external')))) {
                bound.push(PLACES[place] || 'Website messages');
            }
        }
        for (const block of draft.layout) {
            if (block.type === 'action_button' && block.action === selected_action) {
                bound.push(block.text);
            }
        }
        if (bound.length) {
            status('Choose a different action for ' + bound.join(', ') + ' before removing it.');
            return;
        }
        const actions = [];
        const bindings = {};
        for (const action of draft.actions) {
            if (action.id !== selected_action) {
                actions.push(action);
            }
        }
        for (const [place, id] of Object.entries(draft.bindings)) {
            if (id !== selected_action) {
                bindings[place] = id;
            }
        }
        selected_action = PRIMARY_ACTION;
        edit({ actions, bindings });
        by_id('action').focus();
    });
    const choices_field = by_id('choices');
    choices_field.value = draft.choices.join('\n');
    choices_field.addEventListener('change', function () {
        const choices = [];
        for (const line of choices_field.value.split('\n')) {
            if (line.trim()) {
                choices.push(line.trim());
            }
        }
        edit({ choices });
    });
    for (const [id, capability] of Object.entries(CAPABILITIES)) {
        const label = document.createElement('label');
        label.className = 'capability';
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.value = id;
        checkbox.addEventListener('change', function () {
            const enabled = new Set(draft.capabilities);
            if (checkbox.checked) {
                enabled.add(id);
            } else {
                enabled.delete(id);
            }
            edit({ capabilities: [...enabled] });
            if (id === 'image_rule' && checkbox.checked) {
                by_id('image_url').focus();
            }
        });
        const detail = document.createElement('small');
        detail.textContent = capability.detail +
            (capability.permission ? ' Access: ' + capability.permission + '.' : ' Access: the HTTPS origin you enter.');
        label.append(checkbox, capability.label, detail);
        by_id(capability.advanced ? 'advanced-choices' : 'capability-choices').append(label);
    }
    for (const [id, field] of [['automation-device', 'device'], ['automation-companion', 'companion'], ['automation-note', 'note']]) {
        const control = by_id(id);
        control.addEventListener('change', function () {
            const value = field === 'device' ? control.checked : control.value.trim();
            edit({ automation: { ...draft.automation, [field]: value } });
        });
    }
    const starter = by_id('starter');
    for (const [id, entry] of Object.entries(TEMPLATES)) {
        starter.add(new Option(entry.title, id));
    }
    starter.addEventListener('change', function () {
        if (starter.value) {
            const choice = starter.value;
            replace_project(validate_studio(template_source(choice, STARTER)));
            starter.value = '';
        }
    });
    const catalog = by_id('catalog');
    const insert = by_id('insert-part');
    const search = by_id('part-search');
    /*
     * refresh_catalog() -> list matching reusable parts
     */
    function refresh_catalog() {
        const wanted = search.value.trim().toLowerCase();
        const previous = catalog.value;
        catalog.replaceChildren(new Option('Choose a part…', ''));
        for (const [id, entry] of Object.entries(COMPONENTS)) {
            if (!entry.required && id !== 'heading' && entry.label.toLowerCase().includes(wanted)) {
                catalog.add(new Option(entry.label, id));
            }
        }
        for (const [id, entry] of Object.entries(PARTS)) {
            if (entry.label.toLowerCase().includes(wanted)) {
                catalog.add(new Option(entry.label, id));
            }
        }
        catalog.value = previous;
        if (!catalog.value) {
            catalog.selectedIndex = 0;
        }
        insert.disabled = !catalog.value;
    }
    search.addEventListener('input', refresh_catalog);
    refresh_catalog();
    catalog.addEventListener('change', function () { insert.disabled = !catalog.value; });
    insert.addEventListener('click', function () {
        const part = PARTS[catalog.value];
        const types = part ? part.types : [catalog.value];
        const layout = draft.layout.slice();
        if (layout.length + types.length > 24) {
            status('Remove a component before adding more. Each layout can contain up to 24.');
            return;
        }
        for (const type of types) {
            if (COMPONENTS[type].singleton) {
                let existing = false;
                for (const block of layout) {
                    existing = existing || block.type === type;
                }
                if (existing) {
                    status(COMPONENTS[type].label + ' is already in this layout.');
                    return;
                }
            }
            const block = make_block(type);
            if (type === 'action_button') {
                block.action = selected_action;
            }
            layout.push(block);
        }
        edit({ layout });
    });
    by_id('add-text').addEventListener('click', function () {
        edit({ layout: [...draft.layout, { id: crypto.randomUUID(), type: 'text', text: 'Add a short instruction.' }] });
    });
    for (const preset of by_id('scope-presets').querySelectorAll('button')) {
        preset.onclick = function () {
            by_id('scope').value = preset.dataset.scope;
            edit({ scope: preset.dataset.scope });
        };
    }
    const lego_bricks = by_id('lego-bricks');
    for (const [type, label] of [
        ['action_button', '+ Button'],
        ['text', '+ Text'],
        ['section', '+ Section'],
        ['list', '+ Checklist'],
        ['search_list', '+ Search'],
        ['note', '+ Note'],
        ['toast', '+ Toast'],
        ['confirm', '+ Confirm'],
    ]) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'lego-chip';
        chip.textContent = label;
        chip.onclick = function () {
            insert_part(type, draft.layout.length);
        };
        make_draggable(chip, 'new-part', type);
        lego_bricks.append(chip);
    }
    by_id('add-heading').addEventListener('click', function () {
        edit({ layout: [{ id: crypto.randomUUID(), type: 'heading' }, ...draft.layout] });
    });
    const proposed = by_id('proposed-code');
    const accept = by_id('accept-code');
    const comparison = by_id('comparison');
    let reviewed = null;
    proposed.oninput = function () {
        reviewed = null;
        accept.disabled = true;
        comparison.textContent = '';
    };
    by_id('compare').onclick = async function () {
        const action = current_action();
        const candidate = proposed.value;
        const project = project_id;
        const sample = draft.kind === 'recorder' ? '{"step":1,"x":100,"y":100}' : 'hello moss';
        accept.disabled = true;
        reviewed = null;
        try {
            const original = await run_sample(action.code, { text: sample }, false, true);
            const next = await run_sample(candidate, { text: sample }, false, true);
            if (project === project_id && current_action().id === action.id && current_action().code === action.code && proposed.value === candidate) {
                comparison.textContent = 'Current · ' + original + '\nProposed · ' + next;
                reviewed = { project, action, candidate };
                accept.disabled = false;
            }
        } catch (error) {
            comparison.textContent = error.message;
        }
    };
    accept.onclick = function () {
        if (reviewed && reviewed.project === project_id && current_action().id === reviewed.action.id &&
            current_action().code === reviewed.action.code && proposed.value === reviewed.candidate) {
            edit_action('code', proposed.value);
            by_id('code').value = proposed.value;
            proposed.value = '';
            proposed.oninput();
        } else {
            status('The action changed. Compare again.');
        }
    };
    by_id('task').addEventListener('click', async function () {
        try {
            const action = current_action();
            const expected = by_id('task-expected').value.trim();
            if (!expected) {
                status('Enter the expected result for the synthetic sample before copying.');
                by_id('task-expected').focus();
                return;
            }
            const sample = draft.kind === 'recorder' ? '{"step":1,"x":100,"y":100}' : 'hello moss';
            await navigator.clipboard.writeText('Edit action ' + action.id + ' in studio.json.\n' +
                'Synthetic input.text = ' + JSON.stringify(sample) + '\nExpected result = ' + JSON.stringify(expected) +
                '\nRun node tools/moss.js check studio.json, then preview the same input in Studio.');
            status('Action task copied.');
        } catch (error) {
            status('Clipboard access was unavailable.');
        }
    });
    by_id('select-quote').onclick = function () {
        const selection = window.getSelection();
        selection.selectAllChildren(by_id('sample-quote'));
    };
    by_id('save-quote').onclick = async function () {
        const selection = window.getSelection();
        const paragraph = by_id('sample-quote');
        if (!selection.rangeCount || !paragraph.contains(selection.anchorNode) || !paragraph.contains(selection.focusNode)) {
            status('Select some text from the sample paragraph first.');
            return;
        }
        try {
            const action = current_action(draft.bindings.menu || PRIMARY_ACTION);
            const result = await run_sample(action.code, { text: selection.toString() });
            status(result);
            by_id('preview-place').value = 'panel';
            render_preview();
        } catch (error) {
            status(error.message);
        }
    };
    by_id('reset-preview').onclick = function () {
        preview_collections.set(project_id, []);
        render_preview();
        status('Preview collection cleared.');
    };
    by_id('undo-preview').onclick = function () {
        const entries = preview_collections.get(project_id) || [];
        preview_collections.set(project_id, entries.slice(1));
        render_preview();
        status(entries.length ? 'Last preview selection removed.' : 'No preview selections.');
    };
    by_id('preview-url').oninput = function () {
        let matches = false;
        try {
            const url = new URL(by_id('preview-url').value);
            matches = recorder_scope_test(draft.scope, url);
        } catch (error) {
            matches = false;
        }
        by_id('preview').hidden = !matches;
        by_id('site-result').textContent = matches ? 'This page matches.' : 'The panel stays hidden on this page.';
    };
    by_id('preview-place').addEventListener('change', render_preview);
    const canvas = document.querySelector('.canvas');
    const reopen = by_id('reopen-popup');
    canvas.addEventListener('click', function (event) {
        const backdrop = event.target === canvas || event.target === by_id('frame-viewport') || event.target === by_id('frame-webpage');
        if (backdrop && by_id('preview-place').value === 'popup' && draft.kind !== 'recorder') {
            by_id('surface-shell').hidden = true;
            by_id('preview').hidden = true;
            reopen.hidden = false;
            reopen.focus();
        }
    });
    reopen.onclick = render_preview;
    by_id('undo').addEventListener('click', function () {
        if (undo.length) {
            redo.push(draft);
            save_draft(undo.pop(), true);
        }
    });
    by_id('redo').addEventListener('click', function () {
        if (redo.length) {
            undo.push(draft);
            save_draft(redo.pop(), true);
        }
    });
    by_id('recovery').onclick = function () {
        const list = by_id('versions');
        list.replaceChildren();
        const versions = JSON.parse(localStorage.getItem(project_key(project_id) + ':history') || '[]');
        for (const version of versions) {
            const row = document.createElement('div');
            const restore = document.createElement('button');
            restore.className = 'btn';
            restore.textContent = 'Restore ' + new Date(version.saved).toLocaleString();
            restore.onclick = function () {
                try {
                    replace_project(validate_studio(JSON.parse(version.source)));
                    by_id('recovery-dialog').close();
                } catch (error) {
                    status(error.message);
                }
            };
            const copy = document.createElement('button');
            copy.className = 'btn';
            copy.textContent = 'Download';
            copy.onclick = function () {
                download('studio.json', version.source, 'application/json');
            };
            row.append(restore, copy);
            list.append(row);
        }
        if (!versions.length) {
            list.textContent = 'No earlier versions yet.';
        }
        by_id('recovery-dialog').showModal();
    };
    by_id('source').addEventListener('click', function () {
        download('studio.json', JSON.stringify(draft, null, 4) + '\n', 'application/json');
    });
    by_id('file').addEventListener('change', async function (event) {
        menu.open = false;
        try {
            const file = event.target.files[0];
            if (file && file.size <= 150000) {
                const text = await file.text();
                const source = JSON.parse(text);
                if (source && Number.isInteger(source.version) && source.version > 1 && !Object.hasOwn(source, 'origin')) {
                    by_id('future-text').textContent = text;
                    by_id('future-copy').onclick = function () {
                        download(file.name, file, 'application/json');
                    };
                    by_id('future-project').showModal();
                } else if (source && Object.hasOwn(source, 'origin') && source.version === 2) {
                    status('This recipe is for Moss Personal. Open it there.');
                } else if (source && Object.hasOwn(source, 'origin')) {
                    const recipe = read_recipe(source);
                    by_id('recipe-name').textContent = recipe.name;
                    by_id('recipe-scope').textContent = recipe.origin;
                    by_id('recipe-kind').textContent = recipe.kind === 'stories' ? 'Hide trending stories' : 'Hide recommended lessons';
                    for (const id of ['recipe-build', 'recipe-reading']) {
                        by_id(id).onclick = async function () {
                            const response = await fetch(chrome.runtime.getURL('personal/target.js'));
                            const files = compile_recipe(recipe, await response.text(), id === 'recipe-reading');
                            download('moss-site.zip', zip(files, new Date(1980, 0, 1)), 'application/zip');
                            by_id('recipe-review').close();
                            status('Downloaded for ' + recipe.origin + '. Review the site grant before installing.');
                        };
                    }
                    by_id('recipe-review').showModal();
                } else {
                    replace_project(validate_studio(source));
                }
            } else if (file) {
                throw new Error('Source file exceeds 150 KB.');
            }
        } catch (error) {
            status(error.message);
        } finally {
            event.target.value = '';
        }
    });
    const delivery = by_id('delivery');
    by_id('deliver').onclick = function () {
        try {
            const manifest = compile_studio(draft).manifest;
            by_id('manifest-json').textContent = JSON.stringify(manifest, null, 2);
            const last = JSON.parse(localStorage.getItem(project_key(project_id) + ':access') || 'null');
            const changes = [];
            if (last) {
                for (const field of ['permissions', 'optional_permissions', 'host_permissions', 'optional_host_permissions', 'content_scripts', 'externally_connectable']) {
                    const before = JSON.stringify(last[field] || []);
                    const after = JSON.stringify(manifest[field] || []);
                    if (before !== after) {
                        changes.push(field + ' · ' + before + ' → ' + after);
                    }
                }
            }
            by_id('access-changes').textContent = last ? changes.join('\n') || 'Access matches the previous build.' : 'First build for this project.';
        } catch (error) {
            by_id('manifest-json').textContent = error.message;
            by_id('access-changes').textContent = '';
        }
        by_id('delivery-access').replaceChildren(by_id('access').cloneNode(true));
        by_id('delivery-access').firstChild.removeAttribute('id');
        delivery.showModal();
    };
    by_id('export-source').onclick = function () {
        delivery.close();
        by_id('source').click();
    };
    by_id('run-in-moss').addEventListener('click', function () {
        void run_in_moss();
    });
    by_id('export').addEventListener('click', function () {
        delivery.close();
        void export_draft('extension');
    });
    by_id('export-project').addEventListener('click', function () { delivery.close(); void export_draft('project'); });
    by_id('export-moss').addEventListener('click', async function () {
        delivery.close();
        const snapshot = draft;
        try {
            const action = current_action(snapshot.bindings.page || PRIMARY_ACTION);
            await run_sample(action.code, { text: '' }, true);
            download('studio-page.moss', studio_userscript(snapshot), 'text/plain');
            status('Import studio-page.moss from Home to use it inside Moss.');
        } catch (error) {
            status(error.message);
        }
    });
    by_id('project').addEventListener('change', function (event) {
        const value = event.target.value;
        event.target.value = project_id;
        if (open_choice(value)) {
            return;
        }
        try {
            switch_project(value);
        } catch (error) {
            event.target.value = project_id;
            status('Could not open this draft. ' + error.message);
        }
    });
    const starts = install_new({
        beside: panel_tab,
        create: create_from_new,
        create_site: function (recipe, site) { return open_code(recipe_code(recipe, site)); },
        create_blocks: function (name) { void open_code(new_blocks(name), '&blocks', true); },
        create_reading: function (preset) { return open_code(new_reading(preset), '&blocks'); },
        describe: function (text) {
            by_id('ai-request').value = text;
            by_id('ai-request').dispatchEvent(new Event('input')); // show the website it names
            by_id('ai-fresh').checked = true;
            by_id('ai-build').click();
        },
    });
    by_id('new-project').addEventListener('click', function () { starts.open(''); });
    by_id('go-back').addEventListener('click', go_back);
    window.addEventListener('storage', function (event) {
        if (event.key === project_key(project_id) && event.newValue !== saved_source) {
            by_id('save-state').textContent = 'Changed in another tab. Download source before reopening.';
        }
    });
    make_drop_list(by_id('components'), ['part', 'new-part'], drop_part);
    by_id('arrange').addEventListener('click', function () {
        arranging = !arranging;
        by_id('layout').open = by_id('layout').open || arranging;
        render_preview();
        status(arranging ? 'Drag parts in the preview to move them, or drag new ones in from Components.' : '');
    });
    block_editor = install_blocks({
        action: function () { return current_action(); },
        actions: function () { return actions_for(draft); },
        select: function (id) {
            selected_action = id;
            refresh_actions();
        },
        apply: apply_blocks,
        status,
        enabled: function () { return draft.kind !== 'recorder'; },
    });
    install_detail(by_id('customize'), function (detail) {
        by_id('block-add').open = detail === 'all';
    });
    show_icon = install_icon(by_id('icon-field'));
    show_icon(project_id, '');
    const look = make_look(by_id('site-look'));
    let seen = 0;
    assistant = install_ai({
        draft: function () { return draft; },
        accept: function (spec) {
            replace_project(spec);
            if (panel_tab !== 0) {
                // A tool with its own window, not a change to this website: it needs all of Studio.
                void chrome.tabs.create({ url: 'src/studio/index.html?project=' + encodeURIComponent(project_id) });
            }
            by_id('preview-place').value = spec.places[0];
            render_preview();
        },
        check: function (code) { return run_sample(code, { text: '' }, true); },
        can_change: function () { return draft.kind !== 'recorder'; },
        project: function () { return project_id; },
        accept_code,
        check_site: function (code) { return check_code(document.querySelector('iframe[src="sandbox.html"]'), code); },
        code: function () { return null; },
        tab: panel_tab === 0 ? undefined : function () { return tab_site(panel_tab); },
        site_seen: function (tab) {
            if (panel_tab !== 0) {
                return; // the website itself is right here
            }
            // A request about a website: show that website instead of a popup.
            const id = tab === null ? 0 : tab.id;
            if (id === seen) {
                return;
            }
            seen = id;
            document.querySelector('.stage').classList.toggle('is-site', id !== 0);
            if (id === 0) {
                look.clear();
            } else {
                void look.show({ tab_id: id, address: '', code: '' });
            }
        },
    });
    mount_wordmark(document);
    install_panel_bar();
    install_motion();
    void install_ambient();
    init_theme(by_id('theme-toggle'));
    refresh_projects();
    install_layouts();
    install_groups();
    refresh();
    document.body.classList.toggle('beside', panel_tab !== 0);
    if (panel_tab !== 0) {
        document.querySelector('main').prepend(by_id('go-back')); // the header does not show there
    }
    const params = new URLSearchParams(location.search);
    const requested_project = params.get('project');
    if (requested_project) {
        open_project(requested_project).catch(function (error) {
            status('Could not open this extension. ' + error.message);
        });
    }
    const requested = params.get('starter');
    if (requested && Object.hasOwn(TEMPLATES, requested)) {
        history.replaceState(null, '', location.pathname);
        try {
            create_project(requested, params.get('site') || '');
        } catch (error) {
            status(error.message + ' Your current draft is unchanged.');
        }
    } else if (params.has('new')) {
        if (panel_tab === 0) {
            history.replaceState(null, '', location.pathname);
        }
        starts.open(params.get('new'), params.get('step'));
    } else if (params.has('ai')) {
        history.replaceState(null, '', location.pathname);
        by_id('ai-connection').click();
    }
}

start();
