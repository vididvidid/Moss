'use strict';
/*
 * The project menu in Studio's header. It lists every extension, whether it was built from
 * parts or written in code, and opens the right editor for it.
 */
import { parse_meta } from '../lib/meta.js';
import { load_scripts } from '../lib/store.js';
import { load_projects } from '../lib/studio-projects.js';

/*
 * replace_group(select, id, label, options) — put one labelled group of choices in the menu
 */
function replace_group(select, id, label, options) {
    const old = select.querySelector('#' + id);
    const group = document.createElement('optgroup');
    group.id = id;
    group.label = label;
    group.append(...options);
    if (old) {
        old.remove();
    }
    if (options.length) {
        select.append(group);
    }
}

/*
 * code_choices() -> menu options for extensions written in code, such as imported userscripts
 */
async function code_choices() {
    const options = [];
    for (const script of Object.values(await load_scripts())) {
        if (!script.source || script.source.kind !== 'studio') {
            options.push(new Option(parse_meta(script.code).meta.name || 'Untitled extension', 'code:' + script.id));
        }
    }
    options.sort(function (a, b) { return a.text.localeCompare(b.text); });
    return options;
}

/*
 * fill_code_choices(select) — add the code extensions below the drafts already listed
 */
export async function fill_code_choices(select) {
    const options = await code_choices();
    const chosen = select.value;
    replace_group(select, 'code-choices', 'Written in code', options);
    select.value = chosen;
}

/*
 * fill_choices(select, selected, extra) — list everything and mark what is open; extra is
 * an option for something that is not an extension, or null
 */
export async function fill_choices(select, selected, extra) {
    const code = await code_choices(); // load first, so the menu never shows a half list
    const drafts = [];
    for (const project of load_projects()) {
        drafts.push(new Option(project.name, 'draft:' + project.id));
    }
    select.replaceChildren();
    replace_group(select, 'draft-choices', 'Built with parts', drafts);
    replace_group(select, 'code-choices', 'Written in code', code);
    if (extra !== null) {
        select.append(extra);
    }
    select.value = selected;
}

/*
 * open_choice(value) -> true when the menu value belongs to another page, which then opens
 */
export function open_choice(value) {
    if (value.startsWith('code:')) {
        location.href = 'script.html?id=' + encodeURIComponent(value.slice(5));
        return true;
    }
    if (value.startsWith('draft:')) {
        location.href = 'index.html?project=' + encodeURIComponent(value.slice(6));
        return true;
    }
    return false;
}
