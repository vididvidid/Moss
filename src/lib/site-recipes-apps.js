'use strict';
/*
 * Ready-made extensions that are more than a change to a website: a screen recorder, and a game
 * with a screen of its own. Same shape as in site-recipes.js. They are also the AI's examples for
 * this kind, so they stay short and complete.
 */
const RECORDER_CODE = `const PICTURES_A_SECOND = 30; // Higher is smoother and makes a larger file
const WITH_SOUND = true; // Also record the sound of the tab or computer you choose

let view = null;
let recorder = null;
let chunks = [];
let began = 0;
let clock = 0;

const text = document.createElement('p');
const main = document.createElement('button');
const box = document.createElement('div');
main.style.cssText = 'width:100%;min-height:44px;border:0;border-radius:12px;background:#c62828;color:#fff;font:600 16px system-ui;cursor:pointer';
box.append(text, main);

/*
 * show(words, label) — say what is going on, and what the button does next
 */
function show(words, label) {
    text.textContent = words;
    main.textContent = label;
}

/*
 * save() — offer what was recorded as a video file
 */
function save() {
    clearInterval(clock);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(chunks, { type: 'video/webm' }));
    link.download = 'Recording ' + new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-') + '.webm';
    link.click();
    setTimeout(function () { URL.revokeObjectURL(link.href); }, 60000);
    recorder = null;
    show('Saved in your downloads.', 'Record again');
}

/*
 * start() — Chrome asks which tab, window or screen; recording begins after that choice
 */
async function start() {
    let stream = null;
    try {
        stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: PICTURES_A_SECOND }, audio: WITH_SOUND });
    } catch (error) {
        show('Nothing was chosen, so nothing is recorded.', 'Try again');
        return;
    }
    chunks = [];
    began = Date.now();
    recorder = new MediaRecorder(stream);
    recorder.addEventListener('dataavailable', function (event) { chunks.push(event.data); });
    recorder.addEventListener('stop', function () {
        for (const track of stream.getTracks()) {
            track.stop();
        }
        save();
    });
    // Chrome's own "Stop sharing" ends it too.
    stream.getVideoTracks()[0].addEventListener('ended', stop);
    recorder.start(1000);
    clock = setInterval(tick, 500);
    tick();
}

/*
 * tick() — how long it has been recording
 */
function tick() {
    const seconds = Math.floor((Date.now() - began) / 1000);
    show('Recording ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') + '. Keep this page open.', 'Stop and save');
}

/*
 * stop() — end the recording, which saves it
 */
function stop() {
    if (recorder !== null && recorder.state !== 'inactive') {
        recorder.stop();
    }
}

main.addEventListener('click', function () { (recorder === null ? start : stop)(); });

/*
 * open() — show the small panel with the record button
 */
function open() {
    if (view === null) {
        show('Record a tab, a window or the whole screen.', 'Choose and record');
        view = panel({ title: 'Screen recorder', body: box, position: 'bottom-right', width: 280, on_close: function () {
            stop();
            view = null;
        } });
    }
}

GM_registerMenuCommand('Record the screen', open);`;

