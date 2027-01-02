'use strict';
/*
 * What a recipe does, shown on a made-up page inside the popup. Looking at it changes nothing else:
 * no website is touched and no access is asked for.
 */
import { ARTICLE_SIZES, adjust_recipe, say_recipe } from './recipe.js';

/*
 * part(tag, text) -> a new element with that text
 */
function part(tag, text = '') {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
}

/*
 * sample_for(recipe) -> a small page with the recipe's change on it
 */
function sample_for(recipe) {
    const page = part('div');
    page.className = 'sample';
    page.setAttribute('role', 'img');
    page.setAttribute('aria-label', 'A made-up page. ' + say_recipe(recipe) + '.');
    const text = part('p', 'The tide comes in twice a day.');
    if (recipe.kind === 'article') {
        text.style.fontSize = recipe.size + 'px';
    }
    page.append(part('strong', 'How tides work'), text);
    if (recipe.kind !== 'article') {
        const gone = part('del', recipe.kind === 'stories' ? 'Trending stories' : 'Recommended lessons');
        page.append(gone);
    }
    return page;
}

/*
 * show_preview(place, recipe, on_change) — the facts about a recipe, a sample, and the one value that
 * may be adjusted. on_change(recipe): another size was chosen; the file it came from stays as it is
 */
export function show_preview(place, recipe, on_change) {
    const facts = part('dl');
    for (const [name, value] of [['Name', recipe.name], ['Does', say_recipe(recipe)], ['Only on', recipe.origin], ['Made by', 'The file does not say. Use it only from someone you trust.'], ['Recipe version', String(recipe.version)]]) {
        facts.append(part('dt', name), part('dd', value));
    }
    place.replaceChildren(facts, sample_for(recipe));
    if (recipe.kind !== 'article') {
        return;
    }
    const label = part('label', 'Text size ');
    const choice = part('select');
    for (const size of ARTICLE_SIZES) {
        const option = part('option', String(size));
        option.value = String(size);
        choice.append(option);
    }
    choice.value = String(recipe.size);
    choice.addEventListener('change', function () {
        const changed = adjust_recipe(recipe, Number(choice.value));
        show_preview(place, changed, on_change);
        place.querySelector('select').focus();
        on_change(changed);
    });
    label.append(choice);
    place.append(label);
}
