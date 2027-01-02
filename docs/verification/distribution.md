# Distribution and recovery

## Which build is which

Read from the files themselves on 2 January 2027. This goes out of date with the next change.

| Build | Version | Where | Says about itself |
| --- | --- | --- | --- |
| This working copy | 0.2.4 plus changes that are not released | the checkout, on top of `f618f49` | everything in these documents dated 2 January 2027 |
| Store archive | 0.2.1 | `store/moss-0.2.1.zip`, outside this repository, SHA-256 `c368f320…976f961f` | **out of date** |
| Install package kept there | 0.2.2 | `store/moss-install.zip`, SHA-256 `cb86d25d…397cf` | **out of date** |
| Moss Personal | 0.1.0 | `personal/`, loaded by hand | an experiment, never released |
| Published releases and the store | not looked at | GitHub and the Chrome Web Store | check there before saying what people have |

The store form and its pictures also describe an older Moss. They need an update of their own. No
version was raised here: that belongs to a release.

## What each permission is for

| Chrome's permission | What a person sees it do | If they say no | Moss | Personal | Website's file |
| --- | --- | --- | --- | --- | --- |
| All websites | An extension changes the website it is for | Moss is not added | always | no | no |
| One website | The same, on that one | Nothing is saved | | asked when saving | by its match rule |
| `userScripts` with **Allow User Scripts** | Extensions for websites run | They stay off; building and export work | always, and a switch | no | no |
| `debugger` | A page is shown as a phone; real clicks | Moss is not added, because Chrome asks for all at once | always | no | no |
| `scripting`, `activeTab` | Picking a part of a page | | `scripting` | both | no |
| `sidePanel`, `contextMenus`, `notifications` | Studio beside the website, menu items, messages | | always | no | no |
| `storage`, `unlimitedStorage`, `alarms`, `offscreen` | Keeping extensions, update checks, background work | | always | `storage` | no |
| History, downloads, cookies and others | Only an extension that needs one asks for it | That extension stays off | asked later | no | no |

To take it back: switch the extension off, or remove Moss at `chrome://extensions`. Removing Moss
deletes the extensions, their earlier versions and the safety copies.

## Moss without the debugger

`tools/no-debugger.mjs` makes a test copy that differs from the package in one line of
`manifest.json`. `tools/access-smoke.mjs` used both, one after the other in one profile.

| | Moss | Test copy |
| --- | --- | --- |
| Chrome warns | Access the page debugger backend · Read and change all your data on all websites · Display notifications | Read and change all your data on all websites · Display notifications |
| Extensions for websites | work | work |
| A script that checks for `GM_device` | uses it | goes on without it |
| A script that needs it | works | does not start, and says why |
| Extensions and saved data, there and back | kept | kept |

The warning about all websites stays, so the copy removes one strong warning of two. **Decision:
keep the full build and say plainly what it asks.** Changing that is a decision for the owner, with
E03 and E04 in hand. The copy is never published.

## Limited pilot: go or hold

| Needed | State |
| --- | --- |
| Supported cases pass, others stop safely (E06), on made-up pages | passed here, see the [rebuild record](rebuild.md) |
| People understand access and setup (E03) | pending |
| People create and undo by themselves (E05) | pending |
| Somebody answers for support, with a stand-in | pending |
| Somebody else repeated a repair | pending |
| A release that the owner approved | pending |

Decision on 2 January 2027: **hold**. Passing checks do not start a pilot.

## A larger launch

A rehearsal needs all of this first: permission to post from each place and its rules, something
real to try, two people who share support, and a person who may stop it. Stop when a change hits a
wrong part of a page, somebody cannot undo it, or support takes more than four hours in two weeks
one after the other. **Nothing was submitted, posted or sent.**

A wider release also needs a repeated E07 with new people, support that has room, claims that are
still true and the owner's yes. Saying that Moss is a platform for creators needs E09, a repeated
E10 and E12 as well. All of these are **pending**, so Moss stays limited.

## Personal testing

Use a disposable Chrome profile and a local fixture. Keep the editable source
and the unpacked folder together. Review the generated report before loading
the folder. For a signed-off change, record the version and SHA-256 of the ZIP.
Keep a backup of the selections separately from the extension files.

## Chrome Web Store

Prepare a candidate from a clean checkout. Run the checks, inspect the review
folder and verify permissions against the previous candidate. Describe the
purpose, data use, retention and deletion in the listing and privacy policy.
Chrome requires a privacy policy for products handling user information even
when storage is local. Obtain the publisher's approval before submission.

[Distribution](https://developer.chrome.com/docs/extensions/how-to/distribute)
· [User data guidance](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)
· [Remote code guidance](https://developer.chrome.com/docs/extensions/develop/migrate/remote-hosted-code)

## Managed installation

Give the administrator the candidate ID, release, purpose, requested access,
owner, support contact and recovery procedure. Ask for approval for a defined
test group. If the administrator declines, record the decision and stop the
installation. Revisit the request only after the stated concern is resolved.

[Administrator request workflow](https://support.google.com/chrome/a/answer/10405494?hl=en)

## Rollback rehearsal

1. Export the current data and record counts. Keep the last working package.
2. In a disposable profile, install the candidate and add synthetic entries.
3. Reinstall the earlier files in the same directory. Reload and compare
   the saved entries, permissions, and the first action after restart.
4. If the old reader fails, retain the new data export and repair the migration
   before rollout. Restore the earlier backup only after reviewing its counts.
5. For a store rollback, the publisher selects the previous package, supplies
   a higher release number and reason, and checks the published status.
   Verify the installed version and data separately. A store rollback changes
   the package and leaves local storage in place.

[Chrome Web Store rollback](https://developer.chrome.com/docs/webstore/rollback)

## Local rollback result

On Chrome 159, the five-placement collector from commit `4192b79` opened a
synthetic quote in a disposable profile. The build at `72bb544` read it and
saved a second quote. The earlier build then displayed both quotations from the
same profile. Each build used the same unpacked directory. The source archive
and both builds were local. This tested collection compatibility for one project.
