'use strict';
/*
 * Three wishes and the small tools they turn into. The tools really work, so a visitor sees what
 * an extension is without reading about it. Nothing typed here leaves the page.
 */
import { app_icon, icon_url } from './lib/app_icon.js';

const DINNERS = ['Pancakes', 'Dal and rice', 'Tacos', 'Noodle soup', 'Pizza', 'Dosa', 'Whatever is left in the fridge'];
const WISHES = [
    { id: 'count', say: 'Count the words I write', name: 'Word counter', blocks: ['Text box', 'Count the words', 'Show the answer'], build: build_count },
    { id: 'split', say: 'Split the bill with my friends', name: 'Bill splitter', blocks: ['Two numbers', 'Divide', 'Show the answer'], build: build_split },
    { id: 'dinner', say: 'Decide what I eat tonight', name: 'Dinner picker', blocks: ['My list', 'Button', 'Pick one'], build: build_dinner },
];

const list = document.querySelector('#wishes');
const tool = document.querySelector('#tool');
const blocks = document.querySelector('#blocks');

/*
 * make(tag, details) -> a new element with these properties
 */
function make(tag, details) {
    return Object.assign(document.createElement(tag), details);
}

/*
 * labelled(text, control) -> a label with its control inside
 */
function labelled(text, control) {
    const label = make('label', { textContent: text });
    label.append(control);
    return label;
}

/*
 * build_count(place, answer) — a text box that counts while you type
 */
function build_count(place, answer) {
    const box = make('textarea', { rows: 3, value: 'The goose came to watch the boats, and stayed for the plum cake.' });
    /*
     * count() — write how many words there are
     */
    function count() {
        const words = box.value.trim() === '' ? 0 : box.value.trim().split(/\s+/).length;
        answer.textContent = words + (words === 1 ? ' word' : ' words');
    }
    box.addEventListener('input', count);
    place.append(labelled('Write something', box));
    count();
}

/*
 * build_split(place, answer) — what each person pays
 */
function build_split(place, answer) {
    const bill = make('input', { type: 'number', min: 0, value: 84, inputMode: 'decimal' });
    const people = make('input', { type: 'range', min: 2, max: 10, value: 4 });
    const label = labelled('', people);
    const count = document.createTextNode('');
    label.prepend(count);
    /*
     * split() — divide the bill
     */
    function split() {
        count.data = people.value + ' friends';
        answer.textContent = (Math.max(0, Number(bill.value)) / Number(people.value)).toFixed(2) + ' each';
    }
    bill.addEventListener('input', split);
    people.addEventListener('input', split);
    place.append(labelled('The bill', bill), label);
    split();
}

/*
 * build_dinner(place, answer) — one press, one dinner, never the same twice in a row
 */
function build_dinner(place, answer) {
    const button = make('button', { type: 'button', textContent: 'Decide for me' });
    button.addEventListener('click', function () {
        let next = answer.textContent;
        while (next === answer.textContent) {
            next = DINNERS[Math.floor(Math.random() * DINNERS.length)];
        }
        answer.textContent = next;
    });
    place.append(make('p', { textContent: DINNERS.slice(0, 6).join(', ') + '…' }), button);
    answer.textContent = 'Hungry?';
}

/*
 * grant(wish) -> show the tool and the blocks it is made of
 */
function grant(wish) {
    for (const button of list.querySelectorAll('button')) {
        button.setAttribute('aria-pressed', String(button.dataset.wish === wish.id));
    }
    const title = make('h3', { textContent: wish.name });
    title.prepend(make('img', { src: icon_url(app_icon('wish ' + wish.id)), alt: '', width: 44, height: 44 }));
    const place = make('div', { className: 'work' });
    const answer = make('output', {});
    wish.build(place, answer);
    tool.replaceChildren(title, place, answer);
    blocks.replaceChildren();
    for (const text of wish.blocks) {
        blocks.append(make('li', { textContent: text }));
    }
}

for (const wish of WISHES) {
    const button = make('button', { type: 'button', textContent: wish.say });
    button.dataset.wish = wish.id;
    button.addEventListener('click', function () { grant(wish); });
    list.append(button);
}
grant(WISHES[0]);
