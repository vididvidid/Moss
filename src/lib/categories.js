'use strict';
/*
 * Sorts extensions into folders by what they are about, the way a phone does. A folder that
 * a person or the header names always wins.
 */

// The first row that fits decides, so the more specific subjects come first.
const CATEGORIES = [
    ['AI', /\b(ai|chatgpt|claude|gemini|copilot|grok|llm|gpt)\b|chatgpt\.com|claude\.ai|openai/],
    ['Video and music', /youtube|video|netflix|twitch|spotify|music|audio|sound|playback|vimeo|bilibili/],
    ['Shopping', /\b(shop|shopping|price|prices|coupon|amazon|ebay|deal|deals)\b/],
    ['Mail and social', /\b(mail|email|gmail|inbox|otp|reply|replies|forward|forwards|whatsapp|telegram|discord|twitter|facebook|instagram|reddit|social|chat)\b|web\.whatsapp|x\.com/],
    ['Privacy', /\b(ad|ads|adblock|tracker|trackers|privacy|vpn|proxy|cookie|cookies|burn|history|quantum|security|clutter)\b/],
    ['Coding', /codeforces|leetcode|github|gitlab|stackoverflow|\b(code|coding|developer|css|json|inspector|contest)\b/],
    ['Look and read', /\b(dark|theme|color|colors|colour|font|fonts|read|reading|reader|article|larger|zoom|contrast|highlight|highlighter|minimal|style)\b/],
    ['Work and notes', /\b(note|notes|sheet|sheets|docs|calendar|todo|task|quote|quotes|save|word|words|count|text|links?|translate|focus|print)\b/],
];

/*
 * category_of(text) -> the folder for an extension described by that text
 */
export function category_of(text) {
    const words = text.toLowerCase();
    for (const [name, pattern] of CATEGORIES) {
        if (pattern.test(words)) {
            return name;
        }
    }
    return 'Tools';
}

/*
 * category_names() -> every folder Moss may choose, for suggestions
 */
export function category_names() {
    const names = [];
    for (const [name] of CATEGORIES) {
        names.push(name);
    }
    names.push('Tools');
    return names;
}
