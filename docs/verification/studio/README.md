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
