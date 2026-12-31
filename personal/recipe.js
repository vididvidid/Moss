'use strict';

/*
 * read_recipe(value) -> validate a data-only site rule
 */
export function read_recipe(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        Object.keys(value).length !== 4 || value.version !== 1 ||
        !['stories', 'lessons'].includes(value.kind) ||
        typeof value.name !== 'string' || !value.name.trim() || value.name.length > 80 ||
        typeof value.origin !== 'string') {
        throw new Error('Choose a supported Moss recipe.');
    }
    const origin = new URL(value.origin);
    if (origin.protocol !== 'https:' || origin.origin !== value.origin || origin.port) {
        throw new Error('Choose a single HTTPS site.');
    }
    return { version: 1, kind: value.kind, name: value.name, origin: origin.origin };
}
