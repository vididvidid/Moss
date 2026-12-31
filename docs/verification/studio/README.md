# Studio layout checks

Chrome for Testing 159 on Linux, using disposable profiles and local samples.
The counter returned two words after Enter in 265 ms. The collector switched
to the menu preview and saved a sample with Enter in 208 ms. Both were timed
from navigation in automation. Reload retained the long project name.

| Task | Desktop | Narrow |
| --- | --- | --- |
| Counter | [1440 px](counter-1440.png) | [320 px](counter-320.png) |
| Collector | [1440 px](collector-1440.png) | [320 px](collector-320.png) |

At 1440, 1024, 760 and 320 CSS pixels the document fit its viewport with a
long project name. The [earlier design review](../../design/README.md) records
the missing access and simulated loading failure checks. Human task times,
assistance and abandonment remain open.

## Offline follow-up

With Chromium offline, the counter took 341 ms and the collector took 270 ms
from navigation to the first successful output. The first action used Enter.
The returning view preserved a long title after reload. Clearing the name
disabled extension download and displayed the validation problem.

| Project | First run | Returning draft | Blocked export |
| --- | --- | --- | --- |
| Counter | [Desktop](counter-first.png) | [Narrow](counter-return.png) | [Missing name](counter-blocked.png) |
| Collector | [Desktop](collector-first.png) | [Narrow](collector-return.png) | [Missing name](collector-blocked.png) |

The project recovery check downloaded an earlier version and opened it in
a fresh profile. The trial marker was absent from the draft, downloadable
source, both ZIPs, page script and intercepted clipboard task. The default
diagnostic report contains only browser status and counts.

The catalog browser smoke now sets Chrome tab zoom to 200% and checks that the
viewport is 320 CSS pixels. With the browser offline, RTL and forced colors
active, each of the ten starters renders its preview, fits horizontally and
offers export. Tab goes from starter search to the starter picker and then
to the name field for every starter. The fixture selects the starter directly
and checks the subsequent focus order.

In the same test, Tab reached the first preview action from the placement
picker for nine starters. Enter produced a nonempty result for each one.
The harness supplies sample text when a preview accepts it. The recorder
shows installation guidance and has a disabled Record button in preview.
Its installed keyboard path has separate [recorder evidence](../screen-reader.md).
