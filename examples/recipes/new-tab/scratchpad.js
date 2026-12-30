'use strict';

const note = document.getElementById('note');
const status = document.getElementById('status');
const state = await chrome.storage.local.get({ note: '' });
note.value = state.note;
note.disabled = false;

note.addEventListener('input', async function () {
    try {
        await chrome.storage.local.set({ note: note.value });
        status.textContent = 'Saved';
    } catch (error) {
        status.textContent = 'Could not save';
    }
});
