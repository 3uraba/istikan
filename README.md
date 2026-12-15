# Istikan

[![Test](https://github.com/3uraba/istikan/actions/workflows/test.yml/badge.svg)](https://github.com/3uraba/istikan/actions/workflows/test.yml)

Short lessons in spoken Arabic for your phone: Iraqi (Baghdadi) and Saudi (Najdi). It's named after the small glass Iraqi tea is served in.

[Try it](https://istikan.y3uraba.workers.dev). On a phone, use "Add to Home Screen" to install it.

[![Istikan home on a desktop: today's answers filling a tea glass, the streak, the next lesson and the course contents](docs/screenshots/home-desktop-light.webp)](https://istikan.y3uraba.workers.dev)

<p align="center">
  <img src="docs/screenshots/home-phone-light.webp" width="200" alt="Home on a phone, light theme">
  <img src="docs/screenshots/home-phone-dark.webp" width="200" alt="Home on a phone, dark theme">
  <img src="docs/screenshots/lesson.webp" width="200" alt="A lesson question: what does this Arabic word mean, with four answers">
  <img src="docs/screenshots/keyboard.webp" width="200" alt="Typing an answer with the app's own Arabic keyboard">
</p>

<p align="center"><img src="docs/screenshots/demo.gif" width="260" alt="Answering questions in a lesson: choosing a meaning, a new phrase, then matching pairs"></p>

## What it does

- Lessons of 5 to 8 minutes, each teaching 4 to 7 phrases. The Iraqi course has 3 units (Greetings, About you, Family and home); the Saudi course has 10. Each unit ends with a review lesson and a checkpoint.
- Every phrase is shown three ways: Arabic script with harakat, Arabizi and English. Settings choose what shows first.
- Exercises: choose the meaning, match pairs, build from tiles, type in Arabizi or Arabic, pattern notes and short conversations. Listening exercises appear once a phrase has a recording.
- Marking runs in the app with no AI. Arabizi spelling is flexible (3 or ع, 7 or ح, 5 or kh). An answer with the right consonants but different vowels, or a one-letter typo, counts as nearly right and shows the usual spelling.
- Typing in Arabic script brings up the app's own Arabic keys, including the Iraqi letters چ and گ.
- Spaced review: phrases come back after 1, 2, 4, 8, 16 and 32 days.
- Phrasebook: every phrase you've learned, searchable, with when to use it and when not to.
- Skip ahead (`/known/`) by phrase or by whole unit.
- Works offline once opened. Progress stays on the device; an optional account (username and password, no email) keeps it in step across devices.

## Run it

```bash
npm install
npm run dev      # local site
npm test         # unit tests (Vitest)
npm run build    # style and content checks, then the static build
```

Set `PUBLIC_CONTACT_EMAIL` (in `.env` or as a build variable) to show a contact address on the privacy page. Leave it unset and the line is left out.

## How it's built

- Astro static site with plain TypeScript for the lesson screens, no framework.
- `worker/index.ts` is a Cloudflare Worker that only answers `/api/*` (accounts and progress sync). Every page is a static file. Accounts and progress are in a D1 database; the Worker creates its tables on first use.
- Passwords are stored as PBKDF2 hashes. Sessions are signed HttpOnly cookies. Sign-in attempts and API calls are rate limited.
- When two devices disagree, `src/lib/merge.ts` decides: the card with more reviews wins, per day the higher answer count, the newest settings. It's tested in `tests/merge.test.ts`.
- Deploy: `npm run deploy` (needs `wrangler login`). Secrets: `SESSION_SECRET`, and `REVIEW_PASSCODE` for the native-speaker questionnaire.

## Content

Everything you learn is JSON under `content/`, not in the code, so a native speaker can correct a phrase without touching any code.

```
content/iraqi-baghdadi/
  dialect.json                     name, units, Arabizi table
  units/01-greetings/
    unit.json                      title, summary, lesson order
    phrases.json                   every phrase in the unit
    lessons/01-hello.json          steps that use phrase ids
  audio/                           recordings (none yet)
```

- Phrases marked `"check": true` still need a native speaker to confirm them, and `checkNote` says what's in doubt. The printable list is at `/check/`.
- To add a recording, put the file in `content/iraqi-baghdadi/audio/` and set `"audio"` on the phrase. Its listening exercises then switch on.
- The format, the research behind it and the sources are in [docs/proposal.md](docs/proposal.md).

## Checks

- `scripts/check-content.mjs` rejects unknown phrase ids, missing fields, Arabic fields without Arabic letters, a phrase tested before it's taught, and lessons estimated over 10 minutes.
- `scripts/check-style.mjs` rejects raw colours, sizes, fonts and timings outside `src/styles/tokens.css`.
- `npm test` covers marking, scheduling, merging and the accounts Worker, plus a check that no two phrases look the same to the marker.

`npm run vault` also writes an Obsidian vault of every phrase, lesson and code file to `vault/` (not committed).

## Still to do

- A native speaker to check the flagged phrases: 27 in the Iraqi course, 42 in the Saudi course.
- Recordings.
- More Iraqi units: numbers, time, food, directions, shopping, feelings.
