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
