'use strict';

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { read_json } from '../src/lib/mend_json.js';
import { RECIPES } from '../src/lib/site-recipes.js';

const GRAIN = {
    summary: 'Film "grain", and a path C:\\x',
    website: {
        name: 'Cinema', sites: ['music.youtube.com'], early: true,
        css: '/* Grain */\nbody::after { background: url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\'/%3E"); }\n[title="Shorts"], a[href*="x"] { color: #fff }\n@media (x) { * { top: 0 } }',
        code: 'const say = "on, off";\nif (/\\d+_\\w/.test(say)) { GM_log(`"${say}"`); }',
    },
};

/*
 * The ways in which an answer has arrived from a chat, each as a function of good JSON.
 */
const WAYS = {
    'signs escaped': function (json) { return json.replace(/[*`_@]/g, '\\$&').replaceAll(']:', ']\\:') + '&#x20;'; },
    'line ends escaped': function (json) { return json.replaceAll('\n', '\\\n').replaceAll('\\\n  ', '\\\n&#x20; '); },
    'quote marks escaped twice': function (json) { return json.replaceAll('\\"', '\\\\"').replaceAll('http://', 'http\\://').replaceAll('www.', 'www\\.'); },
    'address made a link': function (json) { return json.replace('"music.youtube.com"', '"[music.youtube.com](http://music.youtube.com)"').replaceAll('*', '\\*'); },
    'real line breaks': function (json) { return json.replaceAll('\\n', '\n'); },
    'unseen signs': function (json) { return '\u200b' + json.replaceAll('  "', '\u00a0 "'); },
};

for (const [way, damage] of Object.entries(WAYS)) {
    test('a copied answer is read: ' + way, function () {
        assert.deepEqual(read_json(damage(JSON.stringify(GRAIN, null, 2))), GRAIN);
    });
}

test('all of it at once, in every ready-made extension', function () {
    for (const [id, recipe] of Object.entries(RECIPES)) {
        // A chat that escapes twice does so for every quote mark; other double ones are real.
        const value = { summary: id, website: { css: recipe.website.css || '', code: recipe.website.code } };
        const json = JSON.stringify(value, null, 2);
        for (const names of [['signs escaped'], ['signs escaped', 'line ends escaped'], ['quote marks escaped twice', 'signs escaped', 'line ends escaped']]) {
            let text = json;
            for (const name of names) {
                text = WAYS[name](text);
            }
            assert.deepEqual(read_json(text), value, id + ': ' + names.join(', '));
        }
    }
});

test('a quote mark the chat forgot to escape', function () {
    assert.equal(read_json('{"css": "a[title="x"] { top: 0 }", "code": "say("hi")"}').css, 'a[title="x"] { top: 0 }');
});

test('good JSON is not touched, and half an answer is still an error', function () {
    assert.deepEqual(read_json('{"a":"\\\\*","b":"&#x20;"}'), { a: '\\*', b: '&#x20;' });
    assert.throws(function () { read_json('{"summary":"half'); }, SyntaxError);
});
