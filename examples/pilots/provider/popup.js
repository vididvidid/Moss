'use strict';

const result = document.getElementById('result');
const cancel = document.getElementById('cancel');
let current = null;

/*
 * local_provider(text, signal) -> a cancellable offline demonstration
 */
function local_provider(text, signal) {
    const words = new Map([['hello', 'Hola'], ['thanks', 'Gracias'], ['goodbye', 'Adiós']]);
    return new Promise(function (resolve, reject) {
        const timer = setTimeout(function () {
            resolve(words.get(text.trim().toLowerCase()) || 'Try one of the sample phrases.');
        }, 400);
        signal.addEventListener('abort', function () {
            clearTimeout(timer);
            reject(new Error('Cancelled'));
        }, { once: true });
    });
}

document.getElementById('translate').onclick = async function () {
    if (current) {
        current.abort();
    }
    const request = new AbortController();
    current = request;
    cancel.disabled = false;
    result.textContent = 'Translating…';
    try {
        const translation = await local_provider(document.getElementById('text').value, request.signal);
        if (current === request) {
            result.textContent = translation;
        }
    } catch (error) {
        if (current === request) {
            result.textContent = error.message;
        }
    } finally {
        if (current === request) {
            current = null;
            if (document.activeElement === cancel) {
                document.getElementById('translate').focus();
            }
            cancel.disabled = true;
        }
    }
};
cancel.onclick = function () {
    current.abort();
};
