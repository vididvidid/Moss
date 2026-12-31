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
        const granted = await chrome.permissions.request({ origins: [pending.origin + '/*'] });
        if (!granted) {
            status.textContent = 'Access declined. The change lasts until reload.';
            return;
        }
        const reply = await chrome.runtime.sendMessage({ type: 'save', tabId: tab.id });
        status.textContent = reply.ok ? 'Saved for this site.' : reply.message;
        button.disabled = reply.ok;
    };
}

pending_save();
