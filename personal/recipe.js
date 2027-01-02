'use strict';
/*
 * Recipes are data that people share as a file. There are two, and neither holds code:
 *
 * struct recipe         { version: 1; kind: 'stories' | 'lessons'; name, origin: string; }
 * struct article_recipe { version: 2; kind: 'article'; name, origin: string; size: 18 | 22 | 26; }
 *
 * Version 1 stays exactly as it is. The article has a version of its own, so that an older Moss
 * Personal refuses it instead of guessing.
 */

export const ARTICLE_SIZES = [18, 22, 26];

/*
 * check_site(value) -> the origin of a single HTTPS site; throws for anything else
 */
function check_site(value) {
    const origin = new URL(value);
    if (origin.protocol !== 'https:' || origin.origin !== value || origin.port || origin.hostname.includes('*')) {
        throw new Error('Choose a single HTTPS site.');
    }
    return origin.origin;
}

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
    return { version: 1, kind: value.kind, name: value.name, origin: check_site(value.origin) };
}

/*
 * read_article_recipe(value) -> validate the size of the article text on one site
 */
export function read_article_recipe(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        Object.keys(value).length !== 5 || value.version !== 2 || value.kind !== 'article' ||
        !ARTICLE_SIZES.includes(value.size) ||
        typeof value.name !== 'string' || !value.name.trim() || value.name.length > 80 ||
        typeof value.origin !== 'string') {
        throw new Error('Choose a supported Moss recipe.');
    }
    return { version: 2, kind: 'article', name: value.name, origin: check_site(value.origin), size: value.size };
}

/*
 * read_any_recipe(value) -> validate a recipe of either version
 */
export function read_any_recipe(value) {
    return value && value.version === 2 ? read_article_recipe(value) : read_recipe(value);
}

/*
 * adjust_recipe(recipe, size) -> a copy with another text size; the given recipe stays as it was.
 * Only an article has something to adjust.
 */
export function adjust_recipe(recipe, size) {
    if (read_any_recipe(recipe).version !== 2) {
        throw new Error('This recipe has nothing to adjust.');
    }
    return read_article_recipe({ ...recipe, size });
}

/*
 * say_recipe(recipe) -> what it does, in plain words
 */
export function say_recipe(recipe) {
    return { stories: 'Hides trending stories', lessons: 'Hides recommended lessons', article: 'Article text at ' + recipe.size + ' pixels' }[recipe.kind];
}
