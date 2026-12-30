# Chromium extension recipes

Use `node tools/moss.js capabilities` to list the local capabilities and
`node tools/moss.js capabilities <query>` to search them. Build a recipe
with `node tools/moss.js build <input> --out <new-directory>` and load its
output unpacked from `chrome://extensions`. For recipes with a page fixture,
serve the input's directory on port 8765 with a loopback HTTP server.

| Recipe | Input | Access | Verification on Chromium 151 |
| --- | --- | --- | --- |
| F1 · Page content | [Highlight script](../examples/recipes/page-content/highlight.moss) | One local page match | One highlight on the fixture, none at `other.html`. Works as a Moss userscript or standalone export. |
| F2 · Shortcut | [Selection collector](../examples/selection-collector/moss.json) | `activeTab` and `scripting` on invocation, plus collector permissions | The real shortcut saved one entry. Empty selection left the same entries and IDs. |
| F3 · Alarm | [Alarm timestamp](../examples/recipes/alarms/moss.json) | `alarms`, `storage` | A scheduled alarm woke the stopped worker and wrote a timestamp. |
| F4 · Side panel | [Selection collector](../examples/selection-collector/moss.json) | `sidePanel` and collector permissions | Opened the Chromium side panel and observed the live collector list after a save. |
| F5 · New tab | [Scratchpad](../examples/recipes/new-tab/moss.json) | `storage` | A note saved on one new tab appeared on the next. |
| F6 · Downloads | [Selection collector](../examples/selection-collector/moss.json) | Optional `downloads` | Denying the prompt preserved the list. Granting on retry downloaded the matching IDs and text. |
| F7 · Request rule | [Local image rule](../examples/recipes/request-rules/moss.json) | `declarativeNetRequest` | Only the designated image failed to load. |
| F8 · Offscreen document | [Offscreen parser](../examples/recipes/offscreen/moss.json) | `offscreen` | Two popup invocations returned the sample title and closed the document each time. |
| F9 · External messaging | [Scoped companion](../examples/recipes/external-messaging/moss.json) | `externally_connectable` for the local companion | The designated page received a reply. A second page did not. |
| F10 · Native messaging | [Native echo and setup](../examples/recipes/native-messaging/README.md) | `nativeMessaging` and a locally installed host manifest | The popup reported the absent host and echoed the message after installing the host. |

F2–F10 use standalone project manifests. Desktop browser chrome actions were
tested on Linux. Native messaging also needs host setup for the target OS and
browser profile.

## Optional smoke job

The **Chromium smoke checks** workflow runs on demand. It runs the ordinary
Node checks before installing browser tooling. To run the browser checks
locally on Linux, install Playwright and its Chromium build in a separate
directory. Set `MOSS_PLAYWRIGHT` to that installation's `node_modules/playwright`
path and run `npm run test:browser` with Xvfb and libXtst available. Set
`MOSS_CHROMIUM` to reuse a compatible installed Chromium binary.

The job compares the page-toast manifest and checks one real toast. It also
stops the collector worker and checks that the next browser shortcut saves
exactly one new entry.
