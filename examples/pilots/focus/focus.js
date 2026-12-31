'use strict';

const field = document.getElementById('focus');

/*
 * tick() -> display the current local time
 */
function tick() {
    document.getElementById('clock').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

tick();
setInterval(tick, 15000);
chrome.storage.local.get({ task: '' }).then(function (data) {
    field.value = data.task;
});
field.onchange = function () {
    return chrome.storage.local.set({ task: field.value }).then(function () {
        document.getElementById('status').textContent = field.value ? 'Task saved.' : 'Task cleared.';
    });
};
document.getElementById('done').onclick = function () {
    field.value = '';
    return chrome.storage.local.remove('task').then(function () {
        document.getElementById('status').textContent = 'Task finished.';
        field.focus();
    });
};
