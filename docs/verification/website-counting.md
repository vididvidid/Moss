# What the website's numbers can say

State on 2 January 2027, read from [`site/visits.js`](../../site/visits.js). This change sends nothing
new. Two buttons are found by another name on the page, and their events kept the names they had.

## What is sent

| Event | Means | Does not mean |
| --- | --- | --- |
| `site_open` | The page was loaded with counting allowed | a person, or a new visitor |
| `site_section` | A part was on screen for a second | that it was read |
| `site_action` | A button was pressed | that it worked. `try_download` is a press on **Create the files**; it is not a file, and not an installed extension |
| `site_leave` | The page was hidden or closed. It can come several times in one visit | that the person was finished |

`try_switch` used to be one button and is now **Original** and **Changed**. Do not compare its count
with the time before.

## How to count

1. A visit is one random number (`distinct_id`). Events with the same number are one visit, however often they arrive.
2. Of several `site_leave` events, use the one with the highest `leave`.
3. A visit without `site_leave` is **unknown**, not someone who left at once.
4. Visits cannot be linked. The same person tomorrow is another visit, so never report people, returning visitors or installs.
5. Browsers that ask not to be tracked send nothing. Every share is a share of the counted visits.

Example with made-up data: three `site_open` events, two with the number A and one with B; A sent
`site_leave` with 1 and 2. That is two visits, one with a known end (the second) and one unknown.

## Fields to look at again

| Field | Risk | Now |
| --- | --- | --- |
| `from`, the website with the link | A small website can point to a person | Only its name, never the page. Do not publish one with fewer than ten visits |
| `campaign`, from `utm_source` | A link could carry a name or an address | The privacy page now names it. Use only fixed words, never one per person |
| Time of an event | Together with a rare referrer it can point to a person | Report whole days |

Proposed, and waiting for a decision by the owner: delete single events after 90 days, keep only
weekly counts, and allow only a fixed list of campaign words.

## Outcomes that stay on the page

[`site/outcomes.js`](../../site/outcomes.js) tells the page itself what really happened: a change
was seen, a choice was not valid, files were created or failed, a link was shared, copied or
cancelled. These are fixed words without an address or text. **They are not sent.** Tests listen to
them. Sending them would be new collection: it needs the owner's yes and a change to
[PRIVACY.md](../../PRIVACY.md) first.
