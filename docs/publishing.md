# Publishing Moss, updating it, and posting news

## The words

| Place | Text |
| --- | --- |
| Headline | **Make the web yours.** |
| Under it | Build your own browser extensions in three simple steps. No code needed. |
| Store title (`name` in `manifest.json`) | Moss: Make your own extensions |
| Store short text (`description` in `manifest.json`, at most 132 characters) | Make the web yours. Build your own browser extensions in three simple steps. No code needed. |

Store description:

> Make the web yours.
>
> Every day you use websites somebody else designed, for somebody else. With Moss you change that. Build your own browser extension in three steps, without code.
>
> 1. Make. Change a website, build a small tool, or describe it to your own AI.
> 2. Use. Switch it on and see it work.
> 3. Export. Download it as an extension of its own, and share it.
>
> Work right beside the website
> Moss opens in Chrome's side panel. You change something, and the page next to it shows it at once. Not happy? Show the original again with one press.
>
> What you can make
> - Larger text in the articles of one website
> - Dark mode for a website that has none
> - Pages without the parts that distract you
> - Notes that stay with a page
> - Small tools in the toolbar or the side panel
>
> Start from a ready-made one, or from an empty page. You can also put blocks together, which is new and still experimental.
>
> If you write code
> - Run your userscripts, and export any of them as a standalone extension
> - An export asks only for the access it uses
> - Open source under the MIT license
>
> You stay in control
> - Before you add an extension, Moss shows the websites and access it needs
> - When an update of an extension wants more access, it waits for your yes
> - Your extensions and their data stay on your computer. No account, no ads
> - Reports that help improve Moss are off unless you say yes
>
> After installing, open Moss's details in Chrome and turn on "Allow User Scripts". Chrome asks for this once, for every tool of this kind.
>
> Moss needs Chrome on a computer. It can't change Chrome's own pages or the Chrome Web Store.

## First upload

