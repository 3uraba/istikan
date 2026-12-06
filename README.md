# Istikan

A mobile-first web app for learning spoken Iraqi Arabic (Baghdadi). It's named after the small glass Iraqi tea is served in.

Live: https://istikan.y3uraba.workers.dev (install it from the browser's share or menu: "Add to Home Screen")

## What it does

- Short lessons (5 to 8 minutes, 4 to 7 new phrases each) in units. Unit 1, Greetings (34 phrases, 6 lessons); Unit 2, About you (23 phrases, 4 lessons); Unit 3, Family and home (24 phrases, 5 lessons). Each unit ends with a review lesson and a checkpoint.
- Every phrase is shown three ways: Arabic script with harakat, Arabizi and English. Settings choose what shows first, and can fade Arabizi out as you learn.
- Exercises: new phrase, choose the meaning, match pairs, build from tiles, type in Arabizi or Arabic, pattern notes, short conversations. Listening exercises appear once a phrase has a recording.
- Marking runs in the app with no AI. Arabizi spelling is flexible (3/ع, 7/ح, 5/kh, 8/gh, ee/i, doubled letters...). Answers with the same consonants but different vowels, plain letters for 3, 7, 9 or 6, or el/al/il for the article count as nearly right and show the usual spelling. Any phrase with the same English meaning is accepted too.
- Typing in Arabic script brings up the app's own Arabic keys, in alphabetical order with the Iraqi letters چ and گ, so no keyboard setup is needed. Settings can switch to the phone's keyboard.
- Wrong answers show the right one with a one-line note, and the question comes back later in the lesson.
- Spaced review: phrases come back after 1, 2, 4, 8, 16 and 32 days. The daily review mixes choosing with typing, and asks for Arabic script once a phrase is well known. Redoing a lesson or practising when nothing is due doesn't move phrases along.
- Phrasebook: every phrase you've learned, searchable, with when to use it, when not to, and the dialect notes.
- Works offline once opened (service worker). Progress is stored on the device and works without an account; Settings can save or load a backup file.
- Optional account (username and password, no email): log in on each device and progress is merged and kept the same everywhere. Guests can use everything, but their progress stays in that browser only.

- Two courses: Iraqi (Baghdadi) and Saudi (Najdi). Switch in Settings or on home. Already know something? Skip ahead (`/known/`) by phrase or whole unit.

## Accounts

- `worker/index.ts` is a Cloudflare Worker that only answers `/api/*` (signup, login, logout, me, sync); every page is a static file. Accounts and progress are in a D1 database (`istikan`, binding `DB`); the Worker creates its tables on first use.
- Passwords are PBKDF2 hashes; sessions are signed HttpOnly cookies (90 days). Copied from the CS revision site.
- Set once: the `SESSION_SECRET` secret (`npx wrangler secret put SESSION_SECRET`). Optional variables: `MAX_ACCOUNTS` (default 50), `SIGNUPS_CLOSED=1`.
- Merging: the card with more reviews wins, per day the higher answer count, the latest lesson finish, the earliest checkpoint pass, the newest settings (`src/lib/merge.ts`, tested in `tests/merge.test.ts`).

## Content

Everything you learn lives in JSON under `content/iraqi-baghdadi/`, not in the code, so a native speaker can correct it without touching any code.

```
content/iraqi-baghdadi/
  dialect.json                     name, units, Arabizi table
  units/01-greetings/
    unit.json                      title, summary, lesson order
    phrases.json                   every phrase in the unit
    lessons/01-hello.json        steps that use phrase ids
  audio/                           recordings, e.g. shlonak.m4a (empty for now)
```

- Phrases marked `"check": true` show a "check with a native speaker" label. `checkNote` says what's in doubt. The printable list for a native speaker is at `/check/`.
- To add a recording: put the file in `content/iraqi-baghdadi/audio/` and set `"audio": "shlonak.m4a"` on the phrase. That phrase's listening exercises then switch on, and the build copies the file into the site.
- The field-by-field format, the research behind it and the sources are in [docs/proposal.md](docs/proposal.md).

## Checks (they run in every build)

- `scripts/check-content.mjs` rejects badly shaped content: unknown phrase ids, missing fields, Arabic fields without Arabic letters, a phrase tested before it's taught, a build step whose Arabic and Arabizi words don't line up, lessons estimated over 10 minutes.
- `scripts/check-style.mjs` rejects raw colours, px/rem sizes, fonts, durations, easings, shadows, gradients, or animations of anything other than transform and opacity outside `src/styles/tokens.css`.
- `npm test` runs the marking, scheduling, merging and accounts Worker tests, plus a test that no two phrases look the same to the marker.

## Obsidian vault

`vault/` is generated from the content and code on every build (`npm run vault` to run it alone). Open the folder as a vault in Obsidian and use the graph view. Each phrase, lesson, unit, tag, exercise type and code file is a note, linked to the others. Notes you write in `vault/Mine/` are never overwritten.

## Commands

```powershell
npm install
```

```powershell
npm run dev
```

```powershell
npm run build
```

```powershell
npm test
```

```powershell
$env:CLOUDFLARE_API_TOKEN = $env:CLOUDFLARE_DEPLOY_TOKEN; npm run deploy
```

## Stack

Astro static site, plain TypeScript for the lesson screens (no framework), deployed as a Cloudflare Worker with static assets. No backend and no accounts. The look comes from the CS revision site's tokens: paper, ink and one terracotta accent, with Fraunces, DM Sans, JetBrains Mono and Noto Naskh Arabic.

## Left to do

- Native-speaker review of the 6 flagged phrases (and a look over the rest).
- Recordings.
- Units 4 to 10: numbers, time, food, directions, shopping, feelings, everyday phrases.
- Saudi as a second dialect, in the same format (later).
