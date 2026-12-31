'use strict';
/*
 * Extensions picked for Discover. Each is installed from its public source and keeps
 * following it for updates.
 */

const DAILY = 'https://raw.githubusercontent.com/vididvidid/DailyScripts/main/';
const DAILY_PAGE = 'https://github.com/vididvidid/DailyScripts/tree/main/';

// folder/file, name, what it does, the folder it belongs in
const DAILY_SCRIPTS = [
    ['AiUtil/AiUtil.js', 'AI Utils', 'Saved prompts, chat export and text tools for ChatGPT, Claude, Copilot, Gemini and Grok.', 'AI'],
    ['youtubenotes/youtubenotes.js', 'YouTube Notes', 'Notes on videos, and a warning before you watch one again.', 'Video and music'],
    ['monk/monk.js', 'Monk', 'Strips pages down to calm, light reading.', 'Look and read'],
    ['codeforcesPrint/codeforcesPrint.js', 'Codeforces Print', 'Prints one problem on clean A4 pages, contest style.', 'Coding'],
    ['whatsappRotate/whatsappRotate.js', 'WhatsApp Rotate', 'Rotate photos in WhatsApp Web.', 'Mail and social'],
    ['gmailOtp/gmailOtp.js', 'Gmail OTP', 'Fills in the login code from your newest Gmail.', 'Mail and social'],
    ['mailForward/mailForward.moss', 'Mail Forward', 'Forwards new SnappyMail mail to your own address.', 'Mail and social'],
    ['fireButton/fireButton.js', 'Fire Button', 'Clears a tab, or everything, in one press.', 'Privacy'],
    ['tinkatuff/tinkatuff.js', 'Tinkatuff', 'Grades how well a website would resist a quantum computer.', 'Privacy'],
    ['followMe/followMe.moss', 'Follow Me', 'Records taps on a page and plays them again.', 'Tools'],
];

/*
 * daily_offers() -> struct offer[] (see market.js), each with its folder
 */
function daily_offers() {
    const out = [];
    for (const [file, name, about, folder] of DAILY_SCRIPTS) {
        out.push({
            id: 'daily-' + file, kind: 'script', name, about, folder, author: 'vididvidid', code_url: DAILY + file,
            page_url: DAILY_PAGE + file.split('/')[0], installs: 0, stars: 0, license: '', updated: '',
        });
    }
    return out;
}

export const COLLECTIONS = [
    { title: 'DailyScripts', note: 'Everyday helpers by vididvidid', offers: daily_offers() },
];
