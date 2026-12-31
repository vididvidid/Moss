'use strict';

document.getElementById('pick').onclick = async function () {
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['picker.js'] });
        window.close();
    } catch (error) {
        document.getElementById('status').textContent = 'Open an ordinary web page and try again.';
    }
};
