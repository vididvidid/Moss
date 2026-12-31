'use strict';

document.getElementById('pick').onclick = async function () {
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['rules.js', 'picker.js'] });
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
        list.append(title);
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
