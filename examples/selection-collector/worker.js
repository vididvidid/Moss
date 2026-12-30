'use strict';

const SAVE_SELECTION = 'save-selection';

chrome.runtime.onInstalled.addListener(function () {
    chrome.contextMenus.removeAll(function () {
        chrome.contextMenus.create({
            id: SAVE_SELECTION,
            title: 'Save selection',
            contexts: ['selection'],
        });
    });
});
