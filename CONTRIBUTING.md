# Contributing to Moss

Thank you for helping. Ideas, bug reports, words and code are all welcome.

## Without code

- **Something broke?** Open a [bug report](https://github.com/vididvidid/Moss/issues/new/choose). In Moss, **Settings → About Moss** lists problems it noticed, and **Report** fills in the details for you.
- **An idea?** Open an [idea](https://github.com/vididvidid/Moss/issues/new/choose) and say what you want to do, not only which button is missing.
- **A security problem?** Please don't open an issue. See [SECURITY.md](SECURITY.md).

## With code

1. Fork the repository and clone your fork. You need Node 20 or newer. There is nothing to install.
2. Open `chrome://extensions`, turn on **Developer mode**, choose **Load unpacked** and pick the folder. Turn on **Allow User Scripts** in Moss's details.
3. Make a branch and your change. After an edit, press **Reload** on Moss's card.
4. Run the checks:

   ```sh
   npm test
   npm run check
   ```

   When you touch picking, blocks, the website or Moss Personal, also run the check for it, such as
   `npm run test:targets`, `test:site`, `test:reading` or `test:access`. They need Playwright.

5. Open a pull request that says what changes for the person using Moss. GitHub runs all checks, including the ones in a real browser.

For anything big, open an issue first so nobody works for nothing.

## What we look for

- **Simple for people who don't code.** Plain words, few choices on screen, three steps.
- **The code style in [STYLE.md](STYLE.md).** `npm test` checks it and names the file and line.
- **No dependencies.** Moss ships only its own files.
- **Small exports.** An exported extension holds only what it uses.
- **A test** for a fix or a new feature.
- **No new required permission** without a good reason. Chrome switches Moss off for everyone until they accept it.
- **Privacy.** Nothing new may leave the computer without the person's yes. Update [PRIVACY.md](PRIVACY.md) when anything about that changes.

## Where things are

| Folder | What it holds |
| --- | --- |
| `src/dashboard/`, `src/popup/`, `src/studio/` | the screens |
| `src/lib/` | logic shared by the screens, such as export and settings |
| `src/shared/` | what runs beside a person's extension, also inside exports |
| `src/modules/` | shared code that extensions can use |
| `src/background.js` | the part that always listens |
| `tests/` | quick checks, run by `npm test` |
| `tools/` | the command line and the browser checks |

The [reference](docs/reference.md#how-it-fits-together) goes deeper.

## Browser checks

GitHub runs these for you. To run one yourself on Linux, with `xvfb` installed:

```sh
npm install --prefix ../moss-browser playwright@1.66.1
../moss-browser/node_modules/.bin/playwright install --with-deps chromium
export MOSS_PLAYWRIGHT=$PWD/../moss-browser/node_modules/playwright
npm run test:platform
```

`npm run test:sites` tries the ready-made extensions on real websites such as YouTube. GitHub doesn't run it, because those sites can refuse its computers.

## Releases

For maintainers: raising the version makes the release. See [Publishing](docs/publishing.md#every-update-after-that).

## License

Moss is under the [MIT license](LICENSE). What you contribute is shared under the same license.
