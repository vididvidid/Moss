'use strict';

import { validate_blocks } from './studio-blocks.js';

export const PRIMARY_ACTION = 'primary';
export const MAX_ACTIONS = 12;

/*
 * validate_actions(spec, places) -> validated additional actions and placement bindings
 */
export function validate_actions(spec, places) {
    const actions = spec.actions === undefined ? [] : spec.actions;
    if (!Array.isArray(actions) || actions.length >= MAX_ACTIONS) {
        throw new Error('actions: use up to ' + MAX_ACTIONS + ' actions, including the primary action.');
    }
    const ids = new Set([PRIMARY_ACTION]);
    for (let i = 0; i < actions.length; i++) {
        const action = actions[i];
        if (!action || typeof action.id !== 'string' || !/^[a-z0-9_-]{1,48}$/.test(action.id) || ids.has(action.id)) {
            throw new Error('actions[' + i + '].id: use a unique action ID.');
        }
        ids.add(action.id);
        for (const [field, max] of [['label', 80], ['code', 50000]]) {
            if (typeof action[field] !== 'string' || !action[field].trim() || action[field].length > max) {
                throw new Error('actions[' + i + '].' + field + ': enter text up to ' + max + ' characters.');
            }
        }
        if (action.blocks !== undefined) {
            validate_blocks(action.blocks, 'actions[' + i + '].blocks');
        }
    }
    if (spec.blocks !== undefined) {
        validate_blocks(spec.blocks);
    }
    const bindings = spec.bindings === undefined ? {} : spec.bindings;
    if (!bindings || typeof bindings !== 'object' || Array.isArray(bindings)) {
        throw new Error('bindings: assign actions by placement.');
    }
    for (const [place, id] of Object.entries(bindings)) {
        if (!Object.hasOwn(places, place) || !ids.has(id)) {
            throw new Error('bindings.' + place + ': choose an existing placement and action.');
        }
    }
    const layout = spec.layout || [];
    for (let i = 0; i < layout.length; i++) {
        if (layout[i].type === 'action_button' && !ids.has(layout[i].action)) {
            throw new Error('layout[' + i + '].action: choose an existing action.');
        }
    }
    return { actions, bindings };
}

/*
 * actions_for(spec) -> primary and additional actions with stable IDs
 */
export function actions_for(spec) {
    return [{ id: PRIMARY_ACTION, label: spec.label, code: spec.code, blocks: spec.blocks }, ...(spec.actions || [])];
}

/*
 * dispatch_factory(handlers) -> invoke an authored action with validated input
 */
function dispatch_factory(handlers) {
    return async function (id, input) {
        if (!handlers.has(id)) {
            throw new Error('Unknown action.');
        }
        if (!input || typeof input.text !== 'string' || input.text.length > 100000) {
            throw new Error('Enter text up to 100,000 characters.');
        }
        const result = await handlers.get(id)({ text: input.text });
        if (!['string', 'number', 'boolean'].includes(typeof result)) {
            throw new Error('Return text, a number or a boolean.');
        }
        return result;
    };
}

/*
 * action_bundle(actions) -> explicitly selected action bodies and their dispatcher
 */
export function action_bundle(actions) {
    const entries = [];
    const definitions = [];
    for (let i = 0; i < actions.length; i++) {
        const name = 'studio_action_' + i;
        definitions.push('async function ' + name + '(input) {\n' + actions[i].code + '\n}');
        entries.push('[' + JSON.stringify(actions[i].id) + ', ' + name + ']');
    }
    return definitions.join('\n') + '\nconst dispatch_action = (' + dispatch_factory.toString() +
        ')(new Map([' + entries.join(', ') + ']));\n';
}
