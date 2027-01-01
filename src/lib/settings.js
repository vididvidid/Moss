'use strict';
/*
 * Every Moss option lives in a schema; the dashboard renders these tables directly,
 * so adding an option here is all it takes to make it configurable.
 *
 * struct setting {
 *     section: string;    heading it appears under (global settings only)
 *     key: string;        storage key, "group.snake_name"
 *     label: string;
 *     type: 'select' | 'text' | 'password' | 'number' | 'checkbox' | 'list' | 'textarea' | 'features';
 *     options: (string | { value, label })[];   for select
 *     default: any;
 *     help: string;       optional hint under the field
 * }
 */
import { CHROME_PERMISSION, FEATURES } from '../shared/features.js';
import { TARGET } from './insights_target.js';
import { RUN_AT_VALUES, SANDBOXES } from './meta.js';
import { EVERY_OPTIONS } from './updater.js';

// Global settings, stored flat under chrome.storage.local "settings".
export const SETTINGS = [
    { section: 'Appearance', key: 'editor.theme', label: 'Theme', type: 'select',
        options: [{ value: 'auto', label: 'Same as this device' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }], default: 'auto' },
    { section: 'Appearance', key: 'appearance.ambient', label: 'Living background', type: 'checkbox', default: true,
        help: 'Faint moss and spores behind Moss\'s own pages. They stand still when your computer is set to less motion.' },
    { section: 'General', key: 'general.trash', label: 'Keep deleted extensions in the trash', type: 'checkbox', default: true,
        help: 'You can restore them, with their saved data, from Trash. Extensions built with parts are always deleted for good.' },
    { section: 'General', key: 'general.on_switch', label: 'When Moss is switched on or off', type: 'select',
        options: [
            { value: 'all', label: 'Reload every page an extension runs on' },
            { value: 'active', label: 'Reload only the current page' },
            { value: 'nothing', label: 'Do nothing' },
        ],
        default: 'all',
        help: 'An extension keeps running on a page until that page reloads.' },
    { section: 'General', key: 'install.detect_urls', label: 'Offer to import userscript links I open', type: 'checkbox', default: true,
        help: 'Opening one on Greasy Fork or GitHub shows the import screen.' },

    { section: 'New code', key: 'new.format', label: 'Format of new code', type: 'select',
        options: [{ value: 'moss', label: '.moss (Moss header, strict by default)' }, { value: 'userscript', label: 'Userscript (// ==UserScript==)' }],
        default: 'moss',
        help: 'Both formats install and run the same way; Tampermonkey and Violentmonkey scripts keep their header. Convert one from the ••• menu in Studio.' },
    { section: 'New code', key: 'new.sandbox', label: 'Default @sandbox', type: 'select', options: SANDBOXES, default: 'isolated' },
    { section: 'New code', key: 'new.run_at', label: 'Default @run-at', type: 'select', options: RUN_AT_VALUES, default: 'document-idle' },
    { section: 'New code', key: 'new.namespace', label: 'Default @namespace', type: 'text', default: 'moss.local' },
    { section: 'New code', key: 'new.folder', label: 'Default @folder', type: 'text', default: '' },
    { section: 'New code', key: 'new.uses', label: 'Default @use lines', type: 'list', default: ['moss/ui/toast as toast'],
        help: 'One module per line, e.g. "moss/ui as ui".' },
    { section: 'New code', key: 'new.template', label: 'Template', type: 'textarea', default: '',
        help: 'Empty: Moss builds one from the defaults above. Placeholders: <$NAME$> <$URL$> <$MATCH$> <$DATE$> <$NAMESPACE$>.' },

    { section: 'Security', key: 'security.chrome_namespaces', label: 'chrome.* namespaces extensions may request', type: 'list',
        default: Object.keys(CHROME_PERMISSION),
        help: 'An extension still needs "@grant chrome.<namespace>". Namespaces beyond these need the matching permission in manifest.json.' },
    { section: 'Security', key: 'security.require_grants', label: 'Require @grant for GM_xmlhttpRequest and GM_download', type: 'checkbox', default: true },
    { section: 'Security', key: 'security.require_connect', label: 'Require @connect for cross-origin requests', type: 'checkbox', default: false },
    { section: 'Security', key: 'security.blocked_pages', label: 'Never run extensions on these pages', type: 'list', default: [],
        help: 'One per line: match patterns (https://*.bank.com/*), globs (*paypal.com/*) or /regex/. Applies to every extension.' },
    { section: 'Security', key: 'security.sri', label: 'Subresource integrity (#sha256=… on @require / @resource)', type: 'select',
        options: [{ value: 'validate', label: 'Check hashes' }, { value: 'ignore', label: 'Ignore hashes' }], default: 'validate' },
    { section: 'Security', key: 'security.cookies', label: 'GM_cookie may see', type: 'select',
        options: [{ value: 'no_httponly', label: 'All but HttpOnly cookies' }, { value: 'all', label: 'All cookies' }, { value: 'none', label: 'No cookies' }],
        default: 'no_httponly' },

    { section: 'Running', key: 'runtime.strict_default', label: 'Run all code in strict mode', type: 'checkbox', default: false,
        help: 'Add "// @strict" to a header to choose for one extension instead. Off by default, because many imported userscripts need sloppy mode.' },
    { section: 'Running', key: 'runtime.log_errors', label: 'Log errors to the console', type: 'checkbox', default: true },
    { section: 'Running', key: 'runtime.log_prefix', label: 'Console prefix', type: 'text', default: 'Moss' },
    { section: 'Running', key: 'runtime.values_backend', label: 'Where GM values are stored', type: 'select',
        options: ['extension', 'local'], default: 'extension',
        help: '"local" keeps them in the site\'s localStorage (no bridge needed, but the page can read them).' },
    { section: 'Running', key: 'runtime.keepalive', label: 'Keep background extensions alive', type: 'checkbox', default: true,
        help: 'Needed when they listen to browser events.' },

    { section: 'Toolbar and menus', key: 'popup.layout', label: 'Toolbar layout', type: 'select',
        options: [{ value: 'library', label: 'App Library' }, { value: 'list', label: 'Only this website' }, { value: 'grid', label: 'Grid and favorites' }], default: 'library' },
    { section: 'Toolbar and menus', key: 'home.layout', label: 'Show my extensions as', type: 'select',
        options: [{ value: 'library', label: 'App Library' }, { value: 'list', label: 'List' }], default: 'library' },
    { section: 'Toolbar and menus', key: 'popup.site_icon', label: 'Moss on website icons', type: 'checkbox', default: true,
        help: 'A tab\'s icon is covered in moss while an extension made for that website runs, and gets a little moss when only extensions for all websites do. The website can notice this.' },
    { section: 'Toolbar and menus', key: 'popup.hide_disabled', label: 'Hide extensions that are off', type: 'checkbox', default: false },
    { section: 'Toolbar and menus', key: 'popup.badge', label: 'Toolbar icon badge', type: 'select',
        options: [
            { value: 'running', label: 'Number of extensions running on the tab' },
            { value: 'errors', label: 'Only "!" when one fails' },
            { value: 'none', label: 'Nothing' },
        ],
        default: 'running',
        help: 'A tab where one failed shows its count in red.' },
    { section: 'Toolbar and menus', key: 'menu.context_menu', label: 'Show menu commands in the right-click menu', type: 'checkbox', default: true,
        help: 'Code with "@run-at context-menu" is always listed there.' },
    { section: 'Toolbar and menus', key: 'menu.open_moss', label: 'Show "Open Moss" in the right-click menu', type: 'checkbox', default: true },
    { section: 'Toolbar and menus', key: 'menu.side_panel', label: 'Show "Moss side panel" in the right-click menu', type: 'checkbox', default: true,
        help: 'Only listed while an extension that uses the side panel is on.' },
    { section: 'Toolbar and menus', key: 'popup.on_toggle', label: 'When I switch an extension on or off in the popup', type: 'select',
        options: [
            { value: 'reload', label: 'Reload the page' },
            { value: 'button', label: 'Show a "Reload page" button' },
            { value: 'nothing', label: 'Do nothing' },
        ],
        default: 'reload',
        help: 'Extensions for websites take effect on the next page load. Background ones restart by themselves.' },

    { section: 'Moss', key: 'moss.auto_update', label: 'Update Moss by itself', type: 'checkbox', default: true,
        help: 'For Moss from the Chrome Web Store. It switches over while you are not using it. Off: when you press "Restart Moss" or Chrome starts again.' },
    { section: 'Moss', key: 'news.on', label: 'Get news about Moss', type: 'checkbox', default: true,
        help: 'Reads one public file from GitHub twice a day. Nothing about you is sent.' },
    { section: 'Moss', key: 'news.notify', label: 'Notify me about important news', type: 'checkbox', default: true },
    // Only offered when reports have somewhere to go.
    ...(TARGET.key === '' ? [] : [{ section: 'Moss', key: 'insights.on', label: 'Help improve Moss', type: 'checkbox', default: false,
        help: 'Once a day, sends errors in Moss and how much each Moss screen is used. Never websites, extensions or anything you type. Off deletes what was not sent yet.' }]),
    { section: 'Updates', key: 'update.auto_by_default', label: 'Update new imports automatically', type: 'checkbox', default: true },
    { section: 'Updates', key: 'update.every', label: 'Default update check', type: 'select', options: EVERY_OPTIONS, default: 360,
        help: 'Each extension can pick its own under Advanced in Studio.' },
    { section: 'Updates', key: 'update.require_newer_version', label: 'Only auto-update when @version goes up', type: 'checkbox', default: false,
        help: 'Off: any change at the source is pulled in. "↻ Update" always fetches the latest.' },
    { section: 'Updates', key: 'update.overwrite_local', label: 'Also update extensions I have edited', type: 'checkbox', default: false,
        help: 'Off: one you changed in Moss is left alone.' },
    { section: 'Updates', key: 'update.header_urls', label: 'Use the @updateURL / @downloadURL in the code', type: 'checkbox', default: true,
        help: 'For code not imported from a link (pasted, restored, made here). Only a higher @version is installed.' },
    { section: 'Updates', key: 'update.disabled_scripts', label: 'Also update extensions that are off', type: 'checkbox', default: true },
    { section: 'Updates', key: 'update.notify', label: 'Notify me about updates', type: 'checkbox', default: true },
    { section: 'GitHub', key: 'github.token', label: 'GitHub token (optional)', type: 'password', default: '',
        help: 'Only needed for private repos, or if you hit GitHub\'s rate limit. A fine-grained token with read-only "Contents" access is enough. Stored in this browser only.' },

    { section: 'Code editor', key: 'editor.font_size', label: 'Font size', type: 'number', default: 13 },
    { section: 'Code editor', key: 'editor.tab_size', label: 'Tab width', type: 'number', default: 4 },
    { section: 'Code editor', key: 'editor.wrap', label: 'Wrap long lines', type: 'checkbox', default: false },
    { section: 'Code editor', key: 'editor.highlight', label: 'Colour the code (syntax highlighting)', type: 'checkbox', default: true },
    { section: 'Code editor', key: 'editor.format_on_save', label: 'Auto-format when saving', type: 'checkbox', default: false,
        help: '“Tidy the code” in Studio and Alt+Shift+F work at any time.' },
    { section: 'Code editor', key: 'editor.format_spacing', label: 'Auto-format also tidies spaces inside lines', type: 'checkbox', default: true,
        help: 'Off: it only re-indents. It never joins or splits lines, and leaves strings, regexes and comments alone.' },
    { section: 'Code editor', key: 'editor.format_blank_lines', label: 'Blank lines auto-format keeps in a row', type: 'number', default: 1 },
    { section: 'Code editor', key: 'editor.indent_with', label: 'Indent with', type: 'select', options: ['spaces', 'tabs'], default: 'spaces' },
    { section: 'Code editor', key: 'editor.trim_trailing', label: 'Trim trailing whitespace when saving', type: 'checkbox', default: false },
    { section: 'Code editor', key: 'editor.save_on_blur', label: 'Save when the editor loses focus', type: 'checkbox', default: false },
    { section: 'Code editor', key: 'editor.keys', label: 'Custom shortcuts', type: 'list', default: [],
        help: 'One per line, "Keys = command", e.g. "Ctrl-Shift-K = delete_line". Use "Keys = none" to free a shortcut. The commands and defaults are listed in Guide → Editor and shortcuts.' },

    { section: 'Export', key: 'export.include_source', label: 'Include the original code file', type: 'checkbox', default: true },
    { section: 'Export', key: 'export.include_readme', label: 'Include a README', type: 'checkbox', default: true },
    { section: 'Backup', key: 'backup.include_externals', label: 'Include downloaded @require / @resource files in backups', type: 'checkbox', default: false,
        help: 'Makes the backup bigger, but restores work offline.' },
    { section: 'Export', key: 'export.review_manifest', label: 'Let me edit manifest.json before downloading', type: 'checkbox', default: true },
];

