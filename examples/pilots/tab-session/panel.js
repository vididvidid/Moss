'use strict';

const list = document.getElementById('tabs');
const status = document.getElementById('status');

/*
 * show() -> present an explicit subset of saved addresses
 */
async function show() {
    const data = await chrome.storage.local.get({ addresses: [] });
    list.replaceChildren();
    for (const address of data.addresses) {
        const label = document.createElement('label');
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.value = address;
        label.append(checkbox, address);
        list.append(label);
    }
}

document.getElementById('save').onclick = async function () {
    const addresses = new Set();
    for (const tab of await chrome.tabs.query({ currentWindow: true })) {
        if (tab.url && /^https?:\/\//.test(tab.url) && !tab.incognito) {
            addresses.add(tab.url);
        }
    }
    await chrome.storage.local.set({ addresses: [...addresses] });
    await show();
    status.textContent = addresses.size + ' tabs saved locally.';
};

document.getElementById('restore').onclick = async function () {
    const open = new Set();
    for (const tab of await chrome.tabs.query({})) {
        open.add(tab.url);
    }
    let count = 0;
    for (const item of list.querySelectorAll('input:checked')) {
        if (!open.has(item.value) && /^https?:\/\//.test(item.value)) {
            await chrome.tabs.create({ url: item.value, active: false });
            open.add(item.value);
            count++;
        }
    }
    status.textContent = count + ' tabs opened. Existing tabs kept.';
};

show();
