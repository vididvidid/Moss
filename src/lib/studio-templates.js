'use strict';

export const TEMPLATES = {
    blank: {
        title: 'Untitled extension', description: 'Start with an empty text field and one action.',
        places: ['popup'], label: 'Run', sample: '', code: 'return input.text;',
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
        code: "return input.text.trim().replace(/\\s+/g, ' ');",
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
};

/*
 * template_source(id, defaults) -> a fresh project using a catalog template
 */
export function template_source(id, defaults) {
    if (!Object.hasOwn(TEMPLATES, id)) {
        throw new Error('Unknown starter.');
    }
    const { title, description, ...template } = TEMPLATES[id];
    return structuredClone({ ...defaults, ...template, name: title });
}
