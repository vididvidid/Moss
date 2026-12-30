'use strict';

chrome.runtime.onMessage.addListener(function (request, sender, respond) {
    if (sender.id === chrome.runtime.id && request && request.target === 'parser') {
        const document = new DOMParser().parseFromString('<title>Moss sample</title>', 'text/html');
        respond({ title: document.title });
    }
});
