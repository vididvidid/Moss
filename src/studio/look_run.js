'use strict';
/*
 * Shows what an extension adds to a website, such as a button or a game, before it is used. Its
 * code runs here, in an empty see-through page that lies on top of the still copy of the website.
 *
 * Nobody has agreed to this code yet. So this page is sandboxed: it knows nothing about the
 * website or Moss, can contact nobody (see the policy in look_run.html), and only tells Studio
 * whether there is something to see.
 *
 *     Studio -> here   { run: { code, modules, aliases, name } } once, { press: number }
 *     here -> Studio   { look: { made: boolean, commands: string[] } }, { wheel: number }
 */
const roots = [];      // shadow roots, which are closed to everyone else
const commands = [];   // what it puts in the toolbar popup
const values = new Map();
let told = '';

const attach = Element.prototype.attachShadow;
Element.prototype.attachShadow = function (options) {
    const root = attach.call(this, options);
    roots.push(root);
    return root;
};

/*
 * storage() -> a stand-in for localStorage, which a sandboxed page does not have
 */
function storage() {
    const kept = new Map();
    return {
        getItem: function (key) { return kept.has(String(key)) ? kept.get(String(key)) : null; },
        setItem: function (key, value) { kept.set(String(key), String(value)); },
        removeItem: function (key) { kept.delete(String(key)); },
        clear: function () { kept.clear(); },
    };
}
Object.defineProperty(window, 'localStorage', { value: storage() });
Object.defineProperty(window, 'sessionStorage', { value: storage() });

/*
 * nothing() -> something that can be called and read like any API, and does nothing
 */
function nothing() {
    return new Proxy(function () {}, {
        get: function (target, key) { return key === 'then' || typeof key === 'symbol' ? undefined : nothing(); },
        apply: function () { return nothing(); },
    });
}

/*
 * make_api(name) -> the Moss functions that matter for what can be seen; the others do nothing
 */
function make_api(name) {
    const known = {
        moss_preview: true,
        unsafeWindow: window,
        moss: nothing(),
        GM_info: { script: { name, version: '1.0' }, scriptHandler: 'Moss' },
        GM_getValue: function (key, fallback) { return values.has(key) ? values.get(key) : fallback; },
        GM_setValue: function (key, value) { values.set(key, value); },
        GM_deleteValue: function (key) { values.delete(key); },
        GM_listValues: function () { return [...values.keys()]; },
        GM_addStyle: function (css) {
            const style = document.createElement('style');
            style.textContent = css;
            document.head.append(style);
            return style;
        },
        GM_registerMenuCommand: function (caption, run) {
            commands.push({ caption: String(caption), run });
            return commands.length;
        },
    };
    known.GM = new Proxy({}, {
        get: function (target, key) {
            const same = known['GM_' + String(key)];
            return async function (...args) { return typeof same === 'function' ? same(...args) : undefined; };
        },
    });
    return known;
}

/*
 * anything_shown() -> true when the code put something on the page that can be seen
 */
function anything_shown() {
    for (const root of [document.body, ...roots]) {
        for (const node of root.querySelectorAll('*')) {
            const box = node.getBoundingClientRect();
            if (!['STYLE', 'SCRIPT'].includes(node.tagName) && box.width > 0 && box.height > 0) {
                return true;
            }
        }
    }
    return false;
}

/*
 * tell() — say what there is to see, when that changed
 */
function tell() {
    const captions = [];
    for (const command of commands) {
        captions.push(command.caption);
    }
    const look = { made: anything_shown(), commands: captions };
    if (JSON.stringify(look) !== told) {
        told = JSON.stringify(look);
        parent.postMessage({ look }, '*');
    }
}

/*
 * run({ code, modules, aliases, name }) — start the extension as Moss would
 */
function run({ code, modules, aliases, name }) {
    const api = make_api(name);
    const loaded = {};

    /*
     * require(name) -> what that module gives
     */
    function require(module_name) {
        if (!loaded[module_name]) {
            const module = { exports: {} };
            loaded[module_name] = module;
            new Function('module', 'exports', 'require', 'api', modules[module_name])(module, module.exports, require, api);
        }
        return loaded[module_name].exports;
    }

    const names = { ...api, require };
    for (const [alias, module_name] of Object.entries(aliases)) {
        names[alias] = require(module_name);
    }
    for (const [found] of code.matchAll(/\bGM_\w+/g)) {
        names[found] = names[found] || function () {};
    }
    const start = Object.getPrototypeOf(async function () {}).constructor;
    start(...Object.keys(names), code)(...Object.values(names)).catch(function (error) {
        console.warn('Moss preview:', error);
    });
}

window.addEventListener('message', function (event) {
    if (event.source !== parent || !event.data) {
        return;
    }
    if (event.data.run) {
        try {
            run(event.data.run);
        } catch (error) {
            console.warn('Moss preview:', error);
        }
        tell();
        setInterval(tell, 400);
    } else if (commands[event.data.press]) {
        commands[event.data.press].run();
        tell();
    }
});
window.addEventListener('wheel', function (event) {
    if (!event.defaultPrevented) {
        parent.postMessage({ wheel: event.deltaY }, '*');
    }
});
