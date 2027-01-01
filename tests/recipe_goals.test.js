'use strict';

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GOALS, suggested } from '../src/lib/recipe_goals.js';
import { RECIPES } from '../src/lib/site-recipes.js';

test('every ready-made website extension is in exactly one goal', function () {
    const placed = [];
    for (const goal of GOALS) {
        placed.push(...goal.recipes);
        assert.ok(goal.recipes.length <= 6, goal.title + ' stays short enough to read');
    }
    assert.deepEqual([...placed].sort(), Object.keys(RECIPES).sort());
});

test('a website gets what was made for it first, and nothing made for another one', function () {
    assert.equal(suggested('', '').length, 6);
    const youtube = suggested('', 'www.youtube.com');
    assert.deepEqual(youtube.slice(0, 3).sort(), ['calm_video', 'no_shorts', 'video_ads']);
    const other = suggested('', 'example.com');
    assert.equal(other.length, 6);
    assert.ok(!other.includes('no_shorts') && !other.includes('video_ads'));
    assert.ok(!suggested('hide', 'notyoutube.com').includes('video_ads'));
    assert.ok(suggested('hide', 'google.com').includes('plain_search'));
});
