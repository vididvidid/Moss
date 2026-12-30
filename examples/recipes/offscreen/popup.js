'use strict';

document.getElementById('parse').addEventListener('click', async function () {
    const result = await chrome.runtime.sendMessage({ target: 'worker' });
    document.getElementById('result').value = result.title || result.error;
});
