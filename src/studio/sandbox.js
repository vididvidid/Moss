'use strict';

/*
 * worker_main(run) -> evaluate a single bounded action in a worker
 */
function worker_main(run, append_entry) {
    'use strict';
    const send = self.postMessage.bind(self);
    const waiting = new Map();
    let started = false;

    /*
     * ask_host(method, value) -> answer from the page that owns this sandbox
     */
    function ask_host(method, value) {
        return new Promise(function (resolve, reject) {
            const id = waiting.size + 1;
            waiting.set(id, { resolve, reject });
            send({ request: { id, method, value: String(value) } });
        });
    }

    self.onmessage = async function (event) {
        if (event.data.answer) {
            const answer = event.data.answer;
            const entry = waiting.get(answer.id);
            if (entry && answer.ok) {
                entry.resolve(answer.value);
            } else if (entry) {
                entry.reject(new Error(answer.value));
            }
            return;
        }
        if (started) {
            return;
        }
        started = true;
        try {
            let entries = event.data.entries;
            const capabilities = event.data.capabilities || [];
            const live = event.data.live === true;
            const downloads = [];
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
                title: async function (html) {
                    if (!capabilities.includes('html')) {
                        throw new Error('Enable Read an HTML title in Studio.');
                    }
                    if (live && typeof html === 'string') {
                        const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
                        return match ? match[1].trim() : '';
                    }
                    return 'Sample HTML title';
                },
                page: async function (part) {
                    if (!capabilities.includes('page')) {
                        throw new Error('Enable Use the current page in Studio.');
                    }
                    if (live) {
                        return ask_host('page', part);
                    }
                    const sample = {
                        title: 'Example Article', address: 'https://example.com/article', selection: 'Selected words',
                        text: 'Example Article\nRead more at https://example.com/more or write to hello@example.com.',
                    };
                    if (!Object.hasOwn(sample, part)) {
                        throw new Error('Read the page title, address, selection or text.');
                    }
                    return sample[part];
                },
                hide: async function (selector) {
                    if (!capabilities.includes('page')) {
                        throw new Error('Enable Use the current page in Studio.');
                    }
                    if (live) {
                        return ask_host('hide', selector);
                    }
                    return 2;
                },
                web: async function (url) {
                    if (!capabilities.includes('web')) {
                        throw new Error('Enable Get from the web in Studio.');
                    }
                    return ask_host('web', url);
                },
                native: async function () {
                    throw new Error('A native companion requires an installed export.');
                },
                download: async function (text) {
                    if (live) {
                        if (!capabilities.includes('download')) {
                            throw new Error('Enable Download text in Studio.');
                        }
                        downloads.push(String(text));
                        return true;
                    }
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
            send({ ok: true, result, entries, downloads });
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
    let timer = null;
    let requests = 0;

    /*
     * start_clock() -> limit the action's own running time; waiting for the web does not count
     */
    function start_clock() {
        clearTimeout(timer);
        timer = setTimeout(function () { finish({ ok: false, result: 'Action timed out.' }); }, 1200);
    }

    start_clock();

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

    worker.onmessage = function (reply) {
        const request = reply.data && reply.data.request;
        if (!request) {
            finish(reply.data);
        } else if (++requests > 20) {
            finish({ ok: false, result: 'The action made too many requests.' });
        } else {
            clearTimeout(timer);
            port.postMessage({ request });
        }
    };
    port.onmessage = function (reply) {
        start_clock();
        worker.postMessage({ answer: reply.data });
    };
    worker.onerror = function (error) {
        error.preventDefault();
        const line = Math.max(1, Math.min(event.data.code.split('\n').length, error.lineno - 2));
        const result = error.lineno ? 'Action line ' + line + ': ' + error.message : 'Unable to start the action runner.';
        finish({ ok: false, result });
    };
    worker.postMessage({ input: event.data.input, entries: event.data.entries, capabilities: event.data.capabilities, check: event.data.check, live: event.data.live === true });
});
