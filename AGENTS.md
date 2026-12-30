# Moss development

Run commands from the repository root. The local toolchain uses Node 20 or later
and Chromium. `npm test` and `npm run check` work without dependency installation.
Follow [STYLE.md](STYLE.md) for JavaScript.

For the shortest offline path, use the [page toast starter](README.md#build-a-local-starter).
The [selection collector](examples/selection-collector/README.md) covers a
multi-entry project. Check project and script inputs with `node tools/moss.js check`.
Review browser access with `node tools/moss.js report` and compare reports with
`node tools/moss.js diff`.

Use the [task template](docs/extension-task-template.md) for a scoped change.
Check the next item in [ROADMAP.md](ROADMAP.md) and record the actual Node and
Chromium results separately. Commit each verified roadmap step as its own change.
