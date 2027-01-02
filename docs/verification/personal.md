# Personal site rules

## Checked again on 2 January 2027

Chrome for Testing 151 on Linux, made-up secure websites, Chrome's own question answered with real
keys (`reading-smoke`).

- A recipe file shows what it does on a sample first. Looking and **Cancel** changed and saved nothing.
- Four wrong files were refused: another size, another version, an extra field, an http address.
- **No** saved nothing. **Yes** gave access to one website. A second website stayed as it was.
- The size could be changed and set back to the shared one. The file stayed as it was.
- The rule waited when a button, form, list or alert came into the part, when its name was used twice, and came back when that ended. Pausing took about 27 ms.
- It still worked after a restart. Forgetting it gave the access back and kept other saved data.
- After hiding a section that cannot be found again safely, Moss offers only Undo and says why.

Article recipes are **version 2** and come from Studio, **3 Export**, for the larger article text only.
Version 1 is unchanged, and older copies of Personal refuse version 2.

## Which pages readers have (E08, first step)

Not started. Ask the first 20 readers in a row who name a concrete job for one similar, harmless page.
Write down the kind and nothing else: no address, no name, no title.

| Kind | Means | Count |
| --- | --- | --- |
| Supported | one of the three layouts, and a rule may be saved | pending |
| Not supported | another layout; hiding until reload only | pending |
| Unsafe | account, payment, health or a form | pending |
| Unknown | could not be looked at | pending |
| **All asked** | always 20, also when they said no | pending |

Fewer than 10 supported: do not invite readers, and look at the layouts again.

## Decision about readers (E08)

Twelve new people who do not write code, with the same kind of task in Moss Personal and in their own
way. All four are needed: 9 hide and save within 60 seconds, 10 restore, 8 use it on three days, and
7 prefer it and say why. Write down those who like their own way better.

| Saved in time | Restored | Three days | Prefer it, with a reason | Prefer their own way | Decision |
| --- | --- | --- | --- | --- | --- |
| pending | pending | pending | pending | pending | pending |

## Earlier run

Chrome for Testing 159 on Linux used disposable profiles and synthetic HTTPS
pages served from the four [local fixtures](../../tests/fixtures/personal).
The native extension menu granted temporary access. The browser prompted for
one host when saving. Denying access left the saved rule store empty. Allowing
access hid the selected section after a reload and a browser restart. The
second host remained visible.

The changed layouts, duplicated sections and newly added protected controls
remained visible. The tests exercised cancellation, keyboard selection, Undo,
rename, previous-name recovery, pause, resume, forget and permission removal.
Both recipe types were imported into fresh profiles with separate grants.
Studio displayed the recipe without replacing the current project.

The supported persistent targets are the marked stories and lesson sections.
The temporary picker works on additional eligible sections. The pilot needs
human participants to evaluate which recurring changes they want to keep.

A second saved rule on the same origin could be paused independently. A
pending change was rejected after a document reload. The recorded site
permission test used Chrome's actual Deny and Allow controls.
