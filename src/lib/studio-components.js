'use strict';

export const COMPONENTS = {
    action_button: { label: 'Extra action button', text: 'Run action' },
    heading: { label: 'Heading', singleton: true },
    field: { label: 'Input', singleton: true, required: true },
    button: { label: 'Action button', singleton: true, required: true },
    result: { label: 'Result', singleton: true, required: true },
    text: { label: 'Text', text: 'Add a short instruction.' },
    section: { label: 'Section', text: 'More information', detail: 'Describe this part of your extension.' },
    list: { label: 'List', text: 'First item\nSecond item' },
    note: { label: 'Status note', text: 'Ready' },
    progress: { label: 'Progress', text: 'Running action' },
    search_list: { label: 'Searchable list', text: 'First item\nSecond item', detail: 'Search items' },
    confirm: { label: 'Action confirmation', text: 'Run this action?', detail: 'Confirm that you want to continue.', singleton: true },
    toast: { label: 'Action toast', text: 'Action completed', singleton: true },
    help: { label: 'Help dialog', text: 'Help', detail: 'Explain how to use this extension.' },
};

export const PARTS = {
    instructions: { label: 'Instructions and help', types: ['section', 'help'] },
    feedback: { label: 'Status and progress', types: ['note', 'progress'] },
    checklist: { label: 'Section and list', types: ['section', 'list'] },
    search: { label: 'Search and list', types: ['search_list'] },
    settings: { label: 'Settings instructions', types: ['section', 'note'] },
    confirmation: { label: 'Confirm before running', types: ['confirm'] },
};

/*
 * make_block(type) -> independent instance of one reusable Studio control
 */
export function make_block(type) {
    const entry = COMPONENTS[type];
    const block = { id: crypto.randomUUID(), type };
    for (const key of ['text', 'detail']) {
        if (entry[key] !== undefined) {
            block[key] = entry[key];
        }
    }
    return block;
}

/*
 * validate_layout(layout, default_layout) -> validated component data
 */
export function validate_layout(layout, default_layout) {
    if (layout === undefined) {
        return default_layout;
    }
    if (!Array.isArray(layout) || layout.length > 24) {
        throw new Error('layout: use up to 24 components.');
    }
    const ids = new Set();
    const types = new Set();
    for (let i = 0; i < layout.length; i++) {
        const block = layout[i];
        const path = 'layout[' + i + ']';
        if (!block || typeof block.id !== 'string' || !/^[a-z0-9_-]{1,48}$/.test(block.id) || ids.has(block.id)) {
            throw new Error(path + '.id: use a unique component ID.');
        }
        ids.add(block.id);
        const entry = Object.hasOwn(COMPONENTS, block.type) && COMPONENTS[block.type];
        if (!entry || (entry.singleton && types.has(block.type))) {
            throw new Error(path + '.type: choose an available component.');
        }
        types.add(block.type);
        for (const field of ['text', 'detail']) {
            if (entry[field] !== undefined && (typeof block[field] !== 'string' || block[field].length > 500)) {
                throw new Error(path + '.' + field + ': use up to 500 characters.');
            }
        }
    }
    for (const [type, entry] of Object.entries(COMPONENTS)) {
        if (entry.required && !types.has(type)) {
            throw new Error('layout: add a ' + type + ' component.');
        }
    }
    return layout;
}

/*
 * render_progress(block) -> create the progress component
 */
function render_progress(block) {
    const progress = document.createElement('progress');
    progress.setAttribute('aria-label', block.text);
    progress.hidden = true;
    return progress;
}

/*
 * render_toast(block) -> create the toast component
 */
function render_toast(block) {
    const toast = document.createElement('output');
    toast.setAttribute('role', 'status');
    toast.dataset.toast = block.text;
    toast.hidden = true;
    return toast;
}

/*
 * render_search_list(block) -> create the search list component
 */
