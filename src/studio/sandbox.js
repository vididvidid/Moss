'use strict';

/*
 * worker_main() -> evaluate a single bounded action in a worker
 */
function worker_main() {
    'use strict';
    self.onmessage = async function (event) {
        const send = self.postMessage.bind(self);
        try {
            const run = new Function('input', '"use strict"; return (async function () {\n' + event.data.code + '\n})();');
            const value = event.data.check ? '' : await run(event.data.input);
            if (!['string', 'number', 'boolean'].includes(typeof value)) {
                throw new Error('Return text, a number or a boolean.');
            }
            const result = String(value);
            if (result.length > 10000) {
                throw new Error('Result exceeds 10,000 characters.');
            }
            send({ ok: true, result });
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
    const url = URL.createObjectURL(new Blob(['(' + worker_main.toString() + ')();'], { type: 'application/javascript' }));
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
    worker.onerror = function () { finish({ ok: false, result: 'Unable to start the action runner.' }); };
    worker.postMessage(event.data);
});