const SNAKE_CODE = `const SPEED = 8; // Steps a second when the game starts
const SHOW_BUTTON = true; // A Play button on the page
const SIZE = 20; // Squares across the field
const KEYS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
const CELL = 24;

/*
 * play() — open the game and run it until it is closed
 */
function play() {
    const canvas = document.createElement('canvas');
    const line = document.createElement('p');
    canvas.width = SIZE * CELL;
    canvas.height = SIZE * CELL;
    canvas.style.cssText = 'max-width:100%;min-height:0;border-radius:16px;background:#12261b;cursor:pointer';
    line.style.cssText = 'margin:0;font-weight:600';
    const pen = canvas.getContext('2d');
    let snake = [];
    let way = [1, 0];
    let turns = [];
    let food = [0, 0];
    let score = 0;
    let running = false;
    let last = 0;
    let frame = 0;

    /*
     * on_snake(x, y) -> true when the snake is on that square
     */
    function on_snake(x, y) {
        return snake.findIndex(function (part) { return part[0] === x && part[1] === y; }) >= 0;
    }

    /*
     * drop_food() — put food on a free square
     */
    function drop_food() {
        do {
            food = [Math.floor(Math.random() * SIZE), Math.floor(Math.random() * SIZE)];
        } while (on_snake(food[0], food[1]));
    }

    /*
     * begin() — a new round
     */
    function begin() {
        snake = [[6, 10], [5, 10], [4, 10]];
        way = [1, 0];
        turns = [];
        score = 0;
        running = true;
        drop_food();
    }

    /*
     * step() — move one square: eat, grow or crash
     */
    function step() {
        way = turns.shift() || way;
        const head = [snake[0][0] + way[0], snake[0][1] + way[1]];
        if (head[0] < 0 || head[1] < 0 || head[0] >= SIZE || head[1] >= SIZE || on_snake(head[0], head[1])) {
            running = false;
            GM_setValue('best', Math.max(score, GM_getValue('best', 0)));
            return;
        }
        snake.unshift(head);
        if (head[0] === food[0] && head[1] === food[1]) {
            score++;
            drop_food();
        } else {
            snake.pop();
        }
    }

    /*
     * draw() — the field as it is now
     */
    function draw() {
        pen.clearRect(0, 0, canvas.width, canvas.height);
        pen.fillStyle = '#f8b734';
        pen.beginPath();
        pen.arc((food[0] + 0.5) * CELL, (food[1] + 0.5) * CELL, CELL * 0.35, 0, 7);
        pen.fill();
        for (let i = 0; i < snake.length; i++) {
            pen.fillStyle = i === 0 ? '#8ce0a8' : '#46bd76';
            pen.beginPath();
            pen.roundRect(snake[i][0] * CELL + 1, snake[i][1] * CELL + 1, CELL - 2, CELL - 2, 7);
            pen.fill();
        }
        line.textContent = 'Score ' + score + ' · Best ' + GM_getValue('best', 0) + (running ? '' : ' · Press Space or click to play');
    }

    /*
     * loop(now) — steps at the game's own speed, however fast the screen is
     */
    function loop(now) {
        if (running && now - last > 1000 / (SPEED + score / 4)) {
            last = now;
            step();
        }
        draw();
        frame = requestAnimationFrame(loop);
    }

    /*
     * on_key(event) — steer, or start a round
     */
    function on_key(event) {
        const next = KEYS[event.key];
        const from = turns[turns.length - 1] || way;
        if (event.type === 'keydown' && next && next[0] !== -from[0] && turns.length < 3) {
            turns.push(next);
        } else if (event.type === 'keydown' && event.key === ' ' && !running) {
            begin();
        }
    }

    canvas.addEventListener('click', function () {
        if (!running) {
            begin();
        }
    });
    screen({ title: 'Snake', body: [line, canvas], window: true, on_key, on_close: function () { cancelAnimationFrame(frame); } });
    frame = requestAnimationFrame(loop);
}

if (SHOW_BUTTON) {
    screen.button('Play Snake', play);
}
GM_registerMenuCommand('Play Snake', play);`;

export const APP_RECIPES = {
    screen_recorder: {
        title: 'Screen recorder', note: 'Saves a video of a tab or the screen', icon: 'record', category: 'Tools',
        hint: 'Recording the screen. Chrome itself asks what to share, and only after a press inside the page.',
        website: { name: 'Screen recorder', description: 'Records a tab, a window or the screen and saves the video', sites: ['all websites'], uses: ['moss/ui/panel as panel'], code: RECORDER_CODE },
    },
    snake_game: {
        title: 'A game: Snake', note: 'Play in a window on any page', icon: 'play', category: 'Games',
        hint: 'Games and everything else with a window of its own, such as a drawing board or a dashboard: a button on the page opens it.',
        website: { name: 'Snake', description: 'The classic game, on any page', sites: ['all websites'], uses: ['moss/ui/screen as screen'], code: SNAKE_CODE },
    },
};
