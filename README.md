<p align="center"><img src="icons/icon128.png" width="96" alt=""></p>

# Moss

**Make the web yours.** Build your own browser extensions in three simple steps. No code needed.

[![Checks](https://github.com/vididvidid/Moss/actions/workflows/checks.yml/badge.svg)](https://github.com/vididvidid/Moss/actions/workflows/checks.yml)
[![Latest release](https://img.shields.io/github/v/release/vididvidid/Moss)](https://github.com/vididvidid/Moss/releases/latest)

![Moss Home with extensions sorted into folders](docs/design/home.png)

## What is it?

Moss is a Chrome extension that makes other extensions. Dark mode for one site, fewer ads, notes on a page, your own charts: start from a ready-made one, build it from blocks, or describe it to an AI.

1. **Make.** Choose **New extension** and say what you want to change or build.
2. **Use.** Moss switches it on.
3. **Export.** Download it as an extension of its own, and share it.

It also runs Tampermonkey and Violentmonkey userscripts.

## Install

1. Download `moss-….zip` from the [latest release](https://github.com/vididvidid/Moss/releases/latest) and unzip it.
2. Open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and pick the unzipped folder.
3. Open Moss's **Details** there and turn on **Allow User Scripts**.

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

## Work on Moss

```sh
git clone https://github.com/vididvidid/Moss.git
cd Moss
npm test
```

There is nothing to install or build: Moss has no dependencies. Load the folder with **Load unpacked** and you are running your copy.

## License

[MIT](LICENSE). Use it, change it and share it, and keep the license text with it. The fonts in `src/fonts` have their own [license](src/fonts/OFL.txt).
