'use strict';

/*
 * display() -> show recent fixture changes
 */
async function display() {
    const state = await chrome.storage.local.get({ changes: [], error: '' });
    document.getElementById('status').textContent = state.error || state.changes.length + ' changes';
    const list = document.getElementById('changes');
    list.replaceChildren();
    for (const change of state.changes) {
        const row = document.createElement('li');
        row.textContent = change.value;
        list.append(row);
    }
}

document.getElementById('check').onclick = async function () {
    await chrome.runtime.sendMessage({ type: 'check' });
    await display();
};
display();
