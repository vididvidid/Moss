'use strict';
/*
 * Blocks for websites: the code they become, and getting the blocks back out of it.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plan } from '../src/lib/bundler.js';
import { EVENTS, new_blocks, new_piece, put_blocks, read_blocks, STEPS, to_do } from '../src/lib/page_blocks.js';
import { page_parts } from '../src/lib/live_check.js';

const NASTY = 'a"b\'c`${1}\\ */ \n\u2028 </script> // ==/Moss==';

/*
 * filled(kinds, type, text) -> a piece with every field filled in
 */
function filled(kinds, type, text) {
    const piece = new_piece(kinds, type);
    for (const field of kinds[type].fields) {
        if (field.kind === 'part') {
            piece[field.id] = { selector: 'p[title="' + text.replace(/["\\\n\u2028]/g, '') + '"]', name: 'Text' };
        } else if (field.kind === 'text') {
            piece[field.id] = text;
        }
    }
    return piece;
}

/*
 * everything(text) -> one of each event, each with one of each step
 */
function everything(text) {
    const stacks = [];
    for (const event of Object.keys(EVENTS)) {
        const stack = filled(EVENTS, event, text);
        for (const step of Object.keys(STEPS)) {
            stack.steps.push(filled(STEPS, step, text));
        }
        stacks.push(stack);
    }
    return stacks;
}

test('every block becomes code that runs in Moss, whatever is typed in it', async function () {
    for (const text of ['Hello', NASTY]) {
        const code = put_blocks(new_blocks('example.com'), everything(text));
        new Function('GM_addStyle', 'GM_registerMenuCommand', 'toast', code); // throws when it is not valid
        const result = await plan({ id: 'x', code, options: {} }, { sources: { module: async function () { return 'module.exports = function () {};'; } }, settings: {}, target: 'moss' });
        assert.deepEqual(result.errors, []);
    }
});

test('the blocks come back out of the code', function () {
    const code = put_blocks(new_blocks('example.com'), everything(NASTY));
    assert.deepEqual(read_blocks(code), { stacks: everything(NASTY), by_hand: false });
    assert.equal(read_blocks(code.replace('toast(', 'console.log(')).by_hand, true);
    assert.equal(read_blocks('// ==Moss==\n// name: A\n// ==/Moss==\nvoid 0;'), null);
});

test('what is not filled in yet is named, and left out of the code', function () {
    const stacks = [new_piece(EVENTS, 'open')];
    assert.equal(to_do(stacks), '');
    stacks[0].steps.push(new_piece(STEPS, 'hide'));
    assert.match(to_do(stacks), /Pick a part/);
    assert.ok(!put_blocks(new_blocks('example.com'), stacks).includes('GM_addStyle('));
});

test('the live preview knows which parts the blocks are about, but not those of an own screen', function () {
    const stack = new_piece(EVENTS, 'open');
    stack.steps.push({ type: 'click', part: { selector: '#buy', name: 'Button' } });
    assert.deepEqual(page_parts(put_blocks(new_blocks('example.com'), [stack])).selectors, ['#buy']);
    const game = '// ==Moss==\n// name: Game\n// use: moss/ui/screen as screen\n// ==/Moss==\nconst css = ".card { color: red }";\nbox.querySelector(".card");';
    assert.deepEqual(page_parts(game), { selectors: [], styles: [], made: [], sure: [] });
});
