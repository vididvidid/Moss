# Moss

**Make the web yours.** Build your own browser extensions in three simple steps. No code needed.

A modular userscript manager for Chromium (Manifest V3), written from scratch. It runs Tampermonkey and Violentmonkey userscripts as they are, has its own `.moss` script format, and adds three things Tampermonkey doesn't have:

1. **Three sandboxes**: `isolated` (the default), `page` (runs as the page's own JS), and `extension`. An `extension` script has no page and gets real browser APIs such as `chrome.history` and `chrome.browsingData`. That makes things like a DuckDuckGo-style Fire button possible as a userscript (see `fireButton.js` in DailyScripts).
2. **One-click export**: any script becomes a standalone extension (a zip). It contains only the code, permissions and popup that the script actually uses.
3. **Shared modules**: UI and helpers live in modules organised in folders, pulled in with `// @use moss/ui/toast as toast`. Scripts stay short, and the UI isn't rebuilt in every script.

## Install

1. `chrome://extensions` → turn on **Developer mode** → **Load unpacked** → pick this folder.
2. Open Moss's **Details** and turn on **Allow User Scripts**. Chrome requires this for any userscript manager. On Chrome versions before 138, Developer mode alone is enough.
3. Click the toolbar icon to open Moss. Select the **Moss** logo in the upper left to open Home. Two examples are there, both switched off.

## Three steps

Everything in Moss is an extension, and every extension opens in Studio.

1. **Make.** Choose **New extension**, then change a website, make a small tool, find a ready-made one, or describe it to an AI.
2. **Use.** Choose **2 Use**. Moss switches it on. New tab pages, schedules, shortcuts and one-click toolbar buttons start working after an export, because Chrome gives those only to an extension of its own.
3. **Export.** Choose **3 Export** to download it as its own extension, which works without Moss.

## Find and organize extensions

Home shows an App Library: folders by subject, with the rest of a full folder as a small cluster in its last corner. Every extension gets its own icon, and exports carry it. A header's `@icon` is used when there is one. Choose **New icon** to draw another, or **List** for a plain list.

**Discover** searches [Greasy Fork](https://greasyfork.org) and GitHub projects tagged `userscript`. Moss reads the code, lists the websites and access it needs, and adds it only when you confirm. It keeps the link to the source for updates. Search words, or the website name after a website search, go to the catalog you choose. Nothing is sent before you search. The **DailyScripts** collection installs from [its repository](https://github.com/vididvidid/DailyScripts). Collections are plain rows in `src/lib/collections.js`.

While an extension runs on a website, a cap of moss sits on that tab's icon. The website can notice this, and websites whose rules forbid embedded pictures keep their plain icon. Turn it off under **Settings → Toolbar and menus → Moss on website icons**.

## Updates and news

Moss from the Chrome Web Store updates itself while nobody is using it. See your version, check for a new one, or turn this off under **Settings → About Moss**. A dot on the Moss mark in the dashboard means there is news. [How to publish Moss and post news](docs/publishing.md).

## The toolbar popup

The popup is a small home screen. The first pages hold the extensions for the current website and the tools that are on, sixteen to a page. The last page is the App Library. Press an icon for its switch and commands, the Moss logo for Home, or **New extension** at the bottom.

Choose **Settings → Toolbar and menus → Toolbar layout → Grid and favorites** to try the grid shown below.

![On this site, All extensions and Create in a sample library](docs/design/launcher.png)

**On this site** shows up to six matching tools per page. Choose one to see its commands, turn it on or off, or pin it to one of three favorite slots. **All extensions** searches the whole Moss library, including disabled tools. **Create** starts a new extension for the site you are on. [See the working screens and what each choice does](docs/design/README.md).

Use the switch at the top of the popup or the switch at the top right of Home to pause Moss. Each script keeps its own Enabled setting, so switching Moss back on restores them as they were. While Moss is off, the toolbar icon shows "off".

A script that has already run keeps running until its page reloads. So switching Moss on or off reloads every open page that one of your scripts runs on: turning Moss off leaves those pages clean, and turning it on starts the scripts there. To reload only the current page, or nothing, change **Settings → General → When Moss is switched on or off**.

The site grid uses script match and exclusion rules. Background tools with no site restriction are available everywhere. Favorites stay visible across sites. By default, changing a matching page script reloads the tab. Choose a manual reload button or leave the page alone in **Settings → Toolbar and menus**.

Right-click any page and pick **Open Moss** to bring up Home (an open Home tab is reused). It is there even while Moss is off, and Settings → Toolbar and menus can hide it.

## A script

```js
// ==Moss==
// name:       Hide comments
// match:      https://news.example.com/*
// use:
//   - moss/dom/wait as wait
//   - moss/ui/toast as toast
// ==/Moss==

/*
 * hide(el) — remove one comment section
 */
function hide(el) {
    el.remove();
}

wait.observe('.comments', hide);
toast('Comments hidden');
```

### Two formats: `.moss` and userscripts

Moss reads two kinds of header. They share every key (`name`, `match`, `grant`, `run-at`, `use`, …) and run the same way.

| | `.moss` (Moss's own) | userscript (Tampermonkey / Violentmonkey) |
|---|---|---|
| header | `// ==Moss==` … `// ==/Moss==` | `// ==UserScript==` … `// ==/UserScript==` |
| a key | `// match: https://a.com/*` | `// @match https://a.com/*` |
| several values | repeat the key, or `// match:` followed by `//   - item` lines | repeat the key |
| notes | `// # anything` | — |
| strict mode | on, unless `strict: off` | off, unless `@strict` |
| file | `.moss` | `.user.js` |

- Code you write in Moss uses `.moss`. Settings → New code can switch that to userscripts.
- Userscripts from Greasy Fork, GitHub or a file install unchanged, and keep their header.
- The **⇄** command in Studio's **•••** menu rewrites a header in the other format. It keeps every line in order, and the script behaves the same (strict mode included). Use it before sharing a script with someone on Tampermonkey or Violentmonkey.
- Opening a `.moss` or `.user.js` link offers to install it. GitHub repo imports list `.moss` files too. **Download** saves one script as a file, and **Settings → Backup → Download scripts as .zip** saves them all.

The tables below write keys in userscript form (`@match`). In a `.moss` header, drop the `@` and add a colon (`match:`).

| sandbox (`@sandbox`) | runs in | can do |
|---|---|---|
| `isolated` (default) | a private world on the page | DOM, all GM APIs, `moss.chrome` if granted |
| `page` (`none`, `raw`, `JavaScript`, or `@grant none`) | the page's own JS world | patch `window.fetch`, read page globals through `unsafeWindow`, **and** use every GM API (through a relay in the sandbox, over a secret per-script channel) |
| `extension` (`native`, `background`) | background, no page | `@grant chrome.history` → `await moss.chrome.history.search({ text: '' })`, `moss.chrome.history.onVisited.addListener(fn)` |

Other header keys:
- `@match`, `@exclude-match`, `@include`/`@exclude` (globs or `/regex/`), `@run-at` (including `context-menu`, Chrome 135+), `@noframes`
- `@inject-into page|content|auto` (Violentmonkey; same as `@sandbox page` / `isolated`)
- `@updateURL` / `@downloadURL`: a script not imported from a link updates from these when its `@version` goes up
- `@use path [as name]`, `@require url` (fetched once and cached; `#sha256=…` hashes are checked)
- `@resource name url` (fetched once and bundled, for `GM_getResourceText`/`GM_getResourceURL`)
- `@grant` (`GM_xmlhttpRequest`, `GM_download`, `GM_cookie`, `window.close`, `window.focus`, `window.onurlchange`, `chrome.<namespace>`), `@connect`
- `@folder a/b` (the group in Home), `@inject raw` or `@unwrap` (no wrapper)
- `@strict` (run the script in strict mode — recommended)

APIs:
- `GM_getValue`/`setValue`/`deleteValue`/`listValues`, `GM_getValues`/`setValues`/`deleteValues`, `GM_addValueChangeListener`/`GM_removeValueChangeListener` (also fires for changes made in another tab)
- `GM_getResourceText`, `GM_getResourceURL`, `GM_getTab`/`saveTab`/`getTabs`, `GM_cookie.list`/`set`/`delete`, `window.onurlchange`
- `GM_sidePanel.mirror(node, { title, on_show })` shows part of the script's page in Chrome's side panel. Clicks and edits there reach the real page
- `GM_device.set('mobile' | 'tablet', { orientation })`, `get`, `clear` show the tab as a phone or tablet. `GM_device.control(true)` and `GM_device.input([{ type: 'click', x, y }])` click and type in the script's own tab like a person, for websites that ignore scripted clicks; `GM_split.open(url)` works with a second tab
- `GM_audio.setMute`/`getState`/`addStateChangeListener`/`removeStateChangeListener` (mute the script's tab and follow its sound; no permission needed)
- `GM_addStyle`, `GM_addElement`
- `GM_xmlhttpRequest`, `GM_notification`, `GM_download`
- `GM_registerMenuCommand` (commands show in the toolbar popup and the right-click menu)
- `GM_openInTab` (`active`, `insert`, `setParent`; the handle's `closed`/`onclose` follow the real tab), `GM_setClipboard`, `GM_info`
- `GM.*` promise versions, `moss.chrome`, `require()`
- Top-level `await` works.

**Tampermonkey compatibility details**
- **Early start:** a `@run-at document-start` script that uses GM values carries a snapshot of them and starts right away, before the page's own scripts. The live values replace the snapshot a moment later.
- **Manager:** opening a `.user.js` link offers to install it; a global "Never run extensions on these pages" list; deleted scripts go to a trash; the toolbar badge counts scripts running on the tab; a search box over scripts and modules; a switch for each extension in Home; `@icon` shown in the list; import several files at once; download all scripts as a zip; Tampermonkey-style editor shortcuts, customisable in Settings → Code editor.
- **Editor:** syntax colouring, and **Format** (Alt+Shift+F) to re-indent and tidy spaces. It never joins or splits lines, and leaves strings, regexes and comments alone. `case` sits at its `switch`'s level, C style. Optional format on save. All in Settings → Editor.
- **`GM_xmlhttpRequest`:** supports `onloadstart`, `onreadystatechange`, `onprogress`, `onload`, `onerror`, `ontimeout`, `onabort` and `onloadend`, with `responseType` `json`, `document`, `arraybuffer` or `blob`.

## Import from GitHub and keep scripts updated

**Import…** accepts:
- a GitHub file link (`…/blob/main/script.js`) or a raw link;
- a repository or folder link (you tick which of its userscripts to import);
- a gist;
- any other URL.

Each imported script remembers its source:
- **↻ Update** (More actions or Options → Source) fetches the latest version right away, skipping GitHub's ~5-minute cache.
- **Auto-update** (Options → Source) checks every 15 minutes up to every week. Defaults are set in Settings → Updates, along with a **Check all now** button.
- **Your edits are safe.** If you edit a script in Moss, auto-update won't overwrite your edits unless you allow it in Settings, and **↻ Update** asks before replacing them. Optionally, auto-update only when `@version` goes up.
- **Private repos** need a GitHub token in Settings → GitHub. The token is only sent to GitHub hosts.
- **Live reload from a local file:** go to Options → Source → **Link a local file…** and pick the file. While a Moss page is open, the script reloads every time you save the file. Extensions can't read `@require file://` URLs, so this is Moss's way to develop against a local copy.

## How it fits together

```
src/shared/features.js    one table: every runtime feature, how to detect it, its permissions
src/shared/runtime/       client side; core.js + one transport-*.js + one file per feature
src/shared/host/          privileged side; core.js + one file per feature (same split)
src/lib/meta.js           header parsing (.moss and userscript), match patterns / globs / regex
src/lib/formats.js        .moss ⇄ userscript conversion, file extensions
src/lib/studio-blocks.js  one table: every logic block, its settings and the code it becomes
src/lib/ai-providers.js   one table: every AI connection; ai-studio.js checks the answers
src/lib/site-recipes.js   ready-made website extensions; ai-site.js turns them and AI answers into code
src/lib/js_tokens.js      JavaScript tokenizer (editor colours + formatter)
src/lib/js_format.js      the editor's auto-format
src/lib/bundler.js        plan() decides features, modules, permissions; build() assembles the code
src/lib/exporter.js       plan + build → standalone MV3 extension (only what's used)
src/lib/github.js         GitHub/gist/URL links → raw files, repo listings, token handling
src/lib/updater.js        update checks: changed upstream vs edited locally, @version rule
src/lib/settings.js       every option as a schema, and the pages they are grouped into
src/modules/moss/ui/      core, button, toast, panel, modal, fab, form, settings (+ index = all)
src/modules/moss/dom/     query, wait, url, util (+ index = all)
src/background.js         registers scripts with chrome.userScripts, runs the API host
src/runner/               offscreen document + sandboxed iframes for extension-mode scripts
src/dashboard/            Home: the extension list, Settings, the Guide, import and backup
src/studio/               the only editor: index.html (parts), script.html (code), live.html (Use)
src/workspace/            helpers shared by Home and Studio
src/motion.css            colour band, depth and movement of Moss's own pages, off for reduced motion
src/popup/                the toolbar popup
```

**Minimal bundles.** A feature is included only when the script (or a module it uses) mentions its API, has a matching `@grant`, or is forced on under **Advanced** in Studio. Modules that want a feature *only if the script already has it* write `api['GM_getValue']`, in quotes, which isn't detected. A script that only calls `GM_addStyle` exports as `manifest.json` + `content.js`: no background worker, no permissions, no popup. The **Contents** tab shows exactly what is included and why.

**Options.** There are global settings (**Settings** in Home), per-extension overrides (**Advanced** in Studio, so you don't have to edit the header), and per-export choices (features, extras, editable `manifest.json`). Any built-in module can be overridden: open it and click **Make my own copy**.

**Adding a feature.**
1. Add a row to `src/shared/features.js`.
2. Add `src/shared/runtime/<name>.js`.
3. If the feature needs extension privileges, add `src/shared/host/<name>.js` and import it in `src/background.js`.

## Strict mode & C-style JavaScript

Moss is written as strict-mode, C-style JavaScript. The rules are in [STYLE.md](STYLE.md):
- `'use strict'` first in every file;
- snake_case names;
- function declarations with a `name(args) -> result` comment;
- plain `for` loops instead of `map`/`filter`;
- braces everywhere;
- no `var`, `?.` or `??`.

`npm test` runs a zero-dependency checker (`tests/style.test.js`) that fails on any violation, with `file:line`.

**Recommended for your scripts too.** Strict mode turns silent mistakes into errors. For example, assigning to a misspelled variable throws instead of quietly creating a global. You can switch it on in three ways:
- add `// @strict` to a script's header (new scripts get it by default);
- set it for one extension under **Advanced** in Studio;
- set it for every script in Settings → Runtime.

Moss's own runtime code always runs strict, but it never forces strict mode on your code. That keeps sloppy scripts imported from elsewhere working.

## Build visually with Moss Studio

Choose **New extension** in Home and pick an example. Studio starts with a **Simple** view. **All options** adds the rest. Set where it appears, arrange its parts, and change what it does. **More options** holds the code and technical settings. Export an installable ZIP, an editable project, or an on-page .moss userscript. See [the Studio guide](docs/studio.md).

What it does is built from blocks that you click or drag into a stack, so an extension needs no code. **Build with AI** turns a description into the same blocks, or into an extension that changes a website, such as dark mode for one site, using Claude Code or Codex in your terminal, an API key, a local model, or a chat you are signed in to. While it works, Moss shows the steps, the time and a **Stop** button. For the terminal route run `node tools/moss.js bridge` and paste its pairing code into Studio.

## Build a local starter

From the repository root, run:

```sh
node tools/moss.js init page-toast ../moss-example
node tools/moss.js check ../moss-example/page-toast.moss
node tools/moss.js build ../moss-example/page-toast.moss --out ../moss-example-extension
python3 -m http.server 8765 --bind 127.0.0.1 --directory ../moss-example
```

Load `../moss-example-extension` from `chrome://extensions` with **Load unpacked**.
Open `http://127.0.0.1:8765/moss-toast.html` and press **Show toast**. This starter
builds offline. On a later build, keep the hidden `.moss-files.json` inventory
beside its output directory so Moss can safely update the generated files.

Use `dev` in place of `build` to rebuild on save. Reload the extension and page
after a successful build. A failed edit leaves the previous output available.
Place project modules under `modules/` beside the script. For example,
`// @use project/menu as menu` resolves `modules/project/menu.js`, and the
watcher tracks that file once it is referenced.

For an unpacked extension, turn on Developer mode, start `dev`, and save your
script. When the rebuild completes, use **Reload** on the extension card in
`chrome://extensions`, then reload the fixture. For a script running inside
Moss, link the source in **Options → Source → Link a local file**, keep the
dashboard open, and reload the target page after the file change is imported.

The CLI reads remote dependencies only from local copies declared in
`moss-dependencies.json` beside the script. Use the full URL as the key and
provide a relative `file` path. A resource may also specify a `mime` field.
See [the offline test fixture](tests/fixtures/offline/moss-dependencies.json).

Use `pack <file> --out <new.zip>` to package the same files. ZIP entry order
and timestamps are fixed. Exports that use a page bridge still create a fresh
channel identifier.

## Build and review a multi-entry extension

Generate a [selection collector](examples/selection-collector/README.md) to
start with a worker, toolbar popup, options, and side panel. The project also
supports an optional JSON download.

```sh
node tools/moss.js init selection-collector ../my-collector
node tools/moss.js check ../my-collector/moss.json --json
node tools/moss.js build ../my-collector/moss.json --out ../collector-extension
node tools/moss.js pack ../my-collector/moss.json --out ../collector.zip
node tools/moss.js report ../my-collector/moss.json --out ../collector-report.json
```

A project lists files in `moss.json` with explicit source and output paths.
The `worker`, `popup`, and `options` roles generate manifest fields. The
`ui` role compiles an isolated Moss bundle for an extension page. Use
`asset` for documents, styles, and other local files. Checks cover declared
packaged files and literal executable references. Review the generated
manifest and use a real browser for runtime behavior.

Use `node tools/moss.js capabilities [query]` to find examples, and
`node tools/moss.js diff before.json after.json` to review changed files,
modules, or permissions. See the [recipe matrix](docs/browser-recipes.md)
and [shared UI previews](docs/shared-ui.md).

## Userscript compatibility

DailyScripts and public Tampermonkey scripts are exercised in disposable
Chromium profiles with local fixtures. The compatibility report lists which
behaviors passed and how to run the checks. [Userscript compatibility](docs/userscript-compatibility.md)

## Development

```sh
npm test         # style checker, bundler, exporter, zip, runtime ↔ host protocol, strict mode, storage migration
npm run check    # syntax-check every file
npm run icons    # regenerate icons/
```

## Limits (v0.2)
- Chromium only. Firefox has no offscreen documents, so `extension` mode would need a different runner.
- An imported script updates from the URL it was imported from. `@updateURL` / `@downloadURL` are used only for scripts without one. `md5` integrity hashes are not checked (Web Crypto has no MD5).
- Not implemented: `GM_webRequest` (deprecated in Tampermonkey too), cloud sync, `@run-in` (incognito / containers), a page whitelist mode.
- `unsafeWindow` in `isolated` mode is the sandbox's own `window`. Use `@sandbox page` for page globals.
- In an exported *background* script, start-up is synchronous, so that `chrome.*` listeners register on the service worker's first turn. Read values with `await GM.getValue(...)` there.
