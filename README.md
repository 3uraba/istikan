<div align="center">

<img src="public/icon.svg" width="88" alt="Istikan logo: a tea glass" />

# Istikan

**Short lessons in spoken Iraqi and Saudi Arabic, built for phones.**

[![Try it](https://img.shields.io/badge/try%20it-istikan.y3uraba.workers.dev-a84a2a?style=flat-square)](https://istikan.y3uraba.workers.dev)
[![Test](https://github.com/3uraba/istikan/actions/workflows/test.yml/badge.svg)](https://github.com/3uraba/istikan/actions/workflows/test.yml)
[![Astro](https://img.shields.io/badge/Astro-7-2b2420?style=flat-square)](https://astro.build)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-f38020?style=flat-square)](https://workers.cloudflare.com)

[**Try it**](https://istikan.y3uraba.workers.dev) · [Features](#features) · [Quick start](#quick-start) · [How it works](#how-it-works) · [Content](#content)

<a href="https://istikan.y3uraba.workers.dev"><img src="docs/screenshots/home-desktop-light.webp" width="820" alt="Istikan home on a desktop: today's answers filling a tea glass, the streak, the next lesson and the course contents" /></a>

</div>

---

Istikan teaches the Arabic people actually speak in Baghdad and Riyadh, not the formal Arabic of the news. Each lesson takes 5 to 8 minutes and teaches 4 to 7 phrases, shown in Arabic script, Arabizi and English. It's named after the small glass Iraqi tea is served in.

It works offline once opened and needs no account. On a phone, use "Add to Home Screen" to install it.

## Features

<table>
<tr>
<td width="50%" align="center">
<img src="docs/screenshots/lesson.webp" width="240" alt="A lesson question: what does this Arabic word mean, with four answers" />
</td>
<td width="50%">

### Short lessons
Each lesson teaches a few phrases, then has you recognise them (choose the meaning, match pairs) and finally produce them (build from tiles, type the answer). Every unit ends with a review and a checkpoint, which you can also use to test out early.

The Iraqi course has 6 units and the Saudi course has 10.

</td>
</tr>
<tr>
<td width="50%">

### Flexible marking
People spell Arabizi in many ways, so marking runs in the app with no AI and accepts the common ones: 3 or ع, 7 or ح, 5 or kh. An answer with the right consonants but different vowels, or a one-letter typo, counts as nearly right and shows the usual spelling.

Typing in Arabic script brings up the app's own keyboard, with the Iraqi letters چ and گ, so no keyboard setup is needed.

</td>
<td width="50%" align="center">
<img src="docs/screenshots/keyboard.webp" width="240" alt="Typing an answer with the app's own Arabic keyboard" />
</td>
</tr>
<tr>
<td width="50%" align="center">
<img src="docs/screenshots/home-phone-light.webp" width="160" alt="Home on a phone, light theme" />
<img src="docs/screenshots/home-phone-dark.webp" width="160" alt="Home on a phone, dark theme" />
</td>
<td width="50%">

### Daily target and streak
The tea glass fills as you answer towards a daily target. A streak counts the days you practise, and one missed day a week is forgiven. Phrases come back for review after 1, 2, 4, 8, 16 and 32 days.

Light and dark themes follow your device, or you can choose one in Settings.

</td>
</tr>
<tr>
<td width="50%">

### Offline, with optional sync
Progress is kept on your device and everything works offline. An optional account (username and password, no email) keeps progress in step across your phone and computer.

The phrasebook lists every phrase you've learned, with when to use it and when not to.

</td>
<td width="50%" align="center">
<img src="docs/screenshots/demo.gif" width="240" alt="Answering questions in a lesson: choosing a meaning, a new phrase, then matching pairs" />
</td>
</tr>
</table>

## Quick start

Requires Node.js 22 or newer.

```bash
git clone https://github.com/3uraba/istikan.git
cd istikan
npm install
npm run dev
```

That runs everything except accounts, which need the Worker:

```bash
npm run build
npm run preview   # site and Worker together on http://localhost:8787
```

## Controls

| Input | Action |
| --- | --- |
| Tap or click an answer | Choose it |
| <kbd>1</kbd>–<kbd>4</kbd> | Pick an option on a desktop |
| Tap one on each side | Match a pair |
| Tap tiles in order | Build the phrase |

## How it works

```mermaid
flowchart LR
  subgraph Browser
    L[Lessons, review,<br/>phrasebook] --> S[(Progress in<br/>local storage)]
    SW[Service worker] -. offline copies .-> L
  end
  C[(content/*.json)] -- built into pages --> L
  S -- optional account:<br/>/api/sync --> W
  L -- "My answer was right"<br/>/api/report --> W
  subgraph Cloudflare Worker
    W[worker/index.ts] --> D1[(D1 database)]
  end
```

- **Static pages, small Worker.** Every page is built ahead of time from the content files. The Worker only answers `/api/*`, for accounts, progress sync and answer reports.
- **The device is the source of truth.** Progress lives in the browser. When you're logged in, the Worker merges what each device sends (the card with more reviews wins, the newest settings win) and sends the result back. Saves are batched, so a lesson isn't dozens of requests.
- **Accounts kept simple.** No email. Passwords are stored as PBKDF2 hashes, sessions are signed HttpOnly cookies, and sign-in attempts and API calls are rate limited.
- **Answer reports.** Logged-in learners can flag an answer that was marked wrong. Each account counts once per answer, reports must name a real phrase, and there's a daily limit per account.

## Content

Everything you learn is JSON under `content/`, not in the code, so a native speaker can correct a phrase without touching any code.

```
content/iraqi-baghdadi/
  dialect.json                     name, units, Arabizi table
  units/01-greetings/
    unit.json                      title, summary, lesson order
    phrases.json                   every phrase in the unit
    lessons/01-hello.json          steps that use phrase ids
  audio/                           recordings; audio/computer/ holds labelled computer-voice stand-ins
```

- Phrases marked `"check": true` still need a native speaker to confirm them, and `checkNote` says what's in doubt. The printable list is at `/check/`.
- To add a recording, put it in `content/<dialect>/audio/` named after the phrase's id, such as `shlonak.m4a`. It plays when the phrase is taught, and its listening exercises switch on. `/record/<dialect>/` is a printable list of every phrase and file name.
- The format, the research behind it and the sources are in [docs/proposal.md](docs/proposal.md).

## Deploying

The repo deploys as one Cloudflare Worker (`wrangler.jsonc`): `/api/*` runs the Worker, and everything else is the built site from `dist/`.

```bash
npx wrangler login
npx wrangler secret put SESSION_SECRET   # once, a long random string
npm run deploy
```

With Cloudflare Workers Builds connected to the repo, pushing to `main` deploys automatically. The Worker creates its database tables on first use.

### Configuration

| Name | Where | Effect |
| --- | --- | --- |
| `SESSION_SECRET` | Worker secret | Signs login cookies. Needed for accounts |
| `REVIEW_PASSCODE` | Worker secret | Opens the native-speaker questionnaire at `/verify/<dialect>/` |
| `RESEND_API_KEY` | Worker secret | Emails contact form messages through [Resend](https://resend.com) |
| `CONTACT_TO` | Worker secret | Where contact messages go. Must be the email of the Resend account |
| `MAX_ACCOUNTS` | Worker variable | Account limit, default 1000 |
| `SIGNUPS_CLOSED` | Worker variable | `1` stops new accounts |

## Checks

Every push runs these on GitHub Actions:

- `npm test`: marking, scheduling, merging, streaks, checkpoints and the accounts Worker (Vitest), plus a check that no two phrases look the same to the marker.
- `npm run build`: `scripts/check-content.mjs` rejects badly shaped content, such as an unknown phrase id or a phrase tested before it's taught, and `scripts/check-style.mjs` rejects design values outside `src/styles/tokens.css`.

## Project layout

```
src/
  pages/               home, lessons, review, phrasebook, settings, account, privacy
  scripts/runner.ts    runs lessons and reviews
  lib/                 marking, spaced review, progress, merge, accounts, content loader
  components/          the tea glass, the heron, the lesson runner
  styles/tokens.css    every colour, size and font
worker/                accounts, sync and answer reports
content/               dialects, units, lessons and phrases (JSON)
tests/                 Vitest
```

## Roadmap

- [ ] A native speaker to check the flagged phrases (27 in the Iraqi course, 42 in the Saudi course)
- [ ] Recordings for listening exercises
- [ ] More Iraqi units: numbers, time, food, directions, shopping, feelings

<div align="center">
<sub>Built with Astro and Cloudflare Workers.</sub>
</div>
