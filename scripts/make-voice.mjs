// Makes stand-in recordings with ElevenLabs for phrases that have no real one yet.
//   npm run voice -- iraqi-baghdadi            every missing clip, in the default voice
//   npm run voice -- iraqi-baghdadi --voice <id> --only shlonak,chay --out <folder>   to try a voice first
// Needs ELEVENLABS_API_KEY in the environment (or the repo secret, through Actions > Computer voice).
// Clips go to content/<dialect>/audio/computer/<phrase id>.mp3. A real recording of the same phrase always wins (content.ts).
// If the voice says a phrase wrongly, put a spelling it gets right in content/<dialect>/audio/computer/say.json
// ({ "phrase-id": "..." }), delete the clip and run again: only missing clips are made.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

// Voices from the ElevenLabs library. Iraqi is Ahmed Muhammed (Calm, Friendly). Saudi has none chosen yet: pass --voice.
const VOICES = { 'iraqi-baghdadi': 'KvjjUiySdVuOZkGn7UQF', 'saudi-najdi': '' };
const { values: opt, positionals } = parseArgs({ allowPositionals: true, options: { voice: { type: 'string' }, model: { type: 'string' }, only: { type: 'string' }, out: { type: 'string' } } });
const dialect = positionals[0] ?? 'iraqi-baghdadi';
const key = process.env.ELEVENLABS_API_KEY;
const fail = (m) => { console.error(m); process.exit(1); };
if (!(dialect in VOICES)) fail(`Unknown dialect "${dialect}".`);
if (!key) fail('ELEVENLABS_API_KEY is not set.');
const voice = opt.voice || VOICES[dialect];
if (!voice) fail(`No voice chosen for ${dialect} yet. Pass --voice <ElevenLabs voice id>.`);
const model = opt.model || 'eleven_v4';

const root = path.join('content', dialect);
const computer = path.join(root, 'audio', 'computer');
const out = opt.out ?? computer;
fs.mkdirSync(out, { recursive: true });
const sayFile = path.join(computer, 'say.json');
const say = fs.existsSync(sayFile) ? JSON.parse(fs.readFileSync(sayFile, 'utf8')) : {};
const has = (dir) => new Set(fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.(m4a|mp3|ogg|opus|wav|webm)$/i.test(f)).map((f) => path.parse(f).name) : []);
const units = JSON.parse(fs.readFileSync(path.join(root, 'dialect.json'), 'utf8')).units;
const all = units.flatMap((u) => JSON.parse(fs.readFileSync(path.join(root, 'units', u, 'phrases.json'), 'utf8')));
const only = opt.only?.split(',');
for (const id of only ?? []) if (!all.some((p) => p.id === id)) fail(`No phrase "${id}" in ${dialect}.`);
const real = opt.out ? new Set() : has(path.join(root, 'audio')), made = has(out);
const todo = all.filter((p) => (!only || only.includes(p.id)) && !p.audio && !real.has(p.id) && !made.has(p.id));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function clip(text) {
  for (let tries = 1; ; tries++) {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_64`, {
      method: 'POST', headers: { 'xi-api-key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, model_id: model, ...(model === 'eleven_multilingual_v2' ? {} : { language_code: 'ar' }) }),
    });
    if (r.ok) {
      const b = Buffer.from(await r.arrayBuffer());
      if (b.length < 1000) throw new Error('the clip came back empty');
      return b;
    }
    const d = (await r.json().catch(() => null))?.detail;
    const why = `${r.status} ${d?.status ?? d?.code ?? ''} ${d?.message ?? ''}`.trim();
    // The key, the plan or the voice is the problem: every other phrase would fail the same way.
    if ([401, 402, 403, 404].includes(r.status)) fail(`ElevenLabs refused: ${why}`);
    if (tries === 4 || (r.status !== 429 && r.status < 500)) throw new Error(why);
    await wait(3000 * tries);
  }
}

console.log(`${todo.length} clips to make, voice ${voice}, model ${model}, ${todo.reduce((n, p) => n + (say[p.id] ?? p.ar).length, 0)} characters.`);
const failed = [];
const queue = [...todo];
// Three at a time; a 429 for too many at once is retried in clip().
await Promise.all([1, 2, 3].map(async () => { for (let p; (p = queue.shift());) {
  try { fs.writeFileSync(path.join(out, `${p.id}.mp3`), await clip(say[p.id] ?? p.ar)); }
  catch (e) { failed.push(p.id); console.error(`${p.id}: ${e.message}`); }
} }));
console.log(`Made ${todo.length - failed.length}, failed ${failed.length}.`);
if (failed.length) process.exitCode = 1;
