'use strict';
/*
 * The terminal bridge lets Moss Studio ask a command-line assistant on this computer.
 * It listens on loopback only, needs a pairing code, accepts browser extensions and not
 * websites, and can start nothing except the commands in the TOOLS table. The prompt goes
 * through stdin, never through a shell, and each run gets its own empty folder.
 */
import { spawn } from 'node:child_process';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { accessSync, constants } from 'node:fs';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';

export const BRIDGE_PORT = 8377;
const MAX_BODY = 1000000;
const MAX_OUTPUT = 1000000;
const MAX_RUNS = 2;
const RUN_TIMEOUT = 5 * 60 * 1000;

/*
 * struct tool { command: string; args: (dir) -> string[]; model: string; output: string|null }
 * "output" names a file in the run folder that holds the final answer; null reads stdout.
 */
export const TOOLS = {
    claude: {
        command: 'claude', model: '--model', output: null,
        args: function () {
            return ['--print', '--output-format', 'text', '--tools', '', '--safe-mode', '--strict-mcp-config', '--no-session-persistence'];
        },
    },
    codex: {
        command: 'codex', model: '--model', output: 'answer.txt',
        args: function (dir) {
            return ['exec', '--sandbox', 'read-only', '--skip-git-repo-check', '--ephemeral', '--color', 'never', '--cd', dir,
                '--output-last-message', join(dir, 'answer.txt')];
        },
    },
    gemini: {
        command: 'gemini', model: '--model', output: null,
        args: function () { return ['--approval-mode', 'plan', '--skip-trust', '--output-format', 'text']; },
    },
};

/*
 * find_command(name) -> true when an executable with this name is on PATH
 */
export function find_command(name) {
    for (const dir of (process.env.PATH || '').split(delimiter)) {
        for (const suffix of process.platform === 'win32' ? ['.exe', '.cmd'] : ['']) {
            try {
                accessSync(join(dir, name + suffix), constants.X_OK);
                return true;
            } catch (error) {
                // Keep looking in the next PATH entry.
            }
        }
    }
    return false;
}

/*
 * load_token(path, renew) -> the pairing code, created once and readable only by this user
 */
export async function load_token(path, renew = false) {
    if (!renew) {
        try {
            const saved = (await readFile(path, 'utf8')).trim();
            if (/^[a-f0-9]{32}$/.test(saved)) {
                return saved;
            }
        } catch (error) {
            if (error.code !== 'ENOENT') {
                throw error;
            }
        }
    }
    const token = randomBytes(16).toString('hex');
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, token + '\n', { mode: 0o600 });
    await chmod(path, 0o600);
    return token;
}

/*
 * same_token(given, token) -> compare without revealing how much matched
 */
function same_token(given, token) {
    const a = createHash('sha256').update(String(given)).digest();
    const b = createHash('sha256').update(token).digest();
    return timingSafeEqual(a, b);
}

/*
 * read_body(request) -> the request text, up to MAX_BODY bytes
 */
async function read_body(request) {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
        size += chunk.length;
        if (size > MAX_BODY) {
            throw new Error('The request is too large.');
        }
        chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString('utf8');
}

/*
 * run_tool(name, prompt, model, signal, tools) -> the assistant's final answer
 */
export async function run_tool(name, prompt, model, signal, tools = TOOLS) {
    const tool = tools[name];
    const dir = await mkdtemp(join(tmpdir(), 'moss-ai-'));
    try {
        const args = tool.args(dir);
        if (model) {
            args.push(tool.model, model);
        }
        const stdout = await new Promise(function (resolve, reject) {
            const child = spawn(tool.command, args, { cwd: dir, stdio: ['pipe', 'pipe', 'pipe'], signal, timeout: RUN_TIMEOUT });
            let out = '';
            let err = '';
            child.stdout.on('data', function (chunk) {
                out += chunk;
                if (out.length > MAX_OUTPUT) {
                    child.kill();
                }
            });
            child.stderr.on('data', function (chunk) { err = (err + chunk).slice(-2000); });
            child.stdin.on('error', function () {});
            child.on('error', reject);
            child.on('close', function (code) {
                if (code === 0) {
                    resolve(out);
                } else {
                    const detail = (err.trim() || out.trim()).slice(-600);
                    reject(new Error(name + ' stopped' + (code === null ? ' early or took too long' : ' with code ' + code) + '. ' + detail));
                }
            });
            child.stdin.end(prompt);
        });
        return tool.output ? await readFile(join(dir, tool.output), 'utf8') : stdout;
    } finally {
        await rm(dir, { recursive: true, force: true });
    }
}

/*
 * create_bridge(token, options) -> HTTP server; options.tools and options.log are for tests and the CLI
 */
