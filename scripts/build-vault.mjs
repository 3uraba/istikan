// Builds an Obsidian vault in vault/ from the content files and a map of the code.
// Every phrase, lesson, unit, tag and system is a note, linked so the graph view shows how they connect.
// Generated: edit content/ or this script, not the vault notes. Runs in every build.
import fs from 'node:fs';
import path from 'node:path';

const OUT = 'vault';
const D = 'content/iraqi-baghdadi';
const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const notes = new Map();
const put = (rel, body) => notes.set(rel, body.trim() + '\n');
const fm = (o) => `---\n${Object.entries(o).map(([k, v]) => `${k}: ${Array.isArray(v) ? `[${v.map((x) => JSON.stringify(x)).join(', ')}]` : JSON.stringify(v)}`).join('\n')}\n---\n`;

const dialect = read(`${D}/dialect.json`);
const tagNote = (t) => `Tag ${t}`;
const allTags = new Map();
const seenPhrases = {};
const checks = [];
const unitLinks = [];

for (const uid of dialect.units) {
  const u = read(`${D}/units/${uid}/unit.json`);
  const phrases = read(`${D}/units/${uid}/phrases.json`);
  for (const p of phrases) seenPhrases[p.id] = p;
  const byId = seenPhrases; // earlier units' phrases can appear in later lessons
  const unitName = `Unit ${u.order} ${u.title}`;
  unitLinks.push(unitName);
  const taughtIn = {};
  const usedIn = {};
  const lessonNames = [];

  for (const lid of u.lessons) {
    const l = read(`${D}/units/${uid}/lessons/${lid}.json`);
    const name = `Lesson ${u.order}.${u.lessons.indexOf(lid) + 1} ${l.title.replace(/[<>:"/\\|?*]/g, "")}`; // Windows rejects these in file names
    lessonNames.push(name);
    l.teaches.forEach((id) => (taughtIn[id] = name));
    const counts = {};
    const patterns = [];
    const dialogues = [];
    for (const s of l.steps) {
      counts[s.type] = (counts[s.type] ?? 0) + 1;
      const ids = s.phrase ? [s.phrase] : s.phrases ?? s.lines?.map((x) => x.phrase) ?? [];
      ids.forEach((id) => ((usedIn[id] ??= new Set()).add(name)));
      if (s.type === 'pattern') patterns.push(`- ${s.text} (${s.phrases.map((id) => `[[${id}]]`).join(', ')})`);
      if (s.type === 'dialogue' || s.type === 'reply') dialogues.push(`**${s.title ?? 'Conversation'}${s.type === 'reply' ? ' (role-play)' : ''}**\n${s.lines.map((x) => `- ${x.you ? 'You' : x.who}: [[${x.phrase}]] ${byId[x.phrase].arabizi}`).join('\n')}`);
    }
    put(`Lessons/${name}.md`, `${fm({ type: 'lesson', unit: unitName, minutes: l.minutes, file: `${D}/units/${uid}/lessons/${lid}.json` })}
# ${l.title}

Part of [[${unitName}]]. About ${l.minutes} minutes. Source: \`${D}/units/${uid}/lessons/${lid}.json\`

## Teaches
${l.teaches.length ? l.teaches.map((id) => `- [[${id}]] ${byId[id].arabizi}: ${byId[id].en}`).join('\n') : '- Nothing new: mixed practice of the whole unit. See [[Spaced review]].'}

## Steps
${Object.entries(counts).map(([t, n]) => `- ${n} × [[Step ${t}]]`).join('\n')}

${patterns.length ? `## Patterns\n${patterns.join('\n')}\n` : ''}
${dialogues.length ? `## Conversations\n${dialogues.join('\n\n')}` : ''}`);
  }

  for (const p of phrases) {
    p.tags.forEach((t) => (allTags.get(t) ?? allTags.set(t, []).get(t)).push(p.id));
    if (p.check) checks.push(p);
    const forms = Object.entries(p.forms).map(([k, f]) => `- ${k}: ${f.ar} *${f.arabizi}*`).join('\n');
    put(`Phrases/${p.id}.md`, `${fm({ type: 'phrase', arabizi: p.arabizi, en: p.en, register: p.register, check: p.check, tags: p.tags })}
# ${p.arabizi}

<p dir="rtl" lang="ar" style="font-size:1.6em">${p.ar}</p>

**${p.en}**${p.literal ? `

Literally: ${p.literal}` : ''}

- Unit: [[${unitName}]]
- Taught in: [[${taughtIn[p.id] ?? 'not taught'}]]
- Practised in: ${[...(usedIn[p.id] ?? [])].map((n) => `[[${n}]]`).join(', ')}
- Tags: ${p.tags.map((t) => `[[${tagNote(t)}]]`).join(', ')}
${p.register !== 'neutral' ? `- Register: [[Register ${p.register}]]\n` : ''}${p.check ? `- [[Needs a native speaker]]: ${p.checkNote}\n` : ''}${p.arabiziAlt.length ? `- Also accepted: ${p.arabiziAlt.join(', ')}. See [[Answer marking]].\n` : ''}
${forms ? `## Other forms\n${forms}\n` : ''}
${p.use ? `## When to use\n${p.use}\n` : ''}
${p.avoid ? `## Avoid\n${p.avoid}\n` : ''}
${p.dialectNote ? `## Dialect note\n${p.dialectNote}\n\nSee [[Iraqi vs other dialects]].` : ''}`);
  }

  put(`Units/${unitName}.md`, `${fm({ type: 'unit', order: u.order })}
# Unit ${u.order}: ${u.title}

${u.summary}

## Lessons
${lessonNames.map((n) => `- [[${n}]]`).join('\n')}

## Phrases (${phrases.length})
${phrases.map((p) => `- [[${p.id}]] ${p.arabizi}: ${p.en}`).join('\n')}`);
}

for (const [t, ids] of allTags) put(`Tags/${tagNote(t)}.md`, `${fm({ type: 'tag' })}\n# ${t}\n\n${ids.map((id) => `- [[${id}]]`).join('\n')}`);
for (const r of ['informal', 'formal']) put(`Concepts/Register ${r}.md`, `# ${r[0].toUpperCase() + r.slice(1)} register\n\nPhrases marked ${r} show a small label in lessons and the phrasebook. Field \`register\` in phrases.json.`);

put('Concepts/Needs a native speaker.md', `${fm({ type: 'concept' })}
# Needs a native speaker

Phrases with \`check: true\`. They show a "check with a native speaker" label in the app, and the printable list lives at /check/.

${checks.map((p) => `- [[${p.id}]] ${p.ar} *${p.arabizi}*: ${p.checkNote}`).join('\n')}`);

put('Concepts/Iraqi vs other dialects.md', `# Iraqi vs other dialects

Every phrase with a dialect note, so the contrasts with MSA, Gulf, Saudi and Levantine sit in one place.

${[...notes.keys()].filter((k) => k.startsWith('Phrases/')).map((k) => k.slice(8, -3)).filter((id) => notes.get(`Phrases/${id}.md`).includes('## Dialect note')).map((id) => `- [[${id}]]`).join('\n')}

Key Iraqi markers in unit 1: aku / maku ([[Tag aku-maku]]), ani for I, ee for yes, wiyya for with, hwaya for a lot, kullish for very, the -ich ending (چ) to a woman.`);

const STEPS = {
  teach: 'Shows a new phrase three ways, with literal meaning, forms, when to use it and the dialect note.',
  choose: 'Pick the meaning. `show` picks what is shown: ar, arabizi or en (then the options are phrases).',
  match: 'Tap pairs: Arabic on the left, English on the right. 3 to 5 phrases.',
  build: 'Tap word tiles into order. Arabic and Arabizi words must line up one to one; `extra` adds wrong tiles.',
  type: 'Type the phrase from English, in Arabizi or Arabic. Marked by [[Answer marking]].',
  listen: 'Hear it and pick the meaning. Hidden until the phrase has an audio file.',
  pattern: 'A short rule, shown once three examples have been seen.',
  dialogue: 'A short conversation using only phrases already taught.',
};
for (const [t, d] of Object.entries(STEPS)) put(`Concepts/Step ${t}.md`, `${fm({ type: 'step' })}\n# Step: ${t}\n\n${d}\n\nRendered by [[runner.ts]]. Validated by [[check-content.mjs]]. Part of [[Teaching approach]].`);

const CODE = {
  'runner.ts': ['src/scripts/runner.ts', 'Runs lessons and reviews in the browser: renders each step, marks answers, re-queues mistakes, updates spaced review on finish.', ['Answer marking', 'Spaced review', 'store.ts', 'Teaching approach']],
  'match.ts': ['src/lib/match.ts', 'Marks typed answers with no AI: normalises Arabizi and Arabic, with a "near" level for 3/7/9/6 typed as plain letters.', ['Answer marking']],
  'srs.ts': ['src/lib/srs.ts', 'Leitner boxes: 0, 1, 2, 4, 8, 16, 32 days. Keeps every answer so a learned model can replace it.', ['Spaced review']],
  'store.ts': ['src/lib/store.ts', 'Progress and settings in localStorage. Backup and restore in Settings.', ['Spaced review']],
  'content.ts': ['src/lib/content.ts', 'Loads content/ at build time for the pages.', ['check-content.mjs']],
  'check-content.mjs': ['scripts/check-content.mjs', 'Fails the build on badly shaped content: unknown ids, missing fields, testing before teaching, lessons over 10 minutes.', ['Teaching approach']],
  'check-style.mjs': ['scripts/check-style.mjs', 'Fails the build on raw colours, sizes, fonts, durations, shadows, gradients outside tokens.css.', ['Design tokens']],
  'sw.js.ts': ['src/pages/sw.js.ts', 'Generates the offline service worker with every page listed.', []],
};
for (const [n, [file, d, links]] of Object.entries(CODE)) put(`Code/${n}.md`, `${fm({ type: 'code', file })}\n# ${n}\n\n\`${file}\`\n\n${d}\n\n${links.map((l) => `- [[${l}]]`).join('\n')}`);

put('Concepts/Answer marking.md', `# Answer marking\n\nIn [[match.ts]]. Right after normalising case, punctuation, spaces, 5/kh, 8/gh, 2/hamza, ee/i, oo/u/o, ei/ey/ai/ay, doubled letters and a final h. Near (counted right, with a spelling note) if 3, 7, 9, 6 were typed as plain letters. Arabic ignores harakat, tatweel and alif/ta marbuta/ya variants, and accepts ج for چ and ك for گ.\n\nTested in tests/match.test.ts and tests/content.test.ts.`);
put('Concepts/Spaced review.md', `# Spaced review\n\nIn [[srs.ts]]. Right: up a box. Wrong: back to box 0. Daily review at /review/ takes up to 15 due phrases, mixing [[Step choose]] and, from box 2, [[Step type]]. Based on Leitner, which Duolingo's half-life regression generalises.`);
put('Concepts/Teaching approach.md', `# Teaching approach\n\n- Whole phrases first, then a [[Step pattern]].\n- Recognise ([[Step choose]], [[Step match]]) before producing ([[Step build]], [[Step type]]).\n- A [[Step dialogue]] per lesson.\n- Arabizi as scaffolding that can fade (Settings).\n- Nothing is tested before it is taught: enforced by [[check-content.mjs]].\n\nSee docs/proposal.md for sources.`);
put('Concepts/Design tokens.md', `# Design tokens\n\nAll colours, sizes, fonts and timings live in src/styles/tokens.css, copied from the CS revision site's notebook look. [[check-style.mjs]] enforces it.`);

put('Home.md', `# Istikan

Generated map of the app. Open the graph view to see the connections.

## Content
${unitLinks.map((n) => `- [[${n}]]`).join('\n')}
- [[Iraqi vs other dialects]]
- [[Needs a native speaker]] (${checks.length} phrases)

## How it teaches
- [[Teaching approach]]
- [[Spaced review]]
- [[Answer marking]]

## Code
${Object.keys(CODE).map((n) => `- [[${n}]]`).join('\n')}
- [[Design tokens]]`);

// Write: replace generated folders, keep the user's own .obsidian settings and any notes in Mine/.
for (const dir of ['Units', 'Lessons', 'Phrases', 'Tags', 'Concepts', 'Code']) fs.rmSync(path.join(OUT, dir), { recursive: true, force: true });
for (const [rel, body] of notes) {
  fs.mkdirSync(path.dirname(path.join(OUT, rel)), { recursive: true });
  fs.writeFileSync(path.join(OUT, rel), body);
}
fs.mkdirSync(path.join(OUT, 'Mine'), { recursive: true });
if (!fs.existsSync(path.join(OUT, 'Mine', 'README.md'))) fs.writeFileSync(path.join(OUT, 'Mine', 'README.md'), '# Your notes\n\nNotes here are never overwritten by the generator.\n');
console.log(`Vault written: ${notes.size} notes in ${OUT}/.`);
