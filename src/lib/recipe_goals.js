'use strict';
/*
 * The ready-made website extensions, arranged by what people want to do. Every recipe is in one
 * goal (tests/recipe_goals.test.js), so adding one means choosing its place here.
 */
import { RECIPES } from './site-recipes.js';

const MOST_POPULAR = 6;

// The most wanted first, for any website.
const POPULAR = ['dark_site', 'hide_parts', 'no_shorts', 'translate_text', 'no_cookies', 'video_ads'];

/*
 * struct goal { id, title: string; recipes: string[]; }
 */
export const GOALS = [
    { id: 'look', title: 'New look', recipes: ['dark_site', 'color_mood', 'easy_read'] },
    { id: 'hide', title: 'Hide things', recipes: ['hide_parts', 'video_ads', 'no_cookies', 'plain_search', 'hide_words'] },
    { id: 'focus', title: 'Stay focused', recipes: ['no_shorts', 'calm_video', 'time_limit'] },
    { id: 'read', title: 'Read and watch', recipes: ['translate_text', 'read_aloud', 'video_speed', 'word_list'] },
    { id: 'save', title: 'Save and copy', recipes: ['save_table', 'save_page', 'free_copy', 'page_notes'] },
    { id: 'play', title: 'Play and record', recipes: ['snake_game', 'screen_recorder'] },
    { id: 'work', title: 'Work and shop', recipes: ['quick_replies', 'auto_refresh', 'price_watch', 'sheet_summary', 'proxy_switch', 'style_inspector'] },
];

/*
 * made_for(id) -> the one website a recipe is written for, such as "youtube.com", or ''
 */
export function made_for(id) {
    const sites = RECIPES[id].website.sites || [];
    return sites.length === 0 || sites[0] === 'all websites' ? '' : new URL(sites[0].includes('://') ? sites[0] : 'https://' + sites[0]).host;
}

/*
 * suits(id, host) -> true when the recipe works on this website; any recipe suits no website yet
 */
function suits(id, host) {
    const own = made_for(id);
    return own === '' || host === '' || host === own || host.endsWith('.' + own);
}

/*
 * suggested(goal_id, host) -> recipe ids to offer. Those written for this very website come first,
 * those written for another one are left out. goal_id '' means the popular ones.
 */
export function suggested(goal_id, host) {
    let list = POPULAR;
    for (const goal of GOALS) {
        if (goal.id === goal_id) {
            list = goal.recipes;
        } else if (goal_id === '') {
            list = list.concat(goal.recipes);
        }
    }
    const own = [];
    const others = [];
    for (const id of new Set(list)) {
        if (suits(id, host)) {
            (host !== '' && made_for(id) !== '' ? own : others).push(id);
        }
    }
    const out = own.concat(others);
    return goal_id === '' ? out.slice(0, MOST_POPULAR) : out;
}
