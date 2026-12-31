'use strict';

import { compile_blocks } from './studio-blocks.js';

export const TEMPLATES = {
    blank: {
        title: 'Untitled extension', description: 'Start with an empty text field and one action.',
        places: ['popup'], label: 'Run', sample: '', blocks: [],
    },
    popup: {
        title: 'Word counter', description: 'Try an action in the toolbar popup.', places: ['popup'],
    },
    collector: {
        title: 'Selection collector', description: 'Save selected text and manage it from extension views.',
        places: ['panel', 'menu'], capabilities: ['collection'],
        label: 'Show saved selections', code: 'return (await studio.entries()).join("\\n") || "No saved selections.";',
        actions: [
            { id: 'save', label: 'Save selection', code: 'if (!input.text.trim()) { return "Select some text first."; }\nawait studio.append(input.text);\nreturn "Selection saved";' },
        ],
        bindings: { menu: 'save' },
    },
    panel: {
        title: 'Text cleaner', description: 'Keep a text utility beside the page.', places: ['panel'], label: 'Clean text',
        blocks: [{ type: 'tidy' }],
    },
    lines: {
        title: 'Join broken lines', description: 'Join wrapped text while keeping paragraph breaks.',
        places: ['popup'], label: 'Join lines', sample: 'First line\nsecond line\n\nNew paragraph',
        code: String.raw`return input.text.trim().replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/).map(function (paragraph) { return paragraph.replace(/[ \t]*\n[ \t]*/g, ' '); }).join('\n\n');`,
    },
    menu: {
        title: 'Selection menu', description: 'Count words in selected text.', places: ['menu'],
    },
    options: {
        title: 'Preferences', description: 'Save an option between sessions.', places: ['options'],
        label: 'Save preference', field_label: 'Default view', field_type: 'choice',
        choices: ['Compact', 'Spacious'], sample: 'Compact',
        code: 'return "Saved " + input.text;',
    },
    newtab: {
        title: 'New tab', description: 'Open a custom page in every new tab.', places: ['newtab'],
    },
    alarm: {
        title: 'Scheduled check', description: 'Run a local action every 15 minutes.', places: ['alarm'],
        label: 'Test check', code: 'return "Scheduled check completed";',
    },
    recorder: {
        title: 'Click recorder', description: 'Save and replay clicks on one site.', places: ['page'], kind: 'recorder',
        code: 'return true;',
    },
    page_helper: {
        title: 'Page floating helper', description: 'Show a floating helper widget on any matching website.',
        places: ['page'], scope: 'https://*/*, http://*/*',
        label: 'Clean text', blocks: [{ type: 'tidy' }],
    },
    reading_focus: {
        title: 'Reading & focus mode', description: 'Format and summarize text from the popup or on any page.',
        places: ['popup', 'page'], scope: 'https://*/*, http://*/*',
        label: 'Count words & lines',
        code: "const t = input.text.trim();\nif (!t) { return '0 words'; }\nconst w = t.split(/\\s+/).length;\nconst l = t.split(/\\r?\\n/).length;\nreturn w + ' words · ' + l + ' lines';",
    },
    multi_site_notes: {
        title: 'Multi-site research clipper', description: 'Save quotes from any website into a shared side panel.',
        places: ['panel', 'menu', 'popup'], capabilities: ['collection'],
        label: 'Show saved notes', code: 'return (await studio.entries()).join("\\n") || "No saved notes yet.";',
        actions: [
            { id: 'save', label: 'Save note', code: 'if (!input.text.trim()) { return "Select some text first."; }\nawait studio.append(input.text);\nreturn "Note saved";' },
        ],
        bindings: { menu: 'save' },
    },
    toolbar_quick: {
        title: 'One-click page stamper', description: 'Format text into a clean checklist or stamp in one click.',
        places: ['popup'], label: 'Make checklist',
        blocks: [{ type: 'stop_empty', message: 'Enter text first.' }, { type: 'prefix_lines', start: '- [ ] ' }],
    },
    page_links: {
        title: 'Link collector', description: 'List every link written on the page you are viewing.',
        places: ['popup'], capabilities: ['page'], label: 'Find links', sample: '',
        blocks: [{ type: 'read_page', part: 'text' }, { type: 'pick', what: 'Links' }, { type: 'unique_lines' }, { type: 'stop_empty', message: 'No links in the page text.' }],
    },
    page_cite: {
        title: 'Cite this page', description: 'Turn the current page into a dated reference.',
        places: ['popup'], capabilities: ['page'], label: 'Make citation', sample: '',
        blocks: [{ type: 'read_page', part: 'title' }, { type: 'write', message: '{text}. Viewed {date}.' }],
    },
    web_lookup: {
        title: 'Repository lookup', description: 'Look up a GitHub project description from the web.',
        places: ['popup', 'panel'], capabilities: ['web'], web_origins: 'https://api.github.com',
        label: 'Look up', field_label: 'Owner and repository', sample: 'nodejs/node',
        blocks: [{ type: 'stop_empty', message: 'Enter an owner and repository.' }, { type: 'web_get', url: 'https://api.github.com/repos/{text}' }, { type: 'json_value', path: 'description' }],
    },
};

/*
 * template_source(id, defaults) -> a fresh project using a catalog template
 */
export function template_source(id, defaults) {
    if (!Object.hasOwn(TEMPLATES, id)) {
        throw new Error('Unknown starter.');
    }
    const { title, description, ...template } = TEMPLATES[id];
    const source = { ...defaults, ...template, name: title };
    if (template.blocks) {
        source.code = compile_blocks(template.blocks);
    } else if (template.code) {
        // Hand-written starters must not inherit the default project's blocks.
        delete source.blocks;
    }
    return structuredClone(source);
}
