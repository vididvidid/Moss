<p align="center"><img src="icons/icon128.png" width="96" alt=""></p>

# Moss

**Make the web yours.** Build your own browser extensions in three simple steps. No code needed.

[![Checks](https://github.com/vididvidid/Moss/actions/workflows/checks.yml/badge.svg)](https://github.com/vididvidid/Moss/actions/workflows/checks.yml)
[![Latest release](https://img.shields.io/github/v/release/vididvidid/Moss)](https://github.com/vididvidid/Moss/releases/latest)

![A bright website is turned dark in three steps: make, use, export](docs/design/demo.gif)

## What is it?

Moss is a Chrome extension that makes other extensions. Dark mode for one site, fewer ads, notes on a page, your own charts: start from a ready-made one, build it from blocks, or describe it to an AI.

1. **Make.** Choose **New extension** and say what you want to change or build.
2. **Use.** Moss switches it on.
3. **Export.** Download it as an extension of its own, and share it.

![Moss Home with extensions sorted into folders](docs/design/home.png)

## If you write code

- **Turn a userscript into a real extension.** Moss runs Tampermonkey and Violentmonkey scripts as they are, and exports any of them as a standalone Manifest V3 extension with only the code and permissions it uses.
- **Give a script more room.** Run it beside a page, inside the page, or as a background script with Chrome's own APIs.
- **Read all of it.** Plain JavaScript with no dependencies and no build step. What you load is what you see here.
- **Bring your own AI, or none.** Claude Code or Codex in your terminal, an API key, a local model, or a chat you are signed in to.

## Install

1. Download [moss-install.zip](https://github.com/vididvidid/Moss/releases/latest/download/moss-install.zip). Don't unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Drag the file onto that page. Then open Moss's **Details** there and turn on **Allow User Scripts**.

The [Moss website](https://vididvidid.github.io/Moss/#install) shows the same steps for Edge, Brave, Opera and Vivaldi. To update, drag the new file onto the page again.

Now click Moss in the toolbar and choose **New extension**. It needs Chrome 120 or newer, or another browser built on Chromium.

## Learn more

| I want to… | Read |
| --- | --- |
| build an extension without code | [Studio guide](docs/studio.md) |
| see every feature, header key and API | [Reference](docs/reference.md) |
| know what happens to my data | [Privacy](PRIVACY.md) |
| help build Moss | [Contributing](CONTRIBUTING.md) |
| report a security problem | [Security](SECURITY.md) |
| ask a question or report a bug | [Issues](https://github.com/vididvidid/Moss/issues/new/choose) |

## Help Moss grow

Made something with Moss? [Show it](https://github.com/vididvidid/Moss/discussions). Want to help? Pick a [good first issue](https://github.com/vididvidid/Moss/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22). A star helps other people find Moss.

## Work on Moss

```sh
git clone https://github.com/vididvidid/Moss.git
cd Moss
npm test
```

There is nothing to install or build: Moss has no dependencies. Load the folder with **Load unpacked** and you are running your copy.

## License

[MIT](LICENSE). Use it, change it and share it, and keep the license text with it. The fonts in `src/fonts` have their own [license](src/fonts/OFL.txt).
