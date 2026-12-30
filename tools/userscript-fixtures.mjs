'use strict';

import { execFileSync } from 'node:child_process';
import { createHash, createPublicKey, X509Certificate } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createServer as create_secure_server } from 'node:https';
import { join } from 'node:path';

export const PAGES = {
    codeforces: 'https://codeforces.com/problemset/problem/1/A',
    whatsapp: 'https://web.whatsapp.com/',
    youtube: 'https://www.youtube.com/',
    ai: 'https://chatgpt.com/',
    monk: 'https://compat.example.test/?monk=static',
    follow: 'https://compat.example.test/follow',
    follow_child: 'https://companion.example.test/follow',
    otp: 'https://compat.example.test/otp',
    forward: 'https://compat.example.test/forward',
    generic: 'https://compat.example.test/',
};

const HTML = {
    [PAGES.codeforces]: '<div class="problem-statement"><div class="header"><div class="title">Fixture problem</div></div><p>Example statement</p></div>',
    [PAGES.whatsapp]: [
        '<h1>WhatsApp</h1><div style="position:fixed;top:10px;right:10px">',
        '<button>A</button><button>B</button><button>C</button><button>D</button><button>E</button></div>',
        '<img id="photo" style="position:fixed;top:15%;left:20%;width:60%;height:70%">',
        '<script>const shape = \'<svg xmlns="http://www.w3.org/2000/svg" width="500" height="400"><rect width="500" height="400" fill="blue"/></svg>\';',
        'document.querySelector("#photo").src = URL.createObjectURL(new Blob([shape], {type:"image/svg+xml"}));</script>',
    ].join(''),
    [PAGES.ai]: '<main><div data-message-author-role="user">Fixture message</div></main><form><textarea id="prompt-textarea"></textarea></form>',
    [PAGES.monk]: '<script>window.page_script_ran=true</script><h1>Minimal fixture</h1>',
    [PAGES.follow_child]: '<p style="position:fixed;left:12px;top:12px;margin:0">Answer from companion</p>',
    [PAGES.follow]: '<button id="target" onclick="this.textContent=\'Clicked by fixture\'">Local target</button><input id="handoff" style="position:fixed;left:12px;top:96px" aria-label="Handoff result">',
    [PAGES.otp]: '<h1>Verify your phone</h1><p>Enter the code sent by SMS.</p><label>Verification code <input autocomplete="one-time-code"></label>',
};

const PORTABLE_PAGE = [
    '<script>window.sawEarly = document.documentElement.dataset.portable;</script>',
    '<button id="write">Write value</button>',
].join('');

/*
 * listen(server) -> bind a fixture server to loopback
 */
async function listen(server) {
    await new Promise(function (resolve, reject) {
        server.once('error', reject).listen(0, '127.0.0.1', resolve);
    });
    return server.address().port;
}

/*
 * page_html(body) -> the common browser fixture wrapper
 */
function page_html(body) {
    return '<!doctype html><html><head><meta charset="utf-8"><title>Fixture</title></head><body>' + body + '</body></html>';
}

/*
 * route_fixtures(context) -> render site-shaped documents without visiting the sites
 */
export async function route_fixtures(context) {
    await context.route(/^https?:/, async function (route) {
        const request = route.request();
        const url = new URL(request.url());
        if (url.hostname === '127.0.0.1' ||
            (url.host === 'mail.google.com' && url.pathname.startsWith('/mail/u/0/feed/atom')) ||
            (url.host === 'mail.sthithaquantum.com' && url.pathname === '/' && /^\?\/(AppData|Json)\//.test(url.search))) {
            await route.continue();
        } else if (request.resourceType() === 'document') {
            await route.fulfill({ contentType: 'text/html', body: page_html(HTML[request.url()] || '<h1>Fixture</h1>') });
        } else {
            await route.abort();
        }
    });
}

/*
 * portable_response(request, response) -> serve dependencies and pages for the API probe
 */
function portable_response(request, response) {
    if (request.url === '/helper.js') {
        response.writeHead(200, { 'Content-Type': 'text/javascript' });
        response.end('function fixture_message(text, data) { return text + ":" + data; }');
    } else if (request.url === '/note.txt') {
        response.writeHead(200, { 'Content-Type': 'text/plain' }).end('resource');
    } else if (request.url === '/data.json') {
        response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"value":"xhr"}');
    } else if (request.url.startsWith('/portable/')) {
        const frame = request.url === '/portable/first' ? '<iframe src="/portable/frame"></iframe>' : '';
        response.writeHead(200, { 'Content-Type': 'text/html' }).end(page_html(PORTABLE_PAGE + frame));
    } else {
        response.writeHead(404).end();
    }
}

/*
 * mail_response(request, response, state) -> serve synthetic mail; never send a message
 */
async function mail_response(request, response, state) {
    if (request.headers.host === 'mail.google.com' && request.url.startsWith('/mail/u/0/feed/atom')) {
        state.atom_requests++;
        const xml = '<feed><entry><title>Verification code: 428691</title><summary>Fixture code</summary>' +
            '<issued>' + new Date().toISOString() + '</issued><email>test@compat.example.test</email></entry></feed>';
        response.writeHead(200, { 'Content-Type': 'application/atom+xml' }).end(xml);
    } else if (request.headers.host === 'mail.sthithaquantum.com' && request.url.startsWith('/?/AppData/')) {
        response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
            Auth: true, System: { token: 'fixture-token' }, accountHash: 'fixture-account',
        }));
    } else if (request.headers.host === 'mail.sthithaquantum.com' && request.method === 'POST') {
        let text = '';
        for await (const chunk of request) {
            text += chunk;
        }
        const body = JSON.parse(text);
        state.actions.push(body.Action);
        if (body.Action === 'MessageList') {
            response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
                Result: { Collection: [{ uid: state.uid, subject: 'Fixture mail' }] },
            }));
        } else {
            response.writeHead(405).end();
        }
    } else {
        response.writeHead(404).end();
    }
}

/*
 * start_fixtures(temp) -> isolated HTTP and pinned TLS fixture endpoints
 */
export async function start_fixtures(temp) {
    const key_file = join(temp, 'key.pem');
    const cert_file = join(temp, 'cert.pem');
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
        '-keyout', key_file, '-out', cert_file, '-subj', '/CN=mail.google.com',
        '-addext', 'subjectAltName=DNS:mail.google.com,DNS:mail.sthithaquantum.com'], { stdio: 'ignore' });
    const key = await readFile(key_file);
    const cert = await readFile(cert_file);
    const public_key = createPublicKey(new X509Certificate(cert).publicKey.export({ type: 'spki', format: 'pem' }));
    const pin = createHash('sha256').update(public_key.export({ type: 'spki', format: 'der' })).digest('base64');
    const state = { uid: 1, atom_requests: 0, actions: [] };
    const secure = create_secure_server({ key: key, cert: cert }, function (request, response) {
        mail_response(request, response, state).catch(function () {
            response.writeHead(500).end();
        });
    });
    const local = createServer(portable_response);
    const local_port = await listen(local);
    const tls_port = await listen(secure);
    return { local: local, secure: secure, origin: 'http://127.0.0.1:' + local_port, port: tls_port, pin: pin, state: state };
}
