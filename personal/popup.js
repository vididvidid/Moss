'use strict';

import { show_preview } from './preview.js';
import { adjust_recipe, ARTICLE_SIZES, read_any_recipe, say_recipe } from './recipe.js';

const THEME_KEY = 'moss_theme';

/*
 * apply_personal_theme(pref) -> 'light' | 'dark'
 */
function apply_personal_theme(pref) {
    const mode = pref === 'light' || pref === 'dark' ? pref : 'auto';
    document.documentElement.dataset.theme = mode;
    try {
        localStorage.setItem(THEME_KEY, mode);
    } catch (error) {
        // Ignore storage restrictions.
    }
    const resolved = mode === 'auto' && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : (mode === 'auto' ? 'light' : mode);
    const toggle = document.getElementById('theme-toggle');
    if (toggle) {
        toggle.textContent = resolved === 'dark' ? '☀' : '☾';
        toggle.setAttribute('aria-label', resolved === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    }
    return resolved;
}

/*
 * init_personal_theme() — sync light/dark mode with localStorage and chrome.storage.local
 */
async function init_personal_theme() {
    let current = 'auto';
    try {
        current = localStorage.getItem(THEME_KEY) || 'auto';
    } catch (error) {
        current = 'auto';
    }
    apply_personal_theme(current);
    const got = await chrome.storage.local.get('settings');
    const raw = got && got.settings ? got.settings : {};
    if (raw['editor.theme']) {
        current = raw['editor.theme'];
        apply_personal_theme(current);
    }
    const toggle = document.getElementById('theme-toggle');
    if (toggle) {
        toggle.onclick = async function () {
            const resolved = apply_personal_theme(current);
            current = resolved === 'dark' ? 'light' : 'dark';
            apply_personal_theme(current);
            const latest = await chrome.storage.local.get('settings');
            const base = latest && latest.settings ? latest.settings : {};
            await chrome.storage.local.set({ settings: Object.assign({}, base, { 'editor.theme': current }) });
        };
    }
    chrome.storage.onChanged.addListener(function (changes, area) {
        if (area === 'local' && changes.settings && changes.settings.newValue && changes.settings.newValue['editor.theme']) {
            current = changes.settings.newValue['editor.theme'];
            apply_personal_theme(current);
        }
    });
}

init_personal_theme();

document.getElementById('pick').onclick = async function () {
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['target.js', 'rules.js', 'picker.js'] });
        window.close();
    } catch (error) {
        document.getElementById('status').textContent = 'Open an ordinary web page and try again.';
    }
};


/*
 * pending_save() -> offer a site-specific grant from a popup user gesture
 */
async function pending_save() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const key = 'pending:' + tab.id;
    const pending = (await chrome.storage.session.get(key))[key];
    if (!pending || !tab.url || new URL(tab.url).origin !== pending.origin) {
        return;
    }
    const button = document.getElementById('pick');
    const status = document.getElementById('status');
    button.textContent = 'Remember on this site';
    status.textContent = 'Allow Moss to hide this section on ' + pending.origin + ' when you return.';
    button.onclick = async function () {
        const reply = await chrome.runtime.sendMessage({ type: 'save', tabId: tab.id, origin: pending.origin });
        status.textContent = reply.ok ? 'Saved for this site.' : reply.message;
        button.disabled = reply.ok;
    };
}

pending_save();

/*
 * as_recipe(rule, origin, changes) -> the recipe of a saved rule; throws when it is not a valid one
 */
function as_recipe(rule, origin, changes = {}) {
    const recipe = { version: 1, name: rule.name, origin, kind: rule.kind };
    if (rule.kind === 'article') {
        Object.assign(recipe, { version: 2, size: rule.size });
    }
    return read_any_recipe({ ...recipe, ...changes });
}

/*
 * change_rule(key, id, change) — store a change to one saved rule; change(rule) edits it
 */
async function change_rule(key, id, change) {
    const rules = (await chrome.storage.local.get(key))[key] || [];
    for (const rule of rules) {
        if (rule.id === id) {
            change(rule);
        }
    }
    await chrome.storage.local.set({ [key]: rules });
    await show_rules();
}

/*
 * size_field(rule, key, origin) -> choose the text size of a saved article rule, or go back to the
 * size that the file had
 */
function size_field(rule, key, origin) {
    const place = document.createElement('div');
    const label = document.createElement('label');
    label.textContent = 'Text size ';
    const choice = document.createElement('select');
    for (const size of ARTICLE_SIZES) {
        const option = document.createElement('option');
        option.value = option.textContent = String(size);
        choice.append(option);
    }
    choice.value = String(rule.size);
    choice.onchange = function () {
        const size = adjust_recipe(as_recipe(rule, origin), Number(choice.value)).size;
        void change_rule(key, rule.id, function (item) { item.size = size; });
    };
    label.append(choice);
    const back = document.createElement('button');
    back.textContent = 'Back to the shared size, ' + rule.shared_size;
    back.hidden = rule.size === rule.shared_size;
    back.onclick = function () {
        void change_rule(key, rule.id, function (item) { item.size = item.shared_size; });
    };
    place.append(label, back);
    return place;
}

