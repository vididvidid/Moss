'use strict';
/*
 * Home: the list of extensions, Settings and the Guide. Editing happens in Studio.
 * The address says what is open: # (extensions), #settings/<page>, #guide/<topic>.
 */
import { install_ambient } from '../lib/ambient.js';
import { glyph, mount_wordmark } from '../lib/glyphs.js';
import { install_motion } from '../lib/motion.js';
import { follow_pointer, moss_face } from '../lib/moss_face.js';
import { news_panel, watch_news } from '../lib/news_view.js';
import { bring_back, lost_copy } from '../lib/safety_copy.js';
import * as store from '../lib/store.js';
import { init_theme } from '../lib/theme.js';
import { install_watch } from '../lib/watch.js';
import { $, app, apply_appearance, debounce, h, hooks, load_all, load_status, MODULE_NAME_RE, toast } from '../workspace/common.js';
import { resolve_settings } from '../lib/settings.js';
import { watch_local_files } from '../workspace/local_watch.js';
import { import_backup, save_selection } from './backup.js';
import { install_discover } from './discover.js';
import { install_guide } from './guide.js';
import { import_files, import_picked, lookup, open_import } from './import.js';
import { ask_once, render_improve } from './improve.js';
import { install_library, render_library } from './library.js';
import { install_settings, save_setting } from './settings_view.js';
import { install_panel_bar, open_new, PANEL_TAB } from '../studio/panel_bar.js';

const views = {};

/*
 * show_view() — follow the address
 */
function show_view() {
    const [name, id, focus] = location.hash.slice(1).split('/');
    const view = Object.hasOwn(views, name) ? name : 'library';
    for (const link of document.querySelectorAll('.views a')) {
        link.classList.toggle('active', link.dataset.view === view);
        if (link.dataset.view === view) {
            link.setAttribute('aria-current', 'page');
        } else {
            link.removeAttribute('aria-current');
        }
    }
    for (const main_area of document.querySelectorAll('.view')) {
        main_area.hidden = main_area.id !== 'view-' + view;
    }
    if (view !== 'library') {
        views[view].show(id || '', focus || '');
    }
}

/*
 * render_moss_enabled() — the switch that pauses everything, and its banner
 */
function render_moss_enabled() {
    $('moss-switch').checked = app.enabled;
    $('moss-switch-label').textContent = app.enabled ? 'Moss is on' : 'Moss is off';
    $('off-banner').hidden = app.enabled;
}

/*
 * on_storage_change(changes, area) — keep up with the popup, Studio and automatic updates
 */
function on_storage_change(changes, area) {
    if (area === 'session' && (changes.sync_status || changes.script_errors)) {
        if (changes.sync_status) {
            app.status.sync_status = changes.sync_status.newValue;
        }
        if (changes.script_errors) {
            app.status.script_errors = changes.script_errors.newValue || {};
        }
        void render_library();
    }
    if (area !== 'local') {
        return;
    }
    if (changes.moss_problems) {
        void render_improve();
    }
    if (changes.moss_enabled) {
        app.enabled = changes.moss_enabled.newValue !== false;
        render_moss_enabled();
    }
    if (changes.settings) {
        app.settings = resolve_settings(changes.settings.newValue || {});
        apply_appearance();
        const theme_select = $('setting-editor.theme');
        if (theme_select) {
            theme_select.value = app.settings['editor.theme'];
        }
    }
    if (changes.scripts) {
        app.scripts = changes.scripts.newValue || {};
    }
    if (changes.modules) {
        app.modules = changes.modules.newValue || {};
    }
    if (changes.scripts || changes.modules || changes.studio_apps || changes.looks || changes.settings) {
        void render_library();
    }
}

/*
 * offer_lost() — when every extension is gone without being deleted, offer the newest safety copy
 */
async function offer_lost() {
    const copy = await lost_copy();
    if (copy === null) {
        return;
    }
    $('lost-text').textContent = 'Your extensions are missing. Moss kept a copy of ' + copy.count + ' on ' + new Date(copy.saved).toLocaleDateString() + '.';
    $('lost').hidden = false;
    $('lost-back').onclick = async function () {
        const count = await bring_back(copy);
        $('lost').hidden = true;
        toast('Brought back ' + count + (count === 1 ? ' extension' : ' extensions'));
    };
}

/*
 * open_news() — what is new in Moss
 */
async function open_news() {
    const dialog = $('news-dialog');
    const close = h('button', { class: 'dialog-close', type: 'button', 'aria-label': 'Close', on_click: function () { dialog.close(); } }, '✕');
    dialog.replaceChildren(await news_panel(), close);
    if (!dialog.open) {
        dialog.showModal();
    }
}

