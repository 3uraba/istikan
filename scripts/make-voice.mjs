// Makes stand-in recordings with Azure Speech for phrases that have no real one yet.
// Run it from GitHub: Actions > Computer voice (.github/workflows/voice.yml). The key is the repo secret AZURE_SPEECH_KEY.
// Clips go to content/<dialect>/audio/computer/<phrase id>.mp3. A real recording of the same phrase always wins (content.ts).
// If the voice says a phrase wrongly, put a spelling it gets right in content/<dialect>/audio/computer/say.json
// ({ "phrase-id": "..." }), delete the clip and run again: only missing clips are made.
import fs from 'node:fs';
import path from 'node:path';

const VOICES = { 'iraqi-baghdadi': ['ar-IQ', 'ar-IQ-BasselNeural', 'ar-IQ-RanaNeural'], 'saudi-najdi': ['ar-SA', 'ar-SA-HamedNeural', 'ar-SA-ZariyahNeural'] };
const dialect = process.argv[2] ?? 'iraqi-baghdadi';
const which = process.argv[3] === 'female' ? 2 : 1;
const key = process.env.AZURE_SPEECH_KEY;
const region = process.env.AZURE_SPEECH_REGION || 'uksouth';
const endpoint = process.env.AZURE_SPEECH_ENDPOINT || `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`;
const gap = Number(process.env.VOICE_GAP_MS ?? 3200); // the free tier allows 20 requests a minute
const fail = (m) => { console.error(m); process.exit(1); };
if (!VOICES[dialect]) fail(`Unknown dialect "${dialect}".`);
if (!key) fail('AZURE_SPEECH_KEY is not set. Add it in the repo: Settings > Secrets and variables > Actions.');

const [lang, voice] = [VOICES[dialect][0], VOICES[dialect][which]];
const root = path.join('content', dialect);
const out = path.join(root, 'audio', 'computer');
fs.mkdirSync(out, { recursive: true });
const sayFile = path.join(out, 'say.json');
const say = fs.existsSync(sayFile) ? JSON.parse(fs.readFileSync(sayFile, 'utf8')) : {};
const has = (dir) => new Set(fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /\.(m4a|mp3|ogg|opus|wav|webm)$/i.test(f)).map((f) => path.parse(f).name) : []);
const real = has(path.join(root, 'audio')), made = has(out);
const units = JSON.parse(fs.readFileSync(path.join(root, 'dialect.json'), 'utf8')).units;
const todo = units.flatMap((u) => JSON.parse(fs.readFileSync(path.join(root, 'units', u, 'phrases.json'), 'utf8'))).filter((p) => !p.audio && !real.has(p.id) && !made.has(p.id));
const xml = (s) => s.replace(/[<>&'"]/g, (c) => `&#${c.charCodeAt(0)};`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function clip(text) {
  const body = `<speak version='1.0' xml:lang='${lang}'><voice name='${voice}'><prosody rate='-10%'>${xml(text)}</prosody></voice></speak>`;
  for (let tries = 1; ; tries++) {
    const r = await fetch(endpoint, { method: 'POST', headers: { 'Ocp-Apim-Subscription-Key': key, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3', 'User-Agent': 'istikan' }, body });
    if (r.ok) {
      const b = Buffer.from(await r.arrayBuffer());
      if (b.length < 1000) throw new Error('the clip came back empty');
      return b;
    }
    if (r.status === 401 || r.status === 403) fail(`Azure refused the key (${r.status}). Check the key, and that the region "${region}" is the one your Speech resource is in.`);
    if (tries === 4 || (r.status !== 429 && r.status < 500)) throw new Error(`Azure answered ${r.status}`);
    await wait(gap * 5 * tries);
  }
}

console.log(`${todo.length} clips to make with ${voice}.`);
const failed = [];
for (const [i, p] of todo.entries()) {
  if (i) await wait(gap);
  try { fs.writeFileSync(path.join(out, `${p.id}.mp3`), await clip(say[p.id] ?? p.ar)); }
  catch (e) { failed.push(p.id); console.error(`${p.id}: ${e.message}`); }
}
console.log(`Made ${todo.length - failed.length}, failed ${failed.length}.`);
if (failed.length) process.exitCode = 1;
