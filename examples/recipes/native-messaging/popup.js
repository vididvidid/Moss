'use strict';

document.getElementById('send').addEventListener('click', async function () {
    const result = document.getElementById('result');
    try {
        const text = document.getElementById('message').value;
        const response = await chrome.runtime.sendNativeMessage('dev.moss.echo', { text: text });
        result.value = response.text || response.error;
    } catch (error) {
        result.value = 'Native host unavailable. Check the dev.moss.echo registration.';
    }
});
