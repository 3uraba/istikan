# Istikan

Yasin's mobile web app for learning spoken Iraqi Arabic (Baghdadi), named after the small Iraqi tea glass. For his own learning first (goal: A2, alongside real conversation), possibly public later. Claude builds and maintains it; Yasin uses it and asks for changes.

Live: https://istikan.y3uraba.workers.dev. Repo: 3uraba/istikan (private). What was done last and what's next: `docs/HANDOFF.md`. Content format, research and sources: `docs/proposal.md`. Test script for Yasin: `docs/morning-survey.md`.

Run `git pull` before reading or changing anything.

## How it fits together

- Astro static site (`src/`), no React, served as a Cloudflare Worker (`wrangler.jsonc`: `build.command` is `npm run build`, output `dist/`). The Worker script `worker/index.ts` only runs for `/api/*` (`run_worker_first`): optional accounts and progress sync (username for login, optional display name in the `profiles` table, shown on Account and Settings), stored in D1 (`istikan`, binding `DB`, tables created by the Worker on first use). Auth is copied from the CS revision site: PBKDF2 hashes, HMAC-signed HttpOnly cookie `ist_session` (90 days, key `SESSION_SECRET`), login rate limit `LOGIN_LIMIT`, same-origin check. `tests/worker.test.ts` runs it against in-memory SQLite.
- Dialects: `content/<dialect>/` (`iraqi-baghdadi`, `saudi-najdi`). One progress record serves all of them, so phrase, lesson and unit ids are unique across dialects (Saudi ones start `sa-`; `check-content` enforces it). The course is a per-device choice (`src/lib/dialect.ts`, key `istikan:dialect`) that home, review, phrasebook, skip ahead and Settings filter by. `/known/` (skip ahead, `src/lib/known.ts`): tick known phrases or mark a unit known; known phrases get a box 4 review card.
- Public-site hardening: `public/_headers` (CSP, frame, HSTS, permissions), `/privacy/` policy (`src/lib/site.ts` holds the contact email, empty until Yasin gives one), Worker limits (`LOGIN_LIMIT` 5/min for sign-in, `API_LIMIT` 120/min per address for all of `/api/*`, JSON-only bodies, 1.5 MB cap, `isState` size caps), `GET /api/export` and `POST /api/delete` (password-confirmed). Update the policy whenever storage or the Worker changes. Pages: `/account/` (welcome with a big Istikan headline, log in, create account, or carry on as a guest with a clear warning that guest progress isn't saved to an account; new visitors with no progress land here), `/` (home as a notebook spread: today on the left with the istikan glass that fills with the day's answers, streak and week dots, next lesson, phrase of the day; contents on the right with can-do lines and dotted-leader lesson rows), `/lesson/<id>/`, `/checkpoint/<unit>/` (unit test; also used to test out of a unit early), `/review/` (daily spaced review), `/phrasebook/`, `/settings/` (daily target, display, backup), `/check/` (printable list of phrases marked for a native speaker), `404`.
- Layout: phones get one column and a bottom tab bar; from 64rem wide pages use `--max-wide` with mono nav labels in the header, and home becomes a two-page spread with a hairline spine. Yasin rejected a copy of the CS site's tiles and sidebar: keep Istikan's own look. Lessons and checkpoints stay one narrow column; options can be picked with keys 1 to 4.
- Istikan glass: `src/components/Glass.astro` (tulip glass, gold rim, foot, saucer; tea level set by the home script, steam at the target).
- Heron: `src/components/Heron.astro` (drawing, poses as CSS classes, nested groups so poses combine) and `src/scripts/heron.ts` (a small state machine). It must never cover text, questions or information, so it only perches in two places: the empty stretch of the header between the logo and the nav (`perch="header"`, in `Base.astro`; phones hide the header streak to make room) and standing on the lesson progress bar (`perch="bar"`, in `Runner.astro`, with room added above the bar), where it hops along to keep up with progress. It only hops (short arcs) or flies (trips over half its perch); no walking. Always breathing, blinking at random and tilting its head towards the pointer. Tap the page: a "!" then it hops or flies to the nearest point on its perch. Idle every 4 to 9 s: look around, one leg, fish, preen, stretch, or a small hop; sleeps on one leg after 30 s. Tap the heron: ruffles with hearts. Right answer: hop and flap; wrong: head down then shakes it off; daily target: hops with sparks (once a day). No guilt about missed days. Position on the header carries between pages through sessionStorage. The runner fires `istikan:answer` and `istikan:target`. Off under reduced motion; can be turned off in Settings. `check-style` allows keyframes named `heron-*`. Research it was based on is in `docs/HANDOFF.md`.
- Targets and streak: `src/lib/progress.ts` (pure, tested). Every first-try answer is logged per day in `state.days`. Daily target (answers, set in Settings, default 20). Streak = days with at least one answer; one missed day per 7 days is forgiven (shown dashed in the week chart).
- Checkpoints: `src/lib/checkpoint.ts`. 12 questions from the unit spread across its lessons (choose both ways, every third typed in Arabizi), pass at 80%. A pass marks undone lessons as tested out and gives every unit phrase a review card (right: 4 days, wrong: today, not asked: 2 days); existing cards are untouched. A fail only records the try.
- `src/scripts/runner.ts` runs lessons and reviews. `src/lib/match.ts` marks answers (Arabizi normaliser: 3/ع, 7/ح, 5/kh, 8/gh, 9/ص, 6/ط, 2/ء, ee/i, oo/u, doubled letters; Arabic compared without harakat or tatweel, with alef, ta marbuta and alef maqsura forms treated as the same; near-misses shown as "nearly right"). `src/lib/srs.ts` is Leitner spaced review (1, 2, 4, 8, 16, 32 days; wrong goes back to box 1; redoing a lesson doesn't move phrases). `src/lib/store.ts` keeps progress in localStorage on the device (key `istikan:v1`: settings, cards, lessons, units, days, lastBackup); Settings can save and load a backup file. Accounts (`src/lib/account.ts`): logged-in devices send their state after each save, on page load, on pagehide and when back online; the server merges with `src/lib/merge.ts` (shared by browser and Worker, tested) and the device merges the reply again. Settings changes stamp `settingsAt` so newer settings win. Guests work exactly as before. Home asks for persistent storage, prompts iPhone Safari users to add to home screen (Safari can clear storage after 7 days unused) and reminds about backups after 7 days. `src/lib/types.ts` defines phrases, steps, lessons and units.
- Offline: hand-written service worker `src/pages/sw.js.ts`. Change its cache version when cached files change.
- `vault/` is an Obsidian vault generated from content and code on every build (`scripts/build-vault.mjs`). Don't edit generated notes; `vault/Mine/` is Yasin's and never overwritten.
- `scripts/copy-audio.mjs` copies recordings from `content/iraqi-baghdadi/audio/` into the site at build time.

## Content

- Everything learned is JSON in `content/iraqi-baghdadi/`: `dialect.json` (name, units, Arabizi table), `units/NN-name/unit.json` (title, summary, `canDo` lines, lesson order), `phrases.json` (the unit's phrase bank), `lessons/NN-name.json` (steps that refer to phrase ids). Adding lessons means editing content, not code.
- Phrase fields: `id, ar, arabizi, arabiziAlt[], en, literal, addressee (m|f|pl|null), speaker (m|f|null), register (informal|neutral|formal), forms, use, avoid, dialectNote, check, checkNote, audio, tags[]`. Full description in `docs/proposal.md`.
- Step types: `teach`, `choose`, `match`, `build`, `type`, `listen` (hidden until the phrase has audio), `pattern`, `dialogue`.
- Rules:
  - Baghdadi (Muslim Baghdadi) Iraqi, not MSA and not Gulf/Saudi. Say in `dialectNote` where Iraqi differs.
  - Arabic always with harakat. Every phrase has Arabizi, English, and when to use it and when not to.
  - Anything Claude is less than sure of gets `"check": true` and a `checkNote` saying what's in doubt. Never present a guess as correct Iraqi. Research new phrases and add sources to `docs/proposal.md`.
  - No text-to-speech. Audio is real recordings only: put the file in `content/iraqi-baghdadi/audio/` and set `"audio": "file.m4a"`.
  - Lessons 5 to 8 minutes with 4 to 7 new phrases. Teach, then recognise (choose, match), then produce (build, type); end each lesson with production. Never test a phrase before it's taught. A short dialogue per lesson; a `pattern` step once three examples of a rule have been seen.

## Look

- Same cosy notebook style as Yasin's CS revision site: cream paper, warm ink, one terracotta accent used sparingly, Fraunces (display), DM Sans (body), JetBrains Mono (labels), Noto Naskh Arabic for Arabic, always right-to-left and larger than the Latin text.
- All design values live in `src/styles/tokens.css`; `scripts/check-style.mjs` fails the build if raw colours, sizes, fonts, durations, easings, shadows or gradients appear elsewhere, or if anything but transform and opacity animates.
- Rows with hairlines, no shadows, no gradients, no emoji, no exclamation marks, sentence case. Taps at least 44px, inputs at least 16px. Decorative motion off under reduced motion.
- Don't change the visual identity without showing Yasin a preview first.

## Checks

- `npm test` (Vitest: marking, scheduling, merging, the accounts Worker, no two phrases that look the same to the marker) and `npm run build` (runs `check-style`, `check-content`, the vault, audio copy, Astro). Both must pass before pushing.
- `check-content` rejects unknown phrase ids, missing fields, Arabic fields without Arabic letters, a phrase tested before it's taught, build steps whose Arabic and Arabizi words don't line up, and lessons estimated over 10 minutes.
- Open changed screens at 390 x 844, 320 wide and desktop and look at them before saying a change is done. Say what wasn't verified.

## Not yet (ask Yasin first)

Password reset or email, social login, AI marking or chat (token cost), payments, a third dialect or Hijazi Saudi, text-to-speech.

## Working with Yasin

Blunt and short. Push back before doing something if a better long-term option exists: the problem, the better option, the cost of each. Ask a few specific questions when a request is unclear. Never put passwords or keys in the repo or chat.

## Status

Live: optional accounts with sync between devices (guest use allowed); Unit 1, Greetings (34 phrases, 6 lessons and a review, checkpoint); Unit 2, About you (23 phrases, 4 lessons and a review, checkpoint); Unit 3, Family and home (24 phrases, 5 lessons and a review, checkpoint), phrasebook, daily review, daily target, streak with weekly freeze, week chart, checkpoints with test-out, desktop layout, settings, offline, `/check/` list. Saudi (Najdi) course: 6 units (Greetings, About you, Out and about, Family and home, Food and eating, Numbers and money), 107 phrases, about 20 marked check (see `/check/`);  written by Claude, not native. 27 phrases are marked for a native speaker (6 in Unit 1, 8 in Unit 2, 13 in Unit 3); no recordings yet. Lesson ids must be unique across units (check-content enforces it). Lessons may reuse phrases from earlier units (in dialogues, choose, match and so on); the lesson page's bank includes them. Type-in-Arabic steps show the app's own Arabic keys (alphabetical rows of 8, with چ and گ; brief in `docs/design/arabic-keyboard.md`) unless Settings says to use the phone's keyboard. The marker ignores vowels, so phrases differing only in a vowel (inta/inti) must be one phrase with a `forms.f`, not two. Next steps are in `docs/HANDOFF.md`.
