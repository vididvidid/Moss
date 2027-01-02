# One headline experiment, switched off

Written down on 2 January 2027. **It is not running.** No page loads
[`site/headline.js`](../../site/headline.js), and everyone sees the first headline.

| | Decided before the start |
| --- | --- |
| Question | Does the second headline lead more visits to a file or to the setup? |
| Difference | The headline, nothing else |
| Groups | Half and half, by the random number of the visit. One visit always sees the same one |
| Result | Visits with `try_download` or `get_moss`, divided by counted visits |
| Worth acting on | 3 percentage points more |
| Size | From a start of 10%, about 1,800 visits for each headline (80% power, 5% two-sided) |
| Length | At least 14 full days and at most 42. No early winner |
| Cannot be used when | The groups differ more than 48 to 52, or more than 5% of visits miss their opening |
| Stop at once when | People misunderstand what is installed or allowed, or something breaks |
| Too few visits | No winner. Keep the first headline and ask people instead |

`tests/site.test.js` checks with 10,000 made-up visits that the groups are even, that a visit keeps
its group, that the pages differ in the headline only, and that the switch is off.

Before a start: the owner's yes, a decision about the [counting](website-counting.md), and enough
visits. A press is not an installed extension, and this cannot show that one is.

| Result | |
| --- | --- |
| Started | no |
| Decision | pending |
