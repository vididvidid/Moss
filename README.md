<p align="center"><img src="icons/icon128.png" width="96" alt=""></p>

# Moss

**Make the web yours.** Build your own browser extensions in three simple steps. No code needed.

[![Checks](https://github.com/vididvidid/Moss/actions/workflows/checks.yml/badge.svg)](https://github.com/vididvidid/Moss/actions/workflows/checks.yml)
[![Latest release](https://img.shields.io/github/v/release/vididvidid/Moss)](https://github.com/vididvidid/Moss/releases/latest)

![A bright website is turned dark in three steps: make, use, export](docs/design/demo.gif)

## What is it?

Moss is a Chrome extension that makes other extensions. Dark mode for one site, fewer ads, notes on a page, your own charts: start from a ready-made one, snap blocks together, describe it to an AI, or write the code.

1. **Make.** Open a website, press the Moss icon and choose **New extension**.
2. **Use.** Moss switches it on, and you see it work on the website next to you.
3. **Export.** Download it as an extension of its own, and share it.

![Moss in the side panel of a newspaper website: three blocks hide the ads, color the heading and enlarge the text](docs/design/beside.webp)

- **Work beside the website.** All of Moss fits in the side panel, and every change shows on the real page.
- **Know what went wrong.** Moss says in plain words whether it works. If an AI cannot fix it, one press goes back to the version that did.
- **Build more than small changes.** A screen recorder and a game come ready-made, and a switch for your own VPN or proxy server.
- **Lose nothing.** Moss keeps a safety copy every day and the last 20 versions of each extension.

Building with blocks on a website is new and still experimental.

![Moss Home with extensions sorted into folders](docs/design/home.png)

## If you write code

- **Turn a userscript into a real extension.** Moss runs many Tampermonkey and Violentmonkey scripts as they are ([what was tested](docs/userscript-compatibility.md)), and exports them as a standalone Manifest V3 extension with only the code and permissions it uses.
- **Give a script more room.** Run it beside a page, inside the page, or as a background script with Chrome's own APIs.
- **Read all of it.** Plain JavaScript with no dependencies and no build step. What you load is what you see here.
- **Bring your own AI, or none.** Claude Code or Codex in your terminal, an API key, a local model, or a chat you are signed in to.

## Which one do you need?

| | Moss | Moss Personal | The sample on the website |
| --- | --- | --- | --- |
| For | making your own extensions | hiding a section or enlarging article text, without building | seeing what a small extension is |
| Get it | [Install](#install) | load the `personal` folder with **Load unpacked**. It is an experiment and has no release | [the website](https://vididvidid.github.io/Moss/), then a zip for one secure website |
| Chrome asks for | reading and changing all websites, the debugger, notifications | the page you press it on, and one website at a time when you save | the one website you typed |
| You do | Developer mode, and **Allow User Scripts** | Developer mode | Developer mode |
| Limits | a part that cannot be told apart is not kept hidden | two kinds of sections and plain articles | nothing to edit later without Moss |
| Remove it | `chrome://extensions`. This deletes what you made, so download a backup first | `chrome://extensions` | `chrome://extensions` |

All three need a computer with Chrome 120 or newer, or another browser built on Chromium. People who write code can go on to [Work on Moss](#work-on-moss).

## Install

1. Download [moss-install.zip](https://github.com/vididvidid/Moss/releases/latest/download/moss-install.zip). Don't unzip it.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Drag the file onto that page. Then open Moss's **Details** there and turn on **Allow User Scripts**.

The [Moss website](https://vididvidid.github.io/Moss/#install) shows the same steps for Edge, Brave, Opera and Vivaldi. To update, drag the new file onto the page again.

Now click Moss in the toolbar and choose **New extension**. It needs Chrome 120 or newer, or another browser built on Chromium.

## Learn more

| I want to… | Read |
| --- | --- |
| make the text of articles larger | [Larger article text](https://vididvidid.github.io/Moss/larger-article-text.html) |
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
