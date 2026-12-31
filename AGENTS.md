# Moss for coding agents

Moss is a Manifest V3 Chrome extension for building extensions without code. Read
[CONTRIBUTING.md](CONTRIBUTING.md) for what the project values and where things are,
and [STYLE.md](STYLE.md) before writing JavaScript.

## Commands

Run them from the repository root with Node 20 or later. Nothing needs installing.

```sh
npm test                                     # style and logic, a few seconds
npm run check                                # syntax of every file
npm run test:platform                        # one browser check; needs MOSS_PLAYWRIGHT, see CONTRIBUTING.md
node tools/moss.js check <file>              # an extension or project
node tools/moss.js report <file>             # its files and browser access
node tools/moss.js store --out <new.zip>     # the package for people
```

## Rules

- `tests/style.test.js` enforces the style: `'use strict'` first, snake_case, a comment
  above every function, plain loops, no arrow functions, no `?.` or `??`.
- `tests/shape.test.js` and `tests/colour.test.js` guard spacing, corners and contrast.
  Use the tokens that exist.
- `src/shared/` is also copied into exported extensions. Keep it small, and never let it
  depend on the rest of `src/`.
- Add no dependencies and no build step.
- Never add a required permission to `manifest.json`, or anything that sends data out,
  unless the task asks for it. Keep [PRIVACY.md](PRIVACY.md) true.
- Words on screen are for people who don't code. Keep them short and plain.
- Don't change the version, `news.json` or `src/lib/insights_target.js` unless asked. A new
  version on `main` publishes a release, and `news.json` reaches everyone.
- Say which checks you ran and what they printed. Node and browser results are separate.

## More

- [Reference](docs/reference.md): features, header keys, APIs, architecture
- [Page toast starter](docs/reference.md#build-a-local-starter): the shortest offline path
- [Selection collector](examples/selection-collector/README.md): a multi-entry project
- [Task template](docs/extension-task-template.md) and [ROADMAP.md](ROADMAP.md)
