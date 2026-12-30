'use strict';

let pending = Promise.resolve();

/*
 * parse_title() -> parse the fixed sample in an offscreen document
 */
async function parse_title() {
    await chrome.offscreen.createDocument({
        url: 'parser.html',
        reasons: ['DOM_PARSER'],
        justification: 'Read the title of the local HTML sample.',
    });
    try {
        return await chrome.runtime.sendMessage({ target: 'parser' });
    } finally {
        await chrome.offscreen.closeDocument();
    }
}

chrome.runtime.onMessage.addListener(function (request, sender, respond) {
    if (sender.url !== chrome.runtime.getURL('popup.html') || !request || request.target !== 'worker') {
        return false;
    }
    const task = pending.then(parse_title);
    pending = task.catch(function () {});
    task.then(respond, function (error) {
        respond({ error: error.message });
    });
    return true;
});
