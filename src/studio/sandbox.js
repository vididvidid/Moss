'use strict';

/*
 * worker_main(run) -> evaluate a single bounded action in a worker
 */
function worker_main(run, append_entry) {
    'use strict';
    self.onmessage = async function (event) {
        const send = self.postMessage.bind(self);
        try {
            let entries = event.data.entries;
            const capabilities = event.data.capabilities || [];
            const studio = Object.freeze({
                entries: async function () {
                    if (!capabilities.includes('collection')) {
                        throw new Error('Enable Local collection in Studio.');
                    }
                    return entries.slice();
                },
                append: async function (text) {
                    if (!capabilities.includes('collection')) {
                        throw new Error('Enable Local collection in Studio.');
                    }
                    entries = append_entry(entries, text);
                    return entries.length;
                },
                clear: async function () {
                    if (!capabilities.includes('collection')) {
                        throw new Error('Enable Local collection in Studio.');
                    }
                    entries = [];
                    return true;
                },
                title: async function () {
                    if (!capabilities.includes('html')) {
                        throw new Error('Enable Read an HTML title in Studio.');
                    }
                    return 'Sample HTML title';
                },
                native: async function () {
                    throw new Error('A native companion requires an installed export.');
                },
                download: async function () {
                    throw new Error('Downloads require an installed export.');
                },
            });
            const value = event.data.check ? '' : await run(event.data.input, studio);
            if (!['string', 'number', 'boolean'].includes(typeof value)) {
                throw new Error('Return text, a number or a boolean.');
            }
            const result = String(value);
            if (result.length > 10000) {
                throw new Error('Result exceeds 10,000 characters.');
            }
            send({ ok: true, result, entries });
        } catch (error) {
            send({ ok: false, result: String(error.message || error).slice(0, 1000) });
        }
    };
}

window.addEventListener('message', function (event) {
    if (event.source !== parent || !event.data || event.data.kind !== 'moss-studio-action' || !event.ports[0]) {
        return;
    }
    const port = event.ports[0];
    if (typeof event.data.code !== 'string' || event.data.code.length > 50000) {
        port.postMessage({ ok: false, result: 'Use an action body up to 50,000 characters.' });
        port.close();
        return;
    }
    const code = "'use strict';\nconst authored_action = async function (input, studio) {\n" +
        event.data.code + '\n};\n(' + worker_main.toString() + ')(authored_action, ' + event.data.append + ');';
    const url = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
    const worker = new Worker(url);
    URL.revokeObjectURL(url);
    const timer = setTimeout(function () { finish({ ok: false, result: 'Action timed out.' }); }, 1200);

    /*
     * finish(result) -> close the execution context and return a validated response
     */
    function finish(result) {
        clearTimeout(timer);
        worker.terminate();
        if (result && typeof result.ok === 'boolean' && typeof result.result === 'string' && result.result.length <= 10000) {
            port.postMessage(result);
        } else {
            port.postMessage({ ok: false, result: 'Invalid action result.' });
        }
        port.close();
    }

    worker.onmessage = function (reply) { finish(reply.data); };
    worker.onerror = function (error) {
        error.preventDefault();
        const line = Math.max(1, Math.min(event.data.code.split('\n').length, error.lineno - 2));
        const result = error.lineno ? 'Action line ' + line + ': ' + error.message : 'Unable to start the action runner.';
        finish({ ok: false, result });
    };
    worker.postMessage({ input: event.data.input, entries: event.data.entries, capabilities: event.data.capabilities, check: event.data.check });
});