// How the settings are laid out: groups of pages, each showing whole sections. Every
// section belongs to exactly one page. extra: actions drawn by dashboard/settings_view.js.
export const SETTINGS_PAGES = [
    { title: '', items: [
        { id: 'general', title: 'General', icon: 'gear', color: '#5e6756', sections: ['General'] },
        { id: 'appearance', title: 'Appearance', icon: 'moon', color: '#2a75ba', sections: ['Appearance'], words: 'dark light theme colour color' },
        { id: 'toolbar', title: 'Toolbar and menus', icon: 'panel', color: '#038187', sections: ['Toolbar and menus'], words: 'popup right-click badge' },
    ] },
    { title: '', items: [
        { id: 'ai', title: 'AI', icon: 'clean', color: '#9e48ab', extra: 'ai', words: 'claude codex gemini chatgpt openai ollama api key bridge' },
        { id: 'updates', title: 'Updates', icon: 'rotate', color: '#298646', sections: ['Updates', 'GitHub'], extra: 'updates' },
        { id: 'security', title: 'Privacy and security', icon: 'shield', color: '#bd3964', sections: ['Security'], words: 'permissions cookies blocked' },
    ] },
    { title: '', items: [
        { id: 'export', title: 'Export', icon: 'share', color: '#2a75ba', sections: ['Export'] },
        { id: 'backup', title: 'Backup', icon: 'save', color: '#298646', sections: ['Backup'], extra: 'backup', words: 'restore download zip' },
        { id: 'trash', title: 'Trash', icon: 'trash', color: '#a0600b', extra: 'trash', words: 'deleted restore' },
    ] },
    { title: 'For people who write code', items: [
        { id: 'editor', title: 'Code editor', icon: 'code', color: '#5e6756', sections: ['Code editor'] },
        { id: 'code', title: 'New code', icon: 'plus', color: '#5e6756', sections: ['New code'] },
        { id: 'running', title: 'Running', icon: 'play', color: '#5e6756', sections: ['Running'] },
    ] },
    { title: '', items: [
        { id: 'about', title: 'About Moss', icon: 'info', color: '#5e6756', sections: ['Moss'], extra: 'about', words: 'version update news diagnostics reset report error problem privacy improve' },
    ] },
];

