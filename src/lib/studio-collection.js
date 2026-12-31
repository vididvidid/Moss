'use strict';

/*
 * append_entry(entries, text) -> copy the list or reject an invalid or full collection
 */
export function append_entry(entries, text) {
    if (typeof text !== 'string' || !text.trim() || text.length > 4000) {
        throw new Error('Enter between 1 and 4,000 characters.');
    }
    if (entries.length >= 100) {
        throw new Error('Collection full. Remove an entry before saving another.');
    }
    return [text, ...entries];
}

/*
 * collection_items(stored) -> retain stable IDs and read older text lists
 */
export function collection_items(stored) {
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
