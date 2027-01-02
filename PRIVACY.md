# Privacy

Last changed: 2 January 2027

**In short:** your extensions, their code and their data stay on your computer. Moss has no account and shows no ads. Reports about Moss itself are sent only if you say yes.

## What stays on your computer

Your extensions, their code and saved data, settings, AI keys and GitHub token are kept in Chrome's storage for Moss. So is a short list of errors that happened inside Moss, which you can see and clear under **Settings → About Moss**. Once a day Moss also puts a safety copy of your extensions, their saved data and your settings in a second place in this browser; the newest five and the fullest one are kept, so an extension you delete can stay in a copy for some days. Removing Moss from Chrome deletes all of it.

## What Moss connects to

| When | Where | What is sent |
| --- | --- | --- |
| Twice a day, for news. You can switch it off | GitHub | a plain request for the news file |
| An extension runs on a website, for the moss on its tab icon. You can switch it off | the website you are on | a plain request for that website's own icon |
| You search in Discover | Greasy Fork or GitHub | your search words |
| You add or update an extension from a link | that link | a plain request; your GitHub token only to GitHub, if you saved one |
| Studio shows a design on a website | that website | plain requests for the pictures and styles of its page. The copy of the page stays on your computer |
| You ask an AI | the AI you chose | your description and the code it works on. In the live preview also what went wrong: the error and the names of page parts that were not found. If you tick **Show the AI how this website is built**, also the names of that page's parts and its main colours, never its words |
| An extension runs | whatever that extension connects to | what its code sends |

Every service you connect to can see your internet address, as any website can.

## Reports that help improve Moss

These are **off until you say yes** in Moss, and only exist in versions where they are set up. If you say yes, Moss sends one report a day with:

- the Moss version and the main number of your Chrome version
- how many seconds each Moss screen was in use
- how often a main button was pressed, such as **New extension** or **Export**
- the kind of each error inside Moss, its place in Moss's code, and how often it happened

A report never holds the websites you visit, the names, code or data of your extensions, what you type, the words of an error, or who you are. Each day has a new random number, so days cannot be linked.

The reports go to [PostHog](https://posthog.com/privacy), which counts them for Moss on computers in the United States. They are used only to fix and improve Moss, and are never sold or used for ads.

You can see the next report, or switch reports off, under **Settings → About Moss**. Switching them off deletes what was not sent yet. Because reports don't say who sent them, a report that was already sent cannot be found again.

**Report** beside an error is something else: it opens a filled-in page on GitHub, and nothing is sent until you submit it there. Reports on GitHub are public.

## This website

This part is about [vididvidid.github.io/Moss](https://vididvidid.github.io/Moss/), not about the extension. To learn what is useful there, the website counts:

- which parts of the page were on screen, and which buttons were used
- the last part and button before the page was left, and after how many seconds
- phone, tablet or computer, the browser's name, which website had the link, and the campaign name if the link carried one (`utm_source`)

It uses no cookies and keeps nothing in your browser. Each visit has a new random number, so visits cannot be linked. What you type is never sent, and that includes the website you enter in the demo. Nothing is counted when your browser sends **Do Not Track** or **Global Privacy Control**. The counts go to [PostHog](https://posthog.com/privacy) like the reports above. GitHub hosts the page and can see your internet address.

## Chrome Web Store

The use of information received from Google APIs will adhere to the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements.

## Questions

Open an [issue](https://github.com/vididvidid/Moss/issues). For something private, use the way in [SECURITY.md](SECURITY.md).
