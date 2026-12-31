'use strict';

export const TEMPLATES = {
    popup: {
        title: 'Word counter', description: 'Try an action in the toolbar popup.', places: ['popup'],
    },
    collector: {
        title: 'Selection collector', description: 'Save selected text and manage it from extension views.',
        places: ['popup', 'panel', 'menu', 'shortcut', 'options'], capabilities: ['collection'], shortcut_key: 'Ctrl+Shift+Y',
        label: 'Show saved selections', code: 'return (await studio.entries()).join("\\n") || "No saved selections.";',
        actions: [
            { id: 'save', label: 'Save selection', code: 'if (!input.text.trim()) { return "Select some text first."; }\nawait studio.append(input.text);\nreturn "Selection saved";' },
            { id: 'clear', label: 'Clear saved selections', code: 'await studio.clear();\nreturn "Selection list cleared";' },
        ],
        bindings: { menu: 'save', shortcut: 'save', options: 'clear' },
    },
    panel: {
        title: 'Text cleaner', description: 'Keep a text utility beside the page.', places: ['panel'], label: 'Clean text',
        code: "return input.text.trim().replace(/\\s+/g, ' ');",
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
