'use strict';

/*
 * append_entry(entries, text) -> copy the list or reject an invalid or full collection
 */
export function append_entry(entries, text) {
    if (typeof text !== 'string' || !text.trim()) {
        throw new Error('There is nothing to save.');
    }
    if (text.length > 4000) {
        throw new Error('This is too long to save. The limit is 4,000 characters.');
    }
    if (entries.length >= 100) {
        throw new Error('Collection full. Remove an entry before saving another.');
    }
    return [text, ...entries];
}

/*
 * collection_items(stored) -> retain stable IDs and read older text lists
 */
export function collection_items(stored, metadata) {
    if (Array.isArray(metadata) && metadata.length === stored.length) {
        let valid = true;
        for (const [index, item] of metadata.entries()) {
            if (!item || item.text !== stored[index] || typeof item.id !== 'string') {
                valid = false;
                break;
            }
        }
        if (valid) {
            return metadata.slice();
        }
    }
    const items = [];
    for (const [index, entry] of stored.entries()) {
        if (typeof entry === 'string') {
            items.push({ id: 'legacy-' + index, text: entry });
        } else {
            items.push(entry);
        }
    }
    return items;
}

/*
 * mount_collection(root) -> refresh a panel and remove an individual saved item
 */
export function mount_collection(root) {
    const list = document.createElement('ol');
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    const backup = document.createElement('button');
    backup.textContent = 'Download selections';
    backup.onclick = async function () {
        const items = await studio_request('items');
        const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, items })], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'moss-selections.json';
        link.click();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    };
    const restore = document.createElement('input');
    restore.type = 'file';
    restore.accept = '.json';
    restore.setAttribute('aria-label', 'Restore selections');
    restore.onchange = async function () {
        try {
            const file = restore.files[0];
            if (!file || file.size > 2000000) {
                throw new Error('Choose a collection backup under 2 MB.');
            }
            const data = JSON.parse(await file.text());
            const preview = await studio_request('preview_restore', data);
            if (confirm('Add ' + preview.added + ' selections? Skip ' + preview.skipped + ' matching IDs.')) {
                await studio_request('restore', data);
            }
        } catch (error) {
            status.textContent = error.message;
        } finally {
            restore.value = '';
        }
    };
    const label = document.createElement('label');
    label.append('Restore selections', restore);
    root.append(status, list, backup, label);

    /*
     * refresh() -> render saved selections in their current order
     */
    async function refresh() {
        const items = await studio_request('items');
        list.replaceChildren();
        status.textContent = items.length ? items.length + ' saved' : 'No saved selections yet.';
        for (const item of items) {
            const row = document.createElement('li');
            const remove = document.createElement('button');
            remove.textContent = 'Undo';
            remove.setAttribute('aria-label', 'Undo selection ' + (list.children.length + 1));
            remove.onclick = async function () {
                try {
                    await studio_request('remove', item.id);
                } catch (error) {
                    status.textContent = error.message;
                }
            };
            row.append(document.createTextNode(item.text), remove);
            list.append(row);
        }
    }

    chrome.storage.onChanged.addListener(function (changes, area) {
        if (area === 'local' && changes.studio_entries) {
            refresh();
        }
    });
    refresh();
}


/*
 * merge_collection(items, source) -> validate a backup and merge distinct IDs
 */
export function merge_collection(items, source) {
    if (!source || source.version !== 1 || !Array.isArray(source.items) || source.items.length > 100) {
        throw new Error('Choose a version 1 collection backup.');
    }
    const ids = new Set();
    for (const item of items) {
        ids.add(item.id);
    }
    const next = items.slice();
    for (const item of source.items) {
        if (!item || typeof item.id !== 'string' || !/^[a-z0-9-]{1,80}$/i.test(item.id)) {
            throw new Error('Invalid selection ID.');
        }
        if (!ids.has(item.id)) {
            append_entry(next, item.text);
            next.push({ id: item.id, text: item.text });
            ids.add(item.id);
        }
    }
    const added = next.length - items.length;
    return { next, added, skipped: source.items.length - added };
}
