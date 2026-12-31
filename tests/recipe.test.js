'use strict';

import test from 'node:test';
import assert from 'node:assert/strict';
import { read_recipe } from '../personal/recipe.js';

test('Personal recipes only accept the four validated data fields', function () {
    const recipe = { version: 1, name: 'Reading', origin: 'https://study.example', kind: 'stories' };
    assert.deepEqual(read_recipe(recipe), recipe);
    for (const change of [{ version: 2 }, { code: 'return true' }, { origin: 'https://study.example/token?private' },
        { origin: 'http://study.example' }, { kind: 'custom' }, { name: '' }]) {
        assert.throws(function () { read_recipe({ ...recipe, ...change }); });
    }
});
