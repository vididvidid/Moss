'use strict';
/*
 * AI connections. Each row says how to reach one assistant; only four kinds of transport
 * exist, so supporting another service is normally one more row.
 *
 *   anthropic  Claude API, called directly with the user's key
 *   openai     any service that speaks the OpenAI chat format, including local models
 *   bridge     a command-line assistant on this computer, through "moss.js bridge"
 *   chat       a website the user is signed in to; the user carries the text across
 *
 * struct ai_config { active: string; connections: { [id]: { model, base_url, remember } } }
 * Keys are stored apart from it: chrome.storage.local when remembered, otherwise session.
 */

export const CONNECTIONS = {
    claude_code: { kind: 'bridge', group: 'Your terminal', label: 'Claude Code', tool: 'claude' },
    codex: { kind: 'bridge', group: 'Your terminal', label: 'Codex', tool: 'codex' },
    gemini_cli: { kind: 'bridge', group: 'Your terminal', label: 'Gemini CLI', tool: 'gemini' },
    claude_chat: { kind: 'chat', group: 'Your signed-in browser', label: 'Claude chat', url: 'https://claude.ai/new' },
    chatgpt_chat: { kind: 'chat', group: 'Your signed-in browser', label: 'ChatGPT', url: 'https://chatgpt.com/' },
    gemini_chat: { kind: 'chat', group: 'Your signed-in browser', label: 'Gemini chat', url: 'https://gemini.google.com/app' },
    anthropic: { kind: 'anthropic', group: 'API key', label: 'Claude API', url: 'https://api.anthropic.com/v1', model: 'claude-opus-5-6', keys: 'https://platform.claude.com/settings/keys' },
    openai: { kind: 'openai', group: 'API key', label: 'OpenAI API', url: 'https://api.openai.com/v1', keys: 'https://platform.openai.com/api-keys' },
    gemini: { kind: 'openai', group: 'API key', label: 'Gemini API', url: 'https://generativelanguage.googleapis.com/v1beta/openai', keys: 'https://aistudio.google.com/apikey' },
    openrouter: { kind: 'openai', group: 'API key', label: 'OpenRouter', url: 'https://openrouter.ai/api/v1', keys: 'https://openrouter.ai/keys' },
    ollama: { kind: 'openai', group: 'Local or custom', label: 'Ollama', url: 'http://127.0.0.1:11434/v1', keyless: true },
    custom: { kind: 'openai', group: 'Local or custom', label: 'Other OpenAI-compatible service', url: '', keyless: true },
};

export const BRIDGE_URL = 'http://127.0.0.1:8377';
const CONFIG_KEY = 'ai';
const SECRETS_KEY = 'ai_keys';
const MAX_REPLY = 400000;

/*
 * secret_slot(id) -> the storage name of a connection's key; terminal tools share one pairing code
 */
function secret_slot(id) {
    return CONNECTIONS[id].kind === 'bridge' ? 'bridge' : id;
}

/*
 * load_ai() -> { active, connections } with only known connections
 */
export async function load_ai() {
    const saved = (await chrome.storage.local.get(CONFIG_KEY))[CONFIG_KEY] || {};
    return {
        active: Object.hasOwn(CONNECTIONS, saved.active) ? saved.active : '',
        connections: saved.connections && typeof saved.connections === 'object' ? saved.connections : {},
    };
}

/*
 * load_key(id) -> the key or pairing code for a connection, or ''
 */
export async function load_key(id) {
    const slot = secret_slot(id);
    for (const area of [chrome.storage.session, chrome.storage.local]) {
        const keys = (await area.get(SECRETS_KEY))[SECRETS_KEY] || {};
        if (typeof keys[slot] === 'string' && keys[slot]) {
            return keys[slot];
        }
    }
    return '';
}

/*
 * save_connection(id, config, key) -> make a connection active and keep its key in one place only
 */
export async function save_connection(id, config, key) {
    const saved = await load_ai();
    saved.active = id;
    saved.connections[id] = { model: config.model || '', base_url: config.base_url || '', remember: config.remember === true };
    await chrome.storage.local.set({ [CONFIG_KEY]: saved });
    const slot = secret_slot(id);
    for (const [area, wanted] of [[chrome.storage.local, config.remember === true], [chrome.storage.session, config.remember !== true]]) {
        const keys = (await area.get(SECRETS_KEY))[SECRETS_KEY] || {};
        delete keys[slot];
        if (wanted && key) {
            keys[slot] = key;
        }
        await area.set({ [SECRETS_KEY]: keys });
    }
}

/*
 * base_url(id, config) -> where a connection lives, without a trailing slash
 */
export function base_url(id, config) {
    const entry = CONNECTIONS[id];
    const raw = config.base_url || (entry.kind === 'bridge' ? BRIDGE_URL : entry.url);
    let url;
    try {
        url = new URL(raw);
    } catch (error) {
        throw new Error('Enter the address of the service, such as http://127.0.0.1:1234/v1.');
    }
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]';
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
        throw new Error('Use an https:// address. http:// is allowed on this computer only.');
    }
    if (entry.kind === 'bridge' && !local) {
        throw new Error('The terminal bridge only runs on this computer.');
    }
    return url.href.replace(/\/+$/, '');
}

/*
 * auth_headers(id, key) -> request headers for a connection
 */
