'use strict';

import test from 'node:test';
import assert from 'node:assert/strict';
import { adjust_recipe, read_any_recipe, read_article_recipe, read_recipe } from '../personal/recipe.js';

const STORIES = { version: 1, name: 'Reading', origin: 'https://study.example', kind: 'stories' };
const ARTICLE = { version: 2, name: 'Easy text', origin: 'https://study.example', kind: 'article', size: 22 };

// What neither recipe may hold, whoever wrote the file.
const UNSAFE = [{ code: 'return true' }, { selector: 'main' }, { origin: 'https://study.example/token?private' }, { origin: 'https://study.example/' },
    { origin: 'http://study.example' }, { origin: 'https://study.example:8443' }, { origin: 'https://me:pw@study.example' }, { origin: 'https://*.study.example' },
    { origin: 'not an address' }, { origin: 1 }, { kind: 'custom' }, { name: '' }, { name: '  ' }, { name: 'x'.repeat(81) }, { name: 3 },
    { version: 3 }, { version: '1' }, { version: undefined }];

test('Personal recipes only accept the four validated data fields', function () {
    for (const kind of ['stories', 'lessons']) {
        assert.deepEqual(read_recipe({ ...STORIES, kind }), { ...STORIES, kind });
    }
    for (const change of [...UNSAFE, { version: 2 }, { size: 22 }, { kind: 'article' }]) {
        assert.throws(function () { read_recipe({ ...STORIES, ...change }); }, undefined, JSON.stringify(change));
    }
    for (const value of [null, [], 'stories', 1, {}]) {
        assert.throws(function () { read_recipe(value); });
    }
});

test('the article recipe has a version of its own, and version 1 does not change', function () {
    for (const size of [18, 22, 26]) {
        assert.deepEqual(read_article_recipe({ ...ARTICLE, size }), { ...ARTICLE, size });
    }
    for (const change of [...UNSAFE, { version: 1 }, { size: 20 }, { size: '22' }, { size: undefined }, { kind: 'stories' }]) {
        assert.throws(function () { read_article_recipe({ ...ARTICLE, ...change }); }, undefined, JSON.stringify(change));
    }
    assert.throws(function () { read_recipe(ARTICLE); }, undefined, 'an older reader refuses it');
    assert.deepEqual([read_any_recipe(STORIES), read_any_recipe(ARTICLE)], [STORIES, ARTICLE]);
});

test('one value can be adjusted in a copy', function () {
    const given = Object.freeze({ ...ARTICLE });
    assert.deepEqual(adjust_recipe(given, 26), { ...ARTICLE, size: 26 });
    assert.equal(given.size, 22);
    assert.throws(function () { adjust_recipe(given, 40); });
    assert.throws(function () { adjust_recipe(STORIES, 22); }, /nothing to adjust/);
});