function render_search_list(block) {
    const wrapper = document.createElement('div');
    const label = document.createElement('label');
    label.textContent = block.detail;
    const input = document.createElement('input');
    input.type = 'search';
    label.append(input);
    const list = document.createElement('ul');
    const status = document.createElement('output');
    status.setAttribute('role', 'status');
    const items = [];
    for (const line of block.text.split('\n')) {
        if (line.trim()) {
            const item = document.createElement('li');
            item.textContent = line.trim();
            items.push(item);
            list.append(item);
        }
    }
    /*
     * filter_items() -> keep matching entries visible and report the empty state
     */
    function filter_items() {
        const query = input.value.trim().toLowerCase();
        let remaining = 0;
        for (const item of items) {
            item.hidden = !item.textContent.toLowerCase().includes(query);
            if (!item.hidden) {
                remaining++;
            }
        }
        status.textContent = remaining ? '' : 'No matching items.';
    }
    input.addEventListener('input', filter_items);
    filter_items();
    wrapper.append(label, list, status);
    return wrapper;
}

/*
 * render_confirm(block) -> create the confirm component
 */
function render_confirm(block) {
    const dialog = document.createElement('dialog');
    dialog.dataset.confirm = 'true';
    const title = document.createElement('h2');
    title.id = 'confirm-' + block.id;
    title.textContent = block.text;
    dialog.setAttribute('aria-labelledby', title.id);
    const body = document.createElement('p');
    body.textContent = block.detail;
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.textContent = 'Cancel';
    cancel.autofocus = true;
    cancel.addEventListener('click', function () { dialog.close('cancel'); });
    const accept = document.createElement('button');
    accept.type = 'button';
    accept.textContent = 'Continue';
    accept.addEventListener('click', function () { dialog.close('confirm'); });
    dialog.append(title, body, cancel, accept);
    return dialog;
}

/*
 * render_help(block) -> create the help component
 */
function render_help(block) {
    const wrapper = document.createElement('div');
    const open = document.createElement('button');
    open.type = 'button';
    open.textContent = block.text;
    const dialog = document.createElement('dialog');
    const label = document.createElement('h2');
    label.id = 'help-' + block.id;
    label.textContent = block.text;
    dialog.setAttribute('aria-labelledby', label.id);
    const body = document.createElement('p');
    body.textContent = block.detail;
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'Close';
    close.autofocus = true;
    open.addEventListener('click', function () { dialog.showModal(); });
    close.addEventListener('click', function () { dialog.close(); });
    dialog.addEventListener('close', function () { open.focus(); });
    dialog.append(label, body, close);
    wrapper.append(open, dialog);
    return wrapper;
}

/*
 * render_section(block) -> create the section component
 */
function render_section(block) {
    const section = document.createElement('section');
    section.className = 'studio-section';
    const heading = document.createElement('h2');
    heading.textContent = block.text;
    const description = document.createElement('p');
    description.textContent = block.detail;
    section.append(heading, description);
    return section;
}

/*
 * render_list(block) -> create the list component
 */
function render_list(block) {
    const list = document.createElement('ul');
    for (const line of block.text.split('\n')) {
        if (line.trim()) {
            const item = document.createElement('li');
            item.textContent = line.trim();
            list.append(item);
        }
    }
    return list;
}

/*
 * render_text(block) -> create a text or status component
 */
function render_text(block) {
    const paragraph = document.createElement('p');
    if (block.type === 'note') {
        paragraph.className = 'studio-note';
    }
    paragraph.textContent = block.text;
    return paragraph;
}

const BLOCK_RENDERERS = {
    progress: render_progress,
    toast: render_toast,
    search_list: render_search_list,
    confirm: render_confirm,
    help: render_help,
    section: render_section,
    list: render_list,
    text: render_text,
    note: render_text,
};

/*
 * render_block(block) -> one isolated DOM component
 */
export function render_block(block) {
    return BLOCK_RENDERERS[block.type](block);
}

/*
 * component_bundle(layout) -> emit only the renderers selected in the project
 */
export function component_bundle(layout) {
    const types = new Set();
    const functions = new Set();
    const bindings = [];
    for (const block of layout) {
        const renderer = BLOCK_RENDERERS[block.type];
        if (renderer && !types.has(block.type)) {
            types.add(block.type);
            functions.add(renderer.toString());
            bindings.push(JSON.stringify(block.type) + ': ' + renderer.name);
        }
    }
    return [...functions].join('\n') + '\nconst BLOCK_RENDERERS = {' + bindings.join(',') +
        '};\n' + render_block.toString() + '\n';
}