function auth_headers(id, key) {
    const headers = { 'content-type': 'application/json' };
    if (CONNECTIONS[id].kind === 'anthropic') {
        headers['x-api-key'] = key;
        headers['anthropic-version'] = '2026-10-21';
        // Anthropic requires this header to confirm a call made from a browser with the user's own key.
        headers['anthropic-dangerous-direct-browser-access'] = 'true';
    } else if (key) {
        headers.authorization = 'Bearer ' + key;
    }
    return headers;
}

/*
 * error_text(body) -> the readable message inside a service's error response
 */
function error_text(body) {
    let detail = body;
    try {
        const parsed = JSON.parse(body);
        const inner = Array.isArray(parsed) ? parsed[0] : parsed;
        detail = inner.error && inner.error.message ? inner.error.message : (inner.error || inner.message || body);
    } catch (error) {
        // Not JSON; show the text as it came.
    }
    return String(typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 300);
}

/*
 * call(id, config, key, path, body, signal) -> parsed JSON answer, or an error the user can act on
 */
async function call(id, config, key, path, body, signal) {
    const entry = CONNECTIONS[id];
    if (!key && !entry.keyless) {
        throw new Error(entry.kind === 'bridge' ? 'Enter the pairing code shown by the terminal bridge.' : 'Add your ' + entry.label + ' key.');
    }
    const options = { method: body ? 'POST' : 'GET', headers: auth_headers(id, key), signal, credentials: 'omit' };
    if (body) {
        options.body = JSON.stringify(body);
    }
    const url = base_url(id, config) + path;
    let response;
    try {
        response = await fetch(url, options);
    } catch (error) {
        if (error.name === 'AbortError') {
            throw new Error('Stopped.');
        }
        throw new Error(entry.kind === 'bridge' ?
            'The terminal bridge is not running. In the Moss folder run: node tools/moss.js bridge' :
            'Could not reach ' + new URL(url).host + '.');
    }
    const text = await response.text();
    if (!response.ok) {
        const hint = response.status === 401 || response.status === 403 ? ' Check the key or access for ' + entry.label + '.' : '';
        throw new Error(entry.label + ' answered HTTP ' + response.status + '. ' + error_text(text) + hint);
    }
    try {
        return JSON.parse(text);
    } catch (error) {
        throw new Error(entry.label + ' did not answer with JSON. Check the address.');
    }
}

/*
 * list_models(id, config, key, signal) -> model names; for the bridge, an empty list once paired
 */
export async function list_models(id, config, key, signal) {
    const entry = CONNECTIONS[id];
    if (entry.kind === 'bridge') {
        const health = await call(id, config, key, '/health', null, signal);
        if (!Array.isArray(health.tools) || !health.tools.includes(entry.tool)) {
            throw new Error('The bridge is running, but it could not find the "' + entry.tool + '" command.');
        }
        return [];
    }
    const answer = await call(id, config, key, entry.kind === 'anthropic' ? '/models?limit=100' : '/models', null, signal);
    const names = [];
    for (const model of Array.isArray(answer.data) ? answer.data : []) {
        if (model && typeof model.id === 'string') {
            names.push(model.id.replace(/^models\//, ''));
        }
    }
    return names;
}

/*
 * reply_text(kind, answer) -> the assistant's words from one of the supported response shapes
 */
export function reply_text(kind, answer) {
    if (kind === 'bridge') {
        return answer.text;
    }
    if (kind === 'anthropic') {
        if (answer.stop_reason === 'refusal') {
            throw new Error('Claude declined this request. Try describing it differently.');
        }
        if (answer.stop_reason === 'max_tokens') {
            throw new Error('The answer was cut off. Ask for a smaller extension or change.');
        }
        let text = '';
        for (const block of answer.content || []) {
            if (block.type === 'text') {
                text += block.text;
            }
        }
        return text;
    }
    const choice = answer.choices && answer.choices[0];
    if (choice && choice.finish_reason === 'length') {
        throw new Error('The answer was cut off. Ask for a smaller extension or change.');
    }
    return choice && choice.message ? choice.message.content : '';
}

/*
 * ask(id, config, key, system, turns, signal) -> the assistant's reply as text
 */
export async function ask(id, config, key, system, turns, signal) {
    const entry = CONNECTIONS[id];
    const model = config.model || entry.model || '';
    let answer;
    if (entry.kind === 'chat') {
        throw new Error('Copy the request into the chat website.');
    }
    if (entry.kind === 'bridge') {
        answer = await call(id, config, key, '/run', { tool: entry.tool, model, prompt: chat_prompt(system, turns) }, signal);
    } else {
        if (!model) {
            throw new Error('Choose a model for ' + entry.label + ' in the connection settings.');
        }
        answer = entry.kind === 'anthropic' ?
            await call(id, config, key, '/messages', { model, max_tokens: 16000, system, messages: turns }, signal) :
            await call(id, config, key, '/chat/completions', { model, messages: [{ role: 'system', content: system }, ...turns] }, signal);
    }
    const text = reply_text(entry.kind, answer);
    if (typeof text !== 'string' || !text.trim()) {
        throw new Error(entry.label + ' returned an empty answer. Try again.');
    }
    if (text.length > MAX_REPLY) {
        throw new Error(entry.label + ' returned too much text.');
    }
    return text;
}

/*
 * chat_prompt(system, turns) -> one plain-text prompt for tools without separate roles
 */
export function chat_prompt(system, turns) {
    const parts = [system];
    for (const turn of turns) {
        parts.push((turn.role === 'user' ? 'REQUEST' : 'YOUR PREVIOUS ANSWER') + '\n' + turn.content);
    }
    return parts.join('\n\n---\n\n');
}
