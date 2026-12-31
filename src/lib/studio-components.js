'use strict';

export const COMPONENTS = {
    heading: { label: 'Heading', singleton: true },
    field: { label: 'Input', singleton: true, required: true },
    button: { label: 'Action button', singleton: true, required: true },
    result: { label: 'Result', singleton: true, required: true },
    text: { label: 'Text', text: 'Add a short instruction.' },
    section: { label: 'Section', text: 'More information', detail: 'Describe this part of your extension.' },
    list: { label: 'List', text: 'First item\nSecond item' },
    note: { label: 'Status note', text: 'Ready' },
    progress: { label: 'Progress', text: 'Running action' },
    help: { label: 'Help dialog', text: 'Help', detail: 'Explain how to use this extension.' },
};

export const PARTS = {
    instructions: { label: 'Instructions and help', types: ['section', 'help'] },
    feedback: { label: 'Status and progress', types: ['note', 'progress'] },
    checklist: { label: 'Section and list', types: ['section', 'list'] },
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
 * render_block(block) -> one isolated DOM component
 */
export function render_block(block) {
    if (block.type === 'progress') {
        const progress = document.createElement('progress');
        progress.setAttribute('aria-label', block.text);
        progress.hidden = true;
        return progress;
    }
    if (block.type === 'help') {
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
    if (block.type === 'section') {
        const section = document.createElement('section');
        section.className = 'studio-section';
        const heading = document.createElement('h2');
        heading.textContent = block.text;
        const description = document.createElement('p');
        description.textContent = block.detail;
        section.append(heading, description);
        return section;
    }
    if (block.type === 'list') {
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
    const paragraph = document.createElement('p');
    if (block.type === 'note') {
        paragraph.className = 'studio-note';
    }
    paragraph.textContent = block.text;
    return paragraph;
}
