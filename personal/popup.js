'use strict';

import { read_recipe } from './recipe.js';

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
        title.textContent = rule.name + (rule.enabled ? '' : ' · Paused');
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
                    title.textContent += ' · Section changed. Choose again.';
                }
            } catch (error) {
                title.textContent += ' · Check site access';
            }
        }
        list.append(title);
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
                    read_recipe({ version: 1, name, origin, kind: rule.kind });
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
            const data = read_recipe({ version: 1, name: rule.name, origin, kind: rule.kind });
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
file.onchange = async function () {
    apply.hidden = true;
    try {
        const input = file.files[0];
        if (!input || input.size > 4096) {
            throw new Error('Choose a Moss recipe under 4 KB.');
        }
        const recipe = read_recipe(JSON.parse(await input.text()));
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab.url || new URL(tab.url).origin !== recipe.origin) {
            throw new Error('Open ' + recipe.origin + ' and choose the recipe again.');
        }
        review.textContent = recipe.name + ' · ' + recipe.origin + ' · ' +
            (recipe.kind === 'stories' ? 'Hide trending stories' : 'Hide recommended lessons');
        apply.hidden = false;
        apply.onclick = async function () {
            const reply = await chrome.runtime.sendMessage({ type: 'import', tabId: tab.id, recipe });
            review.textContent = reply.ok ? 'Saved for this site.' : reply.message;
            if (reply.ok) {
                apply.hidden = true;
                await show_rules();
            }
        };
    } catch (error) {
        review.textContent = error.message;
    }
};
