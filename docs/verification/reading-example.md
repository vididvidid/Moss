# Larger article text: what was checked

2 January 2027, Chrome for Testing 151.0.7922.34 on Linux, Node 20.17.0. All pages were made up and
answered on the same computer. No real website was used, and nobody outside the project has repeated
this yet.

| Step | What happened | Check |
| --- | --- | --- |
| Compare | 18, 22 and 26 pixels changed the article's paragraphs only. **Original** and **Reset** brought the first look back. | `site-smoke`, demo |
| Look before | The review named one website, `https://www.reader.test/*`. Cancel made no file. | `site-smoke`, demo |
| Use the file | The downloaded zip ran on that website, on any port. It did not run without `www`, on another name below it, over http or elsewhere. | `site-smoke`, scope |
| Reload | Same result after loading again at 1366, 390 and 320 pixels. | `site-smoke`, article |
| Move on without loading | The text went back when the website swapped the article for an account page, and changed again with the article. | `site-smoke`, article |
| Undo | In Moss, one press in the toolbar icon. For the downloaded file, `chrome://extensions`. | `targets-smoke`, stop |

Pictures: [the sample](../design/first-result/1-sample.png), [the review](../design/first-result/2-review.png),
[in the side panel](../design/first-result/3-studio.png).

## Where it works

A page with exactly one article directly inside its main part, a main heading and at least three
paragraphs. It stays away when the article holds a form, a field, a button, a dialog or an alert.
Many real websites are built differently. There it does nothing.

Larger text can add a scroll bar, which makes the article and its pictures a little narrower.

Chrome's own zoom (**Ctrl** and **+**) enlarges everything on a website and needs no extension. If
that is enough, use it.

## Pending

| What | Result |
| --- | --- |
| A second person repeats it without the editor | |
| A short clip with captions | |
| A listen with a screen reader | |
