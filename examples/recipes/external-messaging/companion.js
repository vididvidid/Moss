'use strict';

document.getElementById('ping').addEventListener('click', async function () {
    const id = document.getElementById('extension-id').value.trim();
    const result = document.getElementById('result');
    try {
        const response = await chrome.runtime.sendMessage(id, { type: 'ping' });
        result.value = response.type;
    } catch (error) {
        result.value = 'Extension did not respond.';
    }
});