/*
 * show_rules() -> expose saved changes for the active site
 */
async function show_rules() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab.url || !tab.url.startsWith('https:')) {
        return;
    }
    const origin = new URL(tab.url).origin;
    const key = 'rules:' + origin;
    const rules = (await chrome.storage.local.get(key))[key] || [];
    const list = document.getElementById('rules');
    list.replaceChildren();
    for (const rule of rules) {
        const title = document.createElement('p');
        title.textContent = rule.name + ' · ' + say_recipe(rule) + (rule.enabled ? '' : ' · Paused');
        if (rule.enabled) {
            try {
                const [match] = await chrome.scripting.executeScript({
                    target: { tabId: tab.id },
                    func: function (kind) {
                        return typeof globalThis.moss_target === 'function' && Boolean(globalThis.moss_target(kind));
                    },
                    args: [rule.kind],
                });
                if (!match.result) {
                    title.textContent += ' · Waiting. That part is not surely on this page.';
                }
            } catch (error) {
                title.textContent += ' · Check site access';
            }
        }
        list.append(title);
        if (rule.kind === 'article') {
            list.append(size_field(rule, key, origin));
        }
        const editor = document.createElement('details');
        const summary = document.createElement('summary');
        summary.textContent = 'Edit name';
        const field = document.createElement('input');
        field.value = rule.name;
        field.maxLength = 80;
        field.setAttribute('aria-label', 'Rule name');
        editor.append(summary, field);
        for (const action of ['Save name', 'Restore previous name']) {
            const button = document.createElement('button');
            button.textContent = action;
            button.disabled = action === 'Restore previous name' && !rule.previous;
            button.onclick = async function () {
                const name = action === 'Save name' ? field.value.trim() : rule.previous;
                try {
                    as_recipe(rule, origin, { name });
                    const current = (await chrome.storage.local.get(key))[key] || [];
                    for (const item of current) {
                        if (item.id === rule.id) {
                            item.previous = item.name;
                            item.name = name;
                        }
                    }
                    await chrome.storage.local.set({ [key]: current });
                    await show_rules();
                } catch (error) {
                    document.getElementById('status').textContent = error.message;
                }
            };
            editor.append(button);
        }
        const download = document.createElement('button');
        download.textContent = 'Download recipe';
        download.onclick = function () {
            const data = as_recipe(rule, origin);
            const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 4)], { type: 'application/json' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = 'moss-recipe.json';
            link.click();
            setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        };
        list.append(editor, download);
        for (const action of [rule.enabled ? 'Pause and show' : 'Resume', 'Forget']) {
            const button = document.createElement('button');
            button.textContent = action;
            button.onclick = async function () {
                const current = await chrome.tabs.get(tab.id);
                if (!current.url || new URL(current.url).origin !== origin) {
                    document.getElementById('status').textContent = 'The page changed. Reopen Moss.';
                    return;
                }
                const next = [];
                for (const item of (await chrome.storage.local.get(key))[key] || []) {
                    if (item.id !== rule.id) {
                        next.push(item);
                    } else if (action !== 'Forget') {
                        next.push({ ...item, enabled: !item.enabled });
                    }
                }
                if (next.length) {
                    await chrome.storage.local.set({ [key]: next });
                } else {
                    await chrome.storage.local.remove(key);
                    await chrome.permissions.remove({ origins: [origin + '/*'] });
                }
                await show_rules();
            };
            list.append(button);
        }
    }
}

show_rules();


const file = document.getElementById('import-recipe');
const review = document.getElementById('review');
const apply = document.getElementById('apply-recipe');
const preview = document.getElementById('preview');
const cancel = document.getElementById('cancel-recipe');

/*
 * close_recipe(text) — put the recipe away; nothing of it was used
 */
function close_recipe(text) {
    preview.replaceChildren();
    apply.hidden = true;
    cancel.hidden = true;
    file.value = '';
    review.textContent = text;
}
cancel.onclick = function () {
    close_recipe('Nothing was changed.');
    file.focus();
};
file.onchange = async function () {
    apply.hidden = true;
    cancel.hidden = true;
    preview.replaceChildren();
    try {
        const input = file.files[0];
        if (!input || input.size > 4096) {
            throw new Error('Choose a Moss recipe under 4 KB.');
        }
        const original = read_any_recipe(JSON.parse(await input.text()));
        let recipe = original;
        show_preview(preview, recipe, function (changed) { recipe = changed; });
        cancel.hidden = false;
        // Anyone may look. Using it takes the website itself, open in this tab.
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab.url || new URL(tab.url).origin !== recipe.origin) {
            review.textContent = 'This is only a sample. To use it, open ' + recipe.origin + ' and choose the recipe again.';
            return;
        }
        review.textContent = 'This is only a sample. Chrome asks before Moss may change ' + recipe.origin + '.';
        apply.hidden = false;
        apply.onclick = async function () {
            const reply = await chrome.runtime.sendMessage({ type: 'import', tabId: tab.id, recipe, original });
            if (reply.ok) {
                close_recipe('Saved for this site.');
                await show_rules();
            } else {
                review.textContent = reply.message;
            }
        };
    } catch (error) {
        review.textContent = error.message;
    }
};
