'use strict';

chrome.runtime.onMessageExternal.addListener(function (request, sender, respond) {
    if (sender.url === 'http://127.0.0.1:8765/companion.html' && request && request.type === 'ping') {
        respond({ type: 'pong' });
    }
});
