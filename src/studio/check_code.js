'use strict';

/*
 * check_code(frame, code) -> resolves when the code has no syntax error. The sandboxed frame
 * reads the code without running it.
 */
export function check_code(frame, code) {
    return new Promise(function (resolve, reject) {
        const channel = new MessageChannel();
        const timer = setTimeout(function () {
            channel.port1.close();
            reject(new Error('The code checker did not respond.'));
        }, 3000);
        channel.port1.onmessage = function (event) {
            clearTimeout(timer);
            channel.port1.close();
            if (event.data.ok) {
                resolve();
            } else {
                reject(new Error(event.data.result));
            }
        };
        frame.contentWindow.postMessage({
            kind: 'moss-studio-action', code, input: { text: '' }, entries: [], append: 'function () {}', capabilities: [], check: true,
        }, '*', [channel.port2]);
    });
}
