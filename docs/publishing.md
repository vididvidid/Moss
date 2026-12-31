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

## Every update after that

1. Raise `version` in `manifest.json` and `package.json`, and `MOSS_VERSION` in `src/lib/bundler.js`.
2. Make the package again and upload it to the same store item.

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