1. `node tools/moss.js store --out ../moss-store.zip` makes the package.
2. Upload it at the [Chrome Web Store dashboard](https://chrome.google.com/webstore/devconsole).
3. Fill in the store page. Reviewers ask why each permission is needed:

| Permission | Why Moss has it |
| --- | --- |
| All websites | A person can make an extension for any website. |
| `userScripts`, `scripting` | Runs the extensions a person makes or adds. |
| `debugger` | Shows a tab as a phone or tablet, and clicks and types in it (`GM_device`), used by automation such as Follow Me. Only for an extension that asks for it, only in its own tab, and only while the view is on or it is playing. |
| `sidePanel` | Shows an extension beside the page (`GM_sidePanel`). |
| `storage`, `unlimitedStorage` | Keeps extensions, settings and their data on the computer. |
| `alarms`, `offscreen`, `notifications`, `contextMenus` | Update checks, background extensions, notices and the right-click menu. |

`debugger` and access to all websites make Chrome show strong warnings when someone installs Moss, and can make the review take longer.

The store also asks for a privacy policy. Use `https://github.com/vididvidid/Moss/blob/main/PRIVACY.md`. Read the privacy tab carefully and declare what your version really does. Once reports are switched on (below), tick **User activity** (use of Moss's own buttons and screens), **Authentication information** (AI keys and a GitHub token people save) and **Website content** (the page layout a person can choose to show their AI, and what their extensions save). Data kept only on the computer counts too. Then certify the limited use of the data.

## Reports about Moss

Moss can send you its own errors and how much each Moss screen is used, from people who said yes. It is set up for the project in `src/lib/insights_target.js`. With an empty key nobody is asked and nothing is collected.

1. Make a free account at [PostHog](https://posthog.com) and a project for Moss. Choose where the data is kept: EU or US.
2. In the project's settings, switch on **Discard client IP data**.
3. Copy the **Project API key** (it starts with `phc_`). It is public and can only add reports. Never use a personal API key here.
4. Put it in `src/lib/insights_target.js`. The address there is for a US project; for an EU one, change `us` to `eu`, and the country in `PRIVACY.md` and the guide.
5. Release a new version.

| In PostHog | What it tells you |
| --- | --- |
| number of `moss_day` events per day | people who used Moss that day and said yes |
| sum of `seconds_home`, `seconds_studio`, … | where people spend their time |
| sum of `times_used`, `times_exported`, … | what people do |
| `moss_error`, grouped by `problem` | which errors happen, and in which file and line |

A day is sent the day after, once the person's Chrome is open. Days are not linked, so returning people cannot be counted.

## Before a release

- Compare the store's text, pictures and privacy answers with the version you upload. `xvfb-run -a node tools/store-pictures.mjs <folder>` makes the screenshots and the large tile from this version, without the internet. They are uploaded by hand.
- Run the checks in the [rebuild record](verification/rebuild.md) in a new folder.
- A release, a store upload, a post and a pilot each need a person's yes. No check gives it.

## Every update after that

1. `node tools/new-version.mjs 0.3.0` sets the version in `manifest.json`, `package.json` and `src/lib/bundler.js`.
2. Commit it and push it to `main`. When all checks pass, GitHub publishes the [release](https://github.com/vididvidid/Moss/releases) with the package and the list of changes.
3. Once [GitHub may upload](#let-github-upload-it), it also sends that package to the store. Before that, upload `moss-<version>.zip` from the release by hand: developer dashboard, Moss, **Package**, **Upload new package**, then **Submit for review**.
4. Google reviews it. People get it after that.

A push without a new version sends nothing to the store.

People do not reinstall anything. Chrome looks for updates every few hours and downloads them. Moss then switches over by itself while no Moss page is open and no extension on a website is connected to it. Otherwise it waits for **Settings → About Moss → Restart Moss**, or for the next start of Chrome. Extensions, settings and saved data stay.

- **A new required permission with a warning** makes Chrome switch Moss off for each person until they accept it. Put new ones in `optional_permissions` where Chrome allows that.
- **Raising `minimum_chrome_version`** stops updates for people with an older Chrome.
- A copy added with **Load unpacked** never updates by itself. It only says that a newer version is out.

## Let GitHub upload it

Needed once. Google describes it under [service accounts](https://developer.chrome.com/docs/webstore/service-accounts).

1. Open the [Google Cloud Console](https://console.cloud.google.com), make a project, search for **Chrome Web Store API** and enable it.
2. Under **IAM & Admin → Service Accounts**, create an account named `moss-store`. Give it no roles.
3. Open it, then **Keys → Add key → Create new key → JSON**. A file is downloaded. Whoever has it can upload to the store as you, so never commit it or send it to anyone.
4. In the [developer dashboard](https://chrome.google.com/webstore/devconsole), open **Settings**. Copy the **Publisher ID** under Profile, and add the email of the service account under **Service account**.
5. On GitHub, open **Settings → Environments → New environment**, name it `chrome-web-store`, and allow only the branch `main`. Add a secret `CWS_KEY` with the whole text of the JSON file. Tick **Required reviewers** if you want to press a button before every upload.
6. Under **Settings → Secrets and variables → Actions → Variables**, add `CWS_PUBLISHER` with the publisher ID. This switches the upload on.
7. Delete the downloaded JSON file.

The store's text, pictures and privacy answers are still changed by hand. To stop uploads, delete `CWS_PUBLISHER`. If the key gets out, delete it in the Google Cloud Console.

## Posting news

Edit `news.json` and push it to the `main` branch. No store upload is needed. Moss reads the file twice a day, and a dot appears on the Moss mark in the dashboard.

```json
{
  "id": "2027-01-side-panel",
  "date": "2027-01-15",
  "title": "Extensions in the side panel",
  "text": "One or two plain sentences.",
  "version": "0.3.0",
  "link": "https://github.com/vididvidid/Moss",
  "notify": true
}
```

- `id`, `date` and `title` are required. Never change an `id` afterwards: it remembers what was read.
- Add `version` when the news is about a release. Copies loaded from a folder use it to say that a newer Moss is out.
- `notify` also shows a notification, once. Use it rarely.
- News is shown as plain text. Links must start with `https://`.
