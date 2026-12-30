// ==UserScript==
// @name         Moss portable userscript fixture
// @match        http://127.0.0.1/portable/*
// @exclude-match http://127.0.0.1/portable/excluded
// @noframes
// @strict
// @run-at       document-start
// @grant        GM_getResourceText
// @grant        GM.getResourceUrl
// @grant        GM_addValueChangeListener
// @grant        GM.setValue
// @grant        GM.xmlHttpRequest
// @require      __FIXTURE_ORIGIN__/helper.js
// @resource     note __FIXTURE_ORIGIN__/note.txt
// @connect      127.0.0.1
// ==/UserScript==

'use strict';

document.documentElement.dataset.portable = 'started';

GM_addValueChangeListener('count', function (name, previous, next, remote) {
    if (remote) {
        document.documentElement.dataset.remoteCount = String(next);
    }
});

document.addEventListener('DOMContentLoaded', async function () {
    document.getElementById('write').addEventListener('click', async function () {
        await GM.setValue('count', 42);
        document.documentElement.dataset.saved = 'yes';
    });
    const reply = await GM.xmlHttpRequest({
        method: 'GET',
        url: '__FIXTURE_ORIGIN__/data.json',
        responseType: 'json',
    });
    const url = await GM.getResourceUrl('note');
    if (url.startsWith('data:')) {
        document.documentElement.dataset.portable = fixture_message(GM_getResourceText('note'), reply.response.value);
    }
});
