'use strict';
/*
 * What Home and Studio's code editor share: the loaded library, small DOM helpers and
 * the inputs that settings and options are made of.
 */
import { apply_theme, render_theme_button } from '../lib/theme.js';
import { parse_meta } from '../lib/meta.js';
import { resolve_settings } from '../lib/settings.js';
import { sources_create } from '../lib/sources.js';
import * as store from '../lib/store.js';
import { EVERY_OPTIONS } from '../lib/updater.js';

export const MODULE_NAME_RE = /^[\w-]+(\/[\w.-]+)*$/;

export const app = {
    scripts: {},
    modules: {},
    updates: {},
    enabled: true,
    settings: resolve_settings({}),
    status: {},
    sel: null,
    tab: 'basics',
    dirty: false,
    own_write: null,
    local: {},          // script id -> { modified, error } for scripts linked to a local file
};

/*
 * nothing() — a hook that no page has claimed
 */
function nothing() {
}

// Each page fills in what it needs to redraw. replaced(id): a script's code was replaced.
export const hooks = { appearance: nothing, changed: nothing, replaced: nothing };

/*
 * $(id) -> the element with that id
 */
export function $(id) {
    return document.getElementById(id);
}

/*
 * value_or(value, fallback) -> value unless it is null/undefined
 */
export function value_or(value, fallback) {
    return value === null || value === undefined ? fallback : value;
}

/*
 * append_children(el, children) — append nodes/strings, flattening nested arrays
 */
export function append_children(el, children) {
    for (const child of children) {
        if (child === null || child === undefined || child === false) {
            continue;
        }
        if (Array.isArray(child)) {
            append_children(el, child);
        } else {
            el.append(child);
        }
    }
}

/*
 * h(tag, props, ...children) -> a new element
 *   props: class, on_<event> handlers, attributes, properties
 */
export function h(tag, props) {
    const el = document.createElement(tag);
    const p = props || {};
    for (const key of Object.keys(p)) {
        const value = p[key];
        if (value === null || value === undefined || value === false) {
            continue;
        }
        if (key.startsWith('on_')) {
            el.addEventListener(key.slice(3), value);
        } else if (key === 'class') {
            el.className = value;
        } else if (key in el && typeof value !== 'string') {
            el[key] = value;
        } else {
            el.setAttribute(key, value === true ? '' : value);
        }
    }
    append_children(el, Array.prototype.slice.call(arguments, 2));
    return el;
}

/*
 * toast(message, type) — a short notice in the corner ('error' stays longer)
 */
export function toast(message, type) {
    const el = h('div', { class: `toast ${type || ''}` }, message);
    $('toasts').append(el);
    setTimeout(function () {
        el.classList.add('is-leaving');
        setTimeout(function () { el.remove(); }, 220);
    }, type === 'error' ? 7000 : 3000);
}

/*
 * format_size(bytes) -> "512 B" / "3.4 KB"
 */
export function format_size(bytes) {
    return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}

/*
 * byte_size(content) -> size in bytes of a string (UTF-8) or Uint8Array
 */
export function byte_size(content) {
    return typeof content === 'string' ? new Blob([content]).size : content.length;
}

/*
 * debounce(fn, ms) -> a function that runs fn once calls stop for ms
 */
export function debounce(fn, ms) {
    let timer = null;
    return function () {
        const args = arguments;
        clearTimeout(timer);
        timer = setTimeout(function () {
            fn.apply(null, args);
        }, ms);
    };
}

/*
 * sources() -> struct sources over the current user modules
 */
export function sources() {
    return sources_create(app.modules, app.settings);
}

/*
 * current() -> the selected struct script, or null
 */
export function current() {
    if (app.sel === null || app.sel.kind !== 'script') {
        return null;
    }
    return value_or(app.scripts[app.sel.id], null);
}

/*
 * mode_of(s, meta) -> the sandbox a script runs in, options first
 */
export function mode_of(s, meta) {
    return (s && s.options && s.options.sandbox) || meta.sandbox;
}

/*
 * first_line(text) -> text up to the first line break
 */
export function first_line(text) {
    return text.split('\n')[0];
}

/*
 * script_uses(s, module_name) -> true if a script pulls in module_name
 */
export function script_uses(s, module_name) {
    for (const use of parse_meta(s.code).meta.use) {
        if (use.name === module_name) {
            return true;
        }
    }
    return s.code.includes(`'${module_name}'`);
}

/*
 * reason_list(items, empty) -> a <ul> of { name, reason } rows, or an "empty" note
 */
