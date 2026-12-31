'use strict';

const range = document.getElementById('range');
const status = document.getElementById('status');
const apply = document.getElementById('apply');
let review = null;

range.onchange = function () {
    review = null;
    apply.disabled = true;
    status.textContent = '';
};

document.getElementById('preview').onclick = async function () {
    const data = await chrome.storage.local.get({ sample_records: [] });
    const cutoff = Date.now() - Number(range.value) * 86400000;
    const matches = [];
    for (const item of data.sample_records) {
        if (item.created < cutoff) {
            matches.push(item.id);
        }
    }
    review = { matches, source: JSON.stringify(data.sample_records) };
    status.textContent = matches.length + ' sample records would be removed.';
    apply.disabled = matches.length === 0;
};

apply.onclick = async function () {
    if (!review || !confirm('Remove ' + review.matches.length + ' sample records?')) {
        return;
    }
    const data = await chrome.storage.local.get({ sample_records: [] });
    if (JSON.stringify(data.sample_records) !== review.source) {
        range.onchange();
        status.textContent = 'Records changed. Preview again.';
        return;
    }
    const remaining = [];
    for (const item of data.sample_records) {
        if (!review.matches.includes(item.id)) {
            remaining.push(item);
        }
    }
    await chrome.storage.local.set({ sample_records: remaining });
    const removed = review.matches.length;
    document.getElementById('preview').focus();
    range.onchange();
    status.textContent = removed + ' sample records removed.';
};