/*
 * wire() — connect every button and field to its handler
 */
function wire() {
    window.addEventListener('hashchange', show_view);
    $('moss-mark').addEventListener('click', open_news);
    $('news-dialog').addEventListener('click', function (event) {
        if (event.target === $('news-dialog')) {
            $('news-dialog').close(); // pressed beside it
        }
    });
    window.addEventListener('storage', function () { void render_library(); });
    $('library-search').addEventListener('input', debounce(render_library, 120));
    $('moss-switch').addEventListener('change', async function () {
        app.enabled = $('moss-switch').checked;
        render_moss_enabled();
        await store.save_moss_enabled(app.enabled); // the service worker reloads affected pages
    });
    $('fix').addEventListener('click', function () {
        chrome.tabs.create({ url: `chrome://extensions/?id=${chrome.runtime.id}` });
    });
    $('new-module').addEventListener('click', function () {
        const name = prompt('Name, with folders if you like, such as utils/dates', 'utils/');
        if (name && !MODULE_NAME_RE.test(name)) {
            toast('Use letters, digits, - and _, separated by "/".', 'error');
        } else if (name) {
            location.href = '../studio/script.html?module=' + encodeURIComponent(name);
        }
    });
    $('import').addEventListener('click', open_import);
    if (PANEL_TAB !== 0) {
        $('new').addEventListener('click', function (event) {
            event.preventDefault();
            void open_new();
        });
    }
    $('im-url').addEventListener('keydown', function (event) {
        if (event.key === 'Enter') {
            event.preventDefault();
            lookup();
        }
    });
    $('im-lookup').addEventListener('click', function (event) {
        event.preventDefault();
        lookup();
    });
    $('im-file').addEventListener('click', function (event) {
        event.preventDefault();
        $('import-dialog').close();
        $('import-file').click();
    });
    $('im-go').addEventListener('click', function (event) {
        event.preventDefault();
        import_picked();
    });
    $('import-file').addEventListener('change', function () {
        const files = [...$('import-file').files];
        $('import-file').value = '';
        void import_files(files);
    });
    $('save-selection').addEventListener('click', save_selection);
    $('backup-file').addEventListener('change', function () {
        const file = $('backup-file').files[0];
        $('backup-file').value = '';
        if (file) {
            import_backup(file);
        }
    });
    chrome.storage.onChanged.addListener(on_storage_change);
}

/*
 * forward_old_links(params) -> true when an address from an older Moss now belongs to Studio
 */
function forward_old_links(params) {
    if (params.get('id')) {
        location.replace('../studio/script.html?id=' + encodeURIComponent(params.get('id')));
        return true;
    }
    if (params.get('module')) {
        location.replace('../studio/script.html?module=' + encodeURIComponent(params.get('module')));
        return true;
    }
    if (params.has('new')) {
        location.replace('../studio/index.html?new=' + encodeURIComponent(params.get('new')));
        return true;
    }
    return false;
}

/*
 * main() — load everything and open what the address asks for
 */
async function main() {
    const params = new URLSearchParams(location.search);
    if (forward_old_links(params)) {
        return;
    }
    mount_wordmark(document);
    install_panel_bar();
    install_motion();
    void install_ambient();
    void watch_news($('moss-mark'));
    const face = moss_face('top');
    $('peek').append(face);
    follow_pointer(face);
    init_theme($('theme-toggle'), function (pref) {
        app.settings['editor.theme'] = pref;
        apply_appearance();
    });
    for (const item of document.querySelectorAll('[data-glyph]')) {
        item.prepend(glyph(item.dataset.glyph));
    }
    hooks.changed = function () { void render_library(); };
    wire();
    install_library();
    await load_all();
    views.discover = install_discover();
    views.settings = install_settings($('view-settings'));
    views.guide = await install_guide($('view-guide'));
    await load_status();
    render_moss_enabled();
    await render_library();
    show_view();
    setInterval(watch_local_files, 1500);
    void ask_once(save_setting);
    offer_lost().catch(function (error) { console.warn('Moss: safety copies cannot be read', error); });
    if (params.has('install')) {
        // Opened by the service worker for a userscript link.
        open_import();
        $('im-url').value = params.get('install');
        history.replaceState(null, '', location.pathname);
        await lookup();
    } else if (params.has('news')) {
        history.replaceState(null, '', location.pathname);
        await open_news();
    } else if (params.has('import')) {
        history.replaceState(null, '', location.pathname);
        open_import();
    }
}

install_watch();
main();
