# Testing with screen readers

The automated tests pin what Mawid gives a screen reader (`accessibility.md`, Tested). They can't hear what a screen reader makes of it. Before each release, a person runs this script with at least **NVDA with Firefox or Chrome** on Windows and **VoiceOver with Safari** on a Mac; TalkBack with Chrome on Android and Orca with Firefox on Linux when there's time. It takes about 30 minutes per pair.

Use the demo built from the package: `npm run build`, `npm run serve`, then `http://localhost:4173/examples/index.html`. Record each step as **pass**, **fail** (what you heard) or **n/a**, with the screen reader, browser and versions.

## Before you start

| | NVDA | VoiceOver (Mac) | TalkBack | Orca |
|---|---|---|---|---|
| Start | Ctrl+Alt+N | Cmd+F5 | Hold both volume keys | Super+Alt+S |
| Read the next item | Down arrow (browse mode) | VO+Right (VO = Ctrl+Option) | Swipe right | Down arrow |
| Switch to typing keys to the page | NVDA+Space (focus mode) | VO+Shift+Down into the grid | n/a | Orca+A |
| Stop speech | Ctrl | Ctrl | Two-finger tap | Ctrl |

Mawid's keys need focus mode (NVDA, Orca). In browse mode the screen reader takes the arrow keys.

## The script

| # | Do | Expect to hear |
|---|---|---|
| 1 | Move into the calendar from the top of the page | "Appointments, region" (the `label` option), then the clinic list and "Calendar controls" |
| 2 | Tab to the view buttons | "Work week, toggle button, pressed" (wording varies by reader); "Day" and "Week" not pressed |
| 3 | Tab to the mode switch | "Scheduler mode, radio group", "Single clinic, radio, checked, 1 of 2" |
| 4 | Tab into the grid | The slot cursor, for example "Monday, 14 December 08:00–08:10. 3 of 3 places free, button" |
| 5 | Down arrow, then Right arrow (focus mode) | Each step reads the new slot; Right moves to the next day; in Arabic, Left does |
| 6 | Enter on a free slot | "Slot Monday, 14 December 08:10, menu", then "New appointment, menu item" |
| 7 | Escape | Back on the same slot, read again |
| 8 | Tab to an appointment | For example "Lina Haddad, HRN 123456, 09:00–09:10, 10 min, Scheduled, New patient, button" |
| 9 | Down arrow on an appointment | The next appointment of the day |
| 10 | Enter on the appointment | "Lina Haddad · 09:00, menu", then "Edit, menu item"; "Delete appointment" doesn't say "Del" |
| 11 | Delete on an appointment | "Lina Haddad removed"; focus is on the slot where it was, read again |
| 12 | Find the next free slot (step 6's menu) | "Next free slot: Monday, 14 December 10:20" |
| 13 | Book: step 6, then "New appointment" | The drawer opens; focus is in its first field; its title is read; Tab stays inside it; Escape closes it and focus returns |
| 14 | Press W, then PageDown (focus mode, in the grid) | The new range each time: "Sunday, 13 December 2026 – Saturday, 19 December 2026" (W is the full week), then the next week |
| 15 | Press / | Focus in "Search clinics, search box"; the "/" next to it isn't read |
| 16 | Type "res 1" | The number of matches is announced |
| 17 | Switch the demo to Arabic and repeat 4, 8 and 11 | The same, in Arabic, with Arabic digits if the demo uses them |
| 18 | In `examples/custom-provider.html`, set Saves to "Refuse" and delete an appointment | "The patient has already checked in. The change was put back." The appointment is back |
| 19 | Turn on Windows high contrast (Settings, Accessibility, Contrast themes) | Appointments framed, the cursor outlined, the chosen view highlighted; nothing disappears |
| 20 | Zoom the browser to 400% | Every control reachable without scrolling sideways; menus fit |

## Report

Write the results in the GitHub Release's notes, and open an issue for each fail, with what you heard. A fail in steps 1–13 blocks 1.0.0; for a 0.x release, it goes in the release notes as a known issue.
