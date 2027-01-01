'use strict';
/*
 * The plain fields for an extension's own values.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { change_value, values_in } from '../src/lib/code_values.js';
import { RECIPES } from '../src/lib/site-recipes.js';

const CODE = 'const HOST = \'a.example\'; // Your server\nconst WITH_SOUND = true;\nconst PORT = 443; // Number\nconst INK = \'#ff0000\';\n' +
    'const small = 1;\nfunction f() {\n    const INSIDE = 2;\n}\n';

test('constants in capitals become fields, with their note', function () {
    assert.deepEqual(values_in(CODE), [
        { name: 'HOST', label: 'Host', note: 'Your server', value: 'a.example' },
        { name: 'WITH_SOUND', label: 'With sound', note: '', value: true },
        { name: 'PORT', label: 'Port', note: 'Number', value: 443 },
    ]);
});

test('a changed value stays valid code, whatever is typed', function () {
    for (const typed of ['b.example', 'it\'s', 'back\\slash', 'a\nb', '$& $1', '\'; alert(1); \'']) {
        const code = change_value(CODE, 'HOST', typed);
        assert.equal(values_in(code)[0].value, typed);
        assert.equal(new Function(code + 'return HOST;')(), typed);
    }
    assert.match(change_value(CODE, 'PORT', 8080), /^const PORT = 8080; \/\/ Number$/m);
    assert.match(change_value(CODE, 'WITH_SOUND', false), /^const WITH_SOUND = false;$/m);
    assert.equal(change_value(CODE, 'NOT_THERE', 1), CODE);
});

test('the VPN switch asks for a server in plain fields', function () {
    const names = [];
    for (const value of values_in(RECIPES.proxy_switch.website.code)) {
        names.push(value.name);
    }
    assert.deepEqual(names, ['SCHEME', 'HOST', 'PORT']);
});
