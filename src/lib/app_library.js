'use strict';
/*
 * The App Library look: folders that show three large icons and, when there are more than
 * four, the rest as a small cluster in the last corner. Styles are in src/app-library.css.
 */

/*
 * el(tag, class_name, ...children) -> a new element; strings become text
 */
export function el(tag, class_name, ...children) {
    const node = document.createElement(tag);
    if (class_name) {
        node.className = class_name;
    }
    node.append(...children);
    return node;
}

/*
 * press_button(class_name, label, run, ...children) -> a button named for screen readers
 */
function press_button(class_name, label, run, ...children) {
    const button = el('button', class_name, ...children);
    button.type = 'button';
    button.setAttribute('aria-label', label);
    button.title = label;
    button.addEventListener('click', run);
    return button;
}

/*
 * app_picture(item) -> its icon; a picture that cannot load is replaced by the first letter
 */
export function app_picture(item) {
    const image = el('img', 'app-icon');
    image.alt = '';
    image.referrerPolicy = 'no-referrer';
    image.draggable = false;
    image.addEventListener('error', function () {
        image.replaceWith(el('span', 'app-icon app-letter', item.name.slice(0, 1).toUpperCase()));
    });
    image.src = item.icon;
    return image;
}

/*
 * app_button(item, problem, on_open) -> one icon to press. Off ones are faded, broken ones marked
 */
export function app_button(item, problem, on_open) {
    const off = item.script === null || !item.script.enabled;
    const label = item.name + (item.script === null ? ', draft' : off ? ', off' : ', on') + (problem ? ', needs attention' : '');
    const button = press_button('app extension' + (off ? ' is-off' : ''), label, function () { on_open(item); }, app_picture(item));
    button.dataset.key = item.key;
    if (problem) {
        button.append(el('i', 'app-problem', '!'));
    }
    return button;
}

/*
 * app_cell(item, host) -> an icon with its name under it. The button already says the name
 */
function app_cell(item, host) {
    const name = el('span', 'app-name', item.name);
    name.setAttribute('aria-hidden', 'true');
    name.title = item.name;
    return el('div', 'app-cell', app_button(item, host.problem(item), host.open), name);
}

/*
 * folder_card(name, items, host) -> a folder. host: { open(item), folder(name), problem(item) }
 */
export function folder_card(name, items, host) {
    const box = el('div', 'folder-box');
    const large = items.length > 4 ? 3 : 4;
    for (const item of items.slice(0, large)) {
        box.append(app_cell(item, host));
    }
    if (items.length > 4) {
        const rest = [];
        for (const item of items.slice(3, 7)) {
            rest.push(app_picture(item));
        }
        const cluster = press_button('app-cluster', 'All ' + items.length + ' in ' + name, function () { host.folder(name); }, ...rest);
        box.append(el('div', 'app-cell', cluster, el('span', 'app-name', (items.length - large) + ' more')));
    }
    const title = press_button('folder-name', 'Open ' + name, function () { host.folder(name); }, name);
    const card = el('section', 'folder', box, title);
    card.dataset.folder = name;
    return card;
}

/*
 * app_grid(items, host) -> icons with their names, as inside an open folder
 */
export function app_grid(items, host) {
    const grid = el('div', 'app-grid');
    for (const item of items) {
        grid.append(app_cell(item, host));
    }
    return grid;
}

/*
 * app_sheet(item, host) -> what one extension is and what can be done with it
 *   host: { problem(item), toggle(item, on), actions: [{ label, style, run }] }
 */
export function app_sheet(item, host) {
    const text = el('div', 'sheet-text', el('h2', '', item.name), el('p', '', item.note));
    const sheet = el('div', 'app-sheet', el('div', 'sheet-head', app_picture(item), text));
    if (item.meta && item.meta.description) {
        sheet.append(el('p', 'sheet-about', item.meta.description));
    }
    if (host.problem(item)) {
        sheet.append(el('p', 'sheet-problem', host.problem(item)));
    }
    if (item.script !== null) {
        const input = el('input', 'switch');
        input.type = 'checkbox';
        input.checked = !!item.script.enabled;
        input.addEventListener('change', function () { host.toggle(item, input.checked); });
        sheet.append(el('label', 'sheet-switch', el('span', '', 'On'), input));
    }
    const row = el('div', 'sheet-actions');
    for (const action of host.actions) {
        const button = el('button', 'btn ' + (action.style || ''), action.label);
        button.type = 'button';
        button.addEventListener('click', action.run);
        row.append(button);
    }
    sheet.append(row);
    return sheet;
}
