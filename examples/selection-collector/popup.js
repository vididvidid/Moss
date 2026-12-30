'use strict';

const list = document.getElementById('entries');
const empty = document.getElementById('empty');

/*
 * render() -> display the saved entries as plain text
 */
async function render() {
    const state = await chrome.storage.local.get({ entries: [] });
    list.replaceChildren();
    empty.hidden = state.entries.length > 0;
    for (const entry of state.entries) {
        const row = document.createElement('li');
        row.textContent = entry.text;
        list.appendChild(row);
    }
}

render();