export function create_bridge(token, options = {}) {
    const tools = options.tools || TOOLS;
    const log = options.log || function () {};
    let running = 0;

    /*
     * available() -> tool names installed on this computer
     */
    function available() {
        const names = [];
        for (const name of Object.keys(tools)) {
            if (tools[name].command === process.execPath || find_command(tools[name].command)) {
                names.push(name);
            }
        }
        return names;
    }

    /*
     * handle(request, signal) -> { status, body } for one authorized request
     */
    async function handle(request, signal) {
        if (request.method === 'GET' && request.url === '/health') {
            return { status: 200, body: { ok: true, tools: available() } };
        }
        if (request.method !== 'POST' || request.url !== '/run') {
            return { status: 404, body: { error: 'Unknown bridge request.' } };
        }
        let job;
        try {
            job = JSON.parse(await read_body(request));
        } catch (error) {
            return { status: 400, body: { error: error.message } };
        }
        if (!job || !Object.hasOwn(tools, job.tool) || !available().includes(job.tool)) {
            return { status: 400, body: { error: 'That assistant is not available.' } };
        }
        if (typeof job.prompt !== 'string' || !job.prompt.trim()) {
            return { status: 400, body: { error: 'The prompt is empty.' } };
        }
        // A model name may never look like another command-line option.
        if (job.model && (typeof job.model !== 'string' || !/^[a-z0-9][\w.:/-]{0,99}$/i.test(job.model))) {
            return { status: 400, body: { error: 'That model name is not valid.' } };
        }
        if (running >= MAX_RUNS) {
            return { status: 429, body: { error: 'Wait for the current request to finish.' } };
        }
        running++;
        const started = Date.now();
        log(job.tool + ' started');
        try {
            const text = await run_tool(job.tool, job.prompt, job.model, signal, tools);
            log(job.tool + ' finished in ' + Math.round((Date.now() - started) / 1000) + ' s');
            return { status: 200, body: { text } };
        } catch (error) {
            log(job.tool + ' failed');
            return { status: 502, body: { error: error.message } };
        } finally {
            running--;
        }
    }

    return createServer(async function (request, response) {
        const origin = request.headers.origin;
        const host = String(request.headers.host || '').replace(/:\d+$/, '');
        const headers = { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };

        /*
         * send(status, body) -> finish the response
         */
        function send(status, body) {
            response.writeHead(status, headers);
            response.end(body ? JSON.stringify(body) : undefined);
        }

        // The Host check stops a website from reaching the bridge by re-pointing its own domain here.
        if (!['127.0.0.1', 'localhost'].includes(host) || (origin !== undefined && !/^chrome-extension:\/\/[a-p]{32}$/.test(origin))) {
            send(403, { error: 'Only browser extensions on this computer may use the bridge.' });
            return;
        }
        if (origin) {
            headers['access-control-allow-origin'] = origin;
            headers.vary = 'Origin';
        }
        if (request.method === 'OPTIONS') {
            headers['access-control-allow-headers'] = 'authorization, content-type';
            headers['access-control-allow-methods'] = 'GET, POST';
            headers['access-control-allow-private-network'] = 'true';
            send(204);
            return;
        }
        const given = /^Bearer (.+)$/.exec(request.headers.authorization || '');
        if (!given || !same_token(given[1], token)) {
            send(401, { error: 'The pairing code does not match.' });
            return;
        }
        const stop = new AbortController();
        response.on('close', function () {
            if (!response.writableEnded) {
                stop.abort();
            }
        });
        const result = await handle(request, stop.signal);
        if (!response.destroyed) {
            send(result.status, result.body);
        }
    });
}

/*
 * start_bridge(options) -> run the bridge in this terminal until it is stopped
 */
export async function start_bridge(options = {}) {
    const path = join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'moss', 'bridge-token');
    const token = await load_token(path, options.renew);
    const port = options.port || BRIDGE_PORT;
    const server = create_bridge(token, { log: function (line) { console.log(new Date().toLocaleTimeString() + '  ' + line); } });
    await new Promise(function (resolve, reject) {
        server.once('error', reject);
        server.listen(port, '127.0.0.1', resolve);
    });
    const found = [];
    for (const name of Object.keys(TOOLS)) {
        if (find_command(TOOLS[name].command)) {
            found.push(name);
        }
    }
    console.log('Moss bridge is ready at http://127.0.0.1:' + port);
    console.log('Assistants found: ' + (found.join(', ') || 'none. Install Claude Code, Codex or Gemini CLI first.'));
    console.log('Pairing code: ' + token);
    console.log('In Studio choose Build with AI, Connection, then paste the code. Press Ctrl+C to stop.');
    return server;
}