// Per-script overrides, stored on the script record as `options`. Empty = use the metadata.
export const SCRIPT_OPTIONS = [
    { key: 'sandbox', label: 'Sandbox', type: 'select', options: [''].concat(SANDBOXES), help: 'Overrides @sandbox.' },
    { key: 'run_at', label: 'Run at', type: 'select', options: [''].concat(RUN_AT_VALUES), help: 'Overrides @run-at.' },
    { key: 'all_frames', label: 'Run in iframes', type: 'select', options: ['', 'yes', 'no'], help: 'Overrides @noframes.' },
    { key: 'strict', label: 'Strict mode', type: 'select', options: ['', 'yes', 'no'],
        help: 'Overrides @strict and the global default. Strict mode turns silent mistakes (like assigning to an undeclared variable) into errors.' },
    { key: 'matches', label: 'Extra @match patterns', type: 'list' },
    { key: 'excludes', label: 'Extra excludes', type: 'list', help: 'Globs (https://site.com/*) or /regex/.' },
    { key: 'delay', label: 'Start delay (ms)', type: 'number', default: 0 },
    { key: 'inject', label: 'Injection', type: 'select', options: ['', 'wrapped', 'raw'],
        help: '"raw" injects your code exactly as written: no GM APIs, no modules.' },
    { key: 'features', label: 'Features', type: 'features', options: Object.keys(FEATURES),
        help: 'auto = included when the code uses it.' },
];

/*
 * settings_defaults() -> { key: default } for every global setting
 */
export function settings_defaults() {
    const out = {};
    for (const setting of SETTINGS) {
        out[setting.key] = structuredClone(setting.default);
    }
    return out;
}

/*
 * resolve_settings(stored) -> defaults overlaid with what the user stored
 */
export function resolve_settings(stored) {
    return Object.assign(settings_defaults(), stored || {});
}

/*
 * host_policy(settings) -> the security policy the API host enforces
 */
export function host_policy(settings) {
    return {
        chrome_namespaces: settings['security.chrome_namespaces'],
        require_grants: settings['security.require_grants'],
        require_connect: settings['security.require_connect'],
        cookies: settings['security.cookies'],
    };
}