export function reason_list(items, empty) {
    if (items.length === 0) {
        return h('p', { class: 'hint' }, empty || 'none');
    }
    const rows = [];
    for (const item of items) {
        rows.push(h('li', null, h('code', null, item.name), h('span', { class: 'why' }, item.reason)));
    }
    return h('ul', { class: 'reasons' }, rows);
}

/*
 * download(blob, filename) — save a file through the browser
 */
export function download(blob, filename) {
    const a = h('a', { href: URL.createObjectURL(blob), download: filename });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(function () {
        URL.revokeObjectURL(a.href);
    }, 5000);
}

/*
 * load_all() — read scripts, modules, updates and settings from storage
 */
export async function load_all() {
    app.scripts = await store.load_scripts();
    app.modules = await store.load_modules();
    app.updates = await store.load_updates();
    app.enabled = await store.load_moss_enabled();
    app.settings = resolve_settings(await store.load_settings_raw());
    apply_appearance();
}

/*
 * load_status() — ask the service worker for the user-scripts toggle and errors
 */
export async function load_status() {
    let reply = null;
    try {
        reply = await chrome.runtime.sendMessage({ type: 'status' });
    } catch (e) {
        reply = null;
    }
    app.status = reply && reply.ok ? reply.value : {};
    $('banner').hidden = app.status.user_scripts !== false;
    // Keep checking while the banner is up, so it disappears once the toggle is on.
    if (app.status.user_scripts === false) {
        setTimeout(load_status, 3000);
    }
}

/*
 * apply_appearance() — theme and editor settings, then whatever the open page adds
 */
export function apply_appearance() {
    const s = app.settings;
    apply_theme(s['editor.theme']);
    render_theme_button($('theme-toggle'), s['editor.theme']);
    document.documentElement.style.setProperty('--editor-size', `${s['editor.font_size']}px`);
    document.documentElement.style.setProperty('--editor-tab', s['editor.tab_size']);
    hooks.appearance();
}

/*
 * every_select(value, on_change) -> a <select> of update intervals
 */
export function every_select(value, on_change) {
    const options = [];
    for (const option of EVERY_OPTIONS) {
        options.push(h('option', { value: option.value, selected: option.value === Number(value) }, option.label));
    }
    return h('select', {
        on_change: function (event) {
            on_change(Number(event.target.value));
        },
    }, options);
}

/*
 * schema_input(def, value, on_change) -> an input for one struct setting
 */
export function schema_input(def, value, on_change) {
    if (def.type === 'checkbox') {
        return h('input', {
            type: 'checkbox', class: 'switch', checked: !!value,
            on_change: function (event) {
                on_change(event.target.checked);
            },
        });
    }
    if (def.type === 'select') {
        const options = [];
        for (const option of def.options) {
            if (typeof option === 'object') {
                options.push(option);
            } else {
                options.push({ value: option, label: option === '' ? '— from header —' : option });
            }
        }
        const option_nodes = [];
        for (const option of options) {
            option_nodes.push(h('option', { value: option.value, selected: String(option.value) === String(value_or(value, '')) }, option.label));
        }
        return h('select', {
            on_change: function (event) {
                for (const option of options) {
                    if (String(option.value) === event.target.value) {
                        on_change(option.value);
                    }
                }
            },
        }, option_nodes);
    }
    if (def.type === 'textarea') {
        return h('textarea', {
            rows: 8, class: 'json', spellcheck: false,
            on_change: function (event) {
                on_change(event.target.value);
            },
        }, value || '');
    }
    if (def.type === 'list') {
        return h('textarea', {
            rows: 3, placeholder: 'One per line',
            on_change: function (event) {
                const items = [];
                for (const line of event.target.value.split('\n')) {
                    if (line.trim() !== '') {
                        items.push(line.trim());
                    }
                }
                on_change(items);
            },
        }, (value || []).join('\n'));
    }
    if (def.type === 'number') {
        return h('input', {
            type: 'number', value: value_or(value, value_or(def.default, '')),
            on_change: function (event) {
                on_change(event.target.value === '' ? null : Number(event.target.value));
            },
        });
    }
    if (def.type === 'password') {
        return h('input', {
            type: 'password', value: value_or(value, ''), autocomplete: 'off',
            on_change: function (event) {
                on_change(event.target.value.trim());
            },
        });
    }
    return h('input', {
        type: 'text', value: value_or(value, ''),
        on_change: function (event) {
            on_change(event.target.value);
        },
    });
}
