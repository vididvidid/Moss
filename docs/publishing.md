# Publishing Moss, updating it, and posting news

## The words

| Place | Text |
| --- | --- |
| Headline | **Make the web yours.** |
| Under it | Build your own browser extensions in three simple steps. No code needed. |
| Store title (`name` in `manifest.json`) | Moss: Make your own extensions |
| Store short text (`description` in `manifest.json`, at most 132 characters) | Make the web yours. Build your own browser extensions in three simple steps. No code needed. |

Store description:

> **Make the web yours.**
>
> Every day you use websites somebody else designed, for somebody else. With Moss you change that. Say what you want, and your browser does it.
>
> 1. **Make.** Change a website, build a small tool, or describe it to your own AI.
> 2. **Use.** Switch it on and see it work.
> 3. **Export.** Download it as an extension of its own, and share it.
>
> Dark mode, fewer ads, notes on a page, your own charts on a website: start from a ready-made one or from an empty page. You see what each extension may do before you use it.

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

- Compare the store form, pictures and description with the version you upload. On 2 January 2027 the folder `store/` beside this checkout still held packages of 0.2.1 and 0.2.2, while the code was at 0.2.4. See the [build record](verification/distribution.md#which-build-is-which).
- Run the checks in the [rebuild record](verification/rebuild.md) in a new folder.
- A release, a store upload, a post and a pilot each need a person's yes. No check gives it.

## Every update after that

1. Raise `version` in `manifest.json` and `package.json`, and `MOSS_VERSION` in `src/lib/bundler.js`.
2. Push it to `main`. When all checks pass, GitHub publishes the [release](https://github.com/vididvidid/Moss/releases) with the package and the list of changes.
3. Upload that same package to the same store item.

People do not reinstall anything. Chrome looks for updates every few hours and downloads them. Moss then switches over by itself while no Moss page is open and no extension on a website is connected to it. Otherwise it waits for **Settings → About Moss → Restart Moss**, or for the next start of Chrome. Extensions, settings and saved data stay.

- **A new required permission with a warning** makes Chrome switch Moss off for each person until they accept it. Put new ones in `optional_permissions` where Chrome allows that.
- **Raising `minimum_chrome_version`** stops updates for people with an older Chrome.
- A copy added with **Load unpacked** never updates by itself. It only says that a newer version is out.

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
