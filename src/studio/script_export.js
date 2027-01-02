'use strict';
/*
 * Step 3 for an extension written in code: review it, then download it as its own extension.
 */
import { access_report, SCOPES } from '../lib/access_report.js';
import { slugify } from '../lib/bundler.js';
import { export_extension } from '../lib/exporter.js';
import { load_looks, seed_for } from '../lib/extensions_list.js';
import { png_icons } from '../lib/icon_png.js';
import { parse_meta } from '../lib/meta.js';
import { reading_of } from '../lib/page_blocks.js';
import { read_article_recipe } from '../../personal/recipe.js';
import { FEATURES } from '../shared/features.js';
import { zip } from '../lib/zip.js';
import { $, app, byte_size, current, debounce, download, format_size, h, reason_list, sources, toast } from '../workspace/common.js';

/*
 * struct exporter_state { features: { [name]: 'exclude' }, manifest_edited: boolean, result: struct export_result | null }
 */
const exporter = { features: {}, manifest_edited: false, result: null };

/*
 * export_feature_rows(p) -> one checkbox per feature that is (or was) in the export
 */
export function export_feature_rows(p) {
    const reasons = {};
    for (const f of p.features) {
        reasons[f.name] = f.reason;
    }
    const rows = [];
    for (const name of Object.keys(FEATURES)) {
        const kept = reasons[name] !== undefined;
        if (!kept && exporter.features[name] !== 'exclude') {
            continue;
        }
        rows.push(h('label', { class: 'check' },
            h('input', {
                type: 'checkbox', checked: kept,
                on_change: function (event) {
                    if (event.target.checked) {
                        delete exporter.features[name];
                    } else {
                        exporter.features[name] = 'exclude';
                    }
                    refresh_export();
                },
            }),
            h('span', null, h('strong', null, FEATURES[name].label), ' ', h('span', { class: 'hint' }, kept ? reasons[name] : 'excluded'))));
    }
    if (rows.length === 0) {
        rows.push(h('p', { class: 'hint' }, 'None. It needs no extra features.'));
    }
    return rows;
}

/*
 * access_rows(result) -> rows for reason_list: what the finished manifest gives access to
 */
function access_rows(result) {
    const reasons = new Map();
    for (const item of result.plan.permissions.concat(result.plan.host_permissions)) {
        reasons.set(item.name, item.reason);
    }
    const access = access_report(result.manifest, { reasons, runs_why: 'from its match rules' });
    const rows = [];
    for (const item of access.hosts.concat(access.permissions)) {
        rows.push({ name: item.name, reason: SCOPES[item.scope] + ': ' + item.reason });
    }
    return rows;
}

/*
 * refresh_export() — rebuild the export preview from the dialog's choices
 */
export async function refresh_export() {
    const draft = Object.assign({}, current(), { code: $('code').value });
    const choices = {
        name: $('ex-name').value.trim() || undefined,
        version: $('ex-version').value.trim() || undefined,
        description: $('ex-description').value,
        features: exporter.features,
        include_source: $('ex-source').checked,
        include_readme: $('ex-readme').checked,
    };
    if (exporter.manifest_edited) {
        try {
            choices.manifest = JSON.parse($('ex-manifest').value);
        } catch (e) {
            $('ex-error').textContent = `manifest.json: ${e.message}`;
            return;
        }
    }
    $('ex-error').textContent = '';
    try {
        const result = await export_extension(draft, { sources: sources(), settings: app.settings, choices: choices });
        const icons = await png_icons(seed_for(draft.id, await load_looks()), result.plan.meta.icon);
        for (const file of result.files) {
            const size = (file.path.match(/^icons\/icon(\d+)\.png$/) || [])[1];
            if (icons[size]) {
                file.content = icons[size];
            }
        }
        exporter.result = result;
        const p = result.plan;
        $('ex-features').replaceChildren(...export_feature_rows(p));
        $('ex-permissions').replaceChildren(reason_list(access_rows(result), 'None.'));
        let total = 0;
        const rows = [];
        for (const f of result.files) {
            const size = byte_size(f.content);
            total += size;
            rows.push(h('li', null, h('code', null, f.path), h('span', { class: 'why' }, f.reason), h('span', { class: 'size' }, format_size(size))));
        }
        $('ex-size').textContent = `— ${result.files.length} files, ${format_size(total)}`;
        $('ex-files').replaceChildren(...rows);
        if (!exporter.manifest_edited) {
            $('ex-manifest').value = JSON.stringify(result.manifest, null, 2);
        }
    } catch (e) {
        exporter.result = null;
        $('ex-error').textContent = e.message;
    }
}

/*
 * open_export() — show the export dialog for the selected script
 */
export async function open_export() {
    if (app.dirty && !confirm('Export uses the code in the editor, including unsaved changes. Continue?')) {
        return;
    }
    const meta = parse_meta($('code').value).meta;
    const options = current().options || {};
    exporter.features = Object.assign({}, options.features);
    exporter.manifest_edited = false;
    $('ex-name').value = meta.name;
    $('ex-version').value = meta.version;
    $('ex-description').value = meta.description;
    $('ex-source').checked = app.settings['export.include_source'];
    $('ex-readme').checked = app.settings['export.include_readme'];
    $('ex-manifest-wrap').hidden = !app.settings['export.review_manifest'];
    $('ex-recipe-row').hidden = reading_of($('code').value) === null;
    $('export-dialog').showModal();
    await refresh_export();
}

/*
 * download_export(event) — zip the previewed files and download them
 */
export function download_export(event) {
    event.preventDefault();
    if (exporter.result === null) {
        return;
    }
    const name = slugify(exporter.result.manifest.name);
    const files = [];
    for (const f of exporter.result.files) {
        files.push({ path: `${name}/${f.path}`, content: f.content });
    }
    download(new Blob([zip(files)], { type: 'application/zip' }), `${name}-extension.zip`);
    $('export-dialog').close();
    toast(`Exported ${name}-extension.zip`);
}

/*
 * download_recipe() — the reading preset as data for Moss Personal, which has no code in it
 */
function download_recipe() {
    const preset = reading_of($('code').value);
    if (preset === null) {
        return;
    }
    const name = parse_meta($('code').value).meta.name.slice(0, 80);
    const recipe = read_article_recipe({ version: 2, kind: 'article', name, origin: 'https://' + preset.host, size: preset.size });
    download(new Blob([JSON.stringify(recipe, null, 4)], { type: 'application/json' }), 'moss-recipe.json');
}

/*
 * wire_export() — connect the export dialog
 */
export function wire_export() {
    const refresh_soon = debounce(function () {
        exporter.manifest_edited = false;
        refresh_export();
    }, 300);
    for (const id of ['ex-name', 'ex-version', 'ex-description']) {
        $(id).addEventListener('input', refresh_soon);
    }
    for (const id of ['ex-source', 'ex-readme']) {
        $(id).addEventListener('change', refresh_export);
    }
    $('ex-manifest').addEventListener('input', debounce(function () {
        exporter.manifest_edited = true;
        refresh_export();
    }, 400));
    $('ex-download').addEventListener('click', download_export);
    $('ex-recipe').addEventListener('click', download_recipe);
}
