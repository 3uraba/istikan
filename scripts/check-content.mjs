// Rejects badly shaped lesson content. Runs before every build, so a broken JSON edit never ships.
// Usage: node scripts/check-content.mjs
import fs from 'node:fs';
import path from 'node:path';

const ROOT = 'content';
const errors = [];
const err = (file, msg) => errors.push(`${file}: ${msg}`);
const read = (file) => {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { err(file, `not valid JSON (${e.message})`); return null; }
};
const ARABIC = /[؀-ۿ]/;
const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const words = (s) => s.replace(/[؟?،,.!]/g, '').trim().split(/\s+/);

const PHRASE_KEYS = ['id', 'ar', 'arabizi', 'arabiziAlt', 'en', 'literal', 'addressee', 'speaker', 'register', 'forms', 'use', 'avoid', 'dialectNote', 'check', 'checkNote', 'audio', 'tags'];
const STEP_TYPES = { teach: 15, choose: 15, match: 35, build: 30, type: 30, listen: 15, pattern: 20, dialogue: 0, sentence: 0, reply: 0 };
const MAX_SECONDS = 10 * 60;

// Progress is one record shared by every dialect, so ids must never repeat across them (nor across units).
const allIds = new Map();
const lessonIds = new Map();
const unitIds = new Map();
for (const dialect of fs.readdirSync(ROOT)) {
  const ddir = path.join(ROOT, dialect);
  if (!fs.statSync(ddir).isDirectory()) continue;
  const dfile = path.join(ddir, 'dialect.json');
  const d = read(dfile);
  if (!d) continue;
  if (d.id !== dialect) err(dfile, `id "${d.id}" should match folder "${dialect}"`);
  const audioDir = path.join(ddir, 'audio');
  const prior = new Map(); // phrases from earlier units: already taught, so later lessons may reuse them

  for (const unitId of d.units ?? []) {
    const udir = path.join(ddir, 'units', unitId);
    const ufile = path.join(udir, 'unit.json');
    if (!fs.existsSync(ufile)) { err(dfile, `unit "${unitId}" has no unit.json`); continue; }
    const u = read(ufile);
    if (!u) continue;
    if (u.id !== unitId) err(ufile, `id should be "${unitId}"`);
    if (unitIds.has(unitId)) err(ufile, `unit id "${unitId}" is also used in ${unitIds.get(unitId)}`);
    unitIds.set(unitId, dialect);
    for (const k of ['title', 'summary']) if (typeof u[k] !== 'string' || !u[k]) err(ufile, `missing ${k}`);
    if (!Array.isArray(u.canDo) || u.canDo.length < 2 || u.canDo.some((c) => typeof c !== 'string' || !c)) err(ufile, 'canDo needs 2 or more "you can..." lines');

    const pfile = path.join(udir, 'phrases.json');
    const phrases = read(pfile) ?? [];
    const bank = new Map();
    phrases.forEach((p, i) => {
      const where = `${pfile} [${i}] ${p.id ?? ''}`;
      for (const k of Object.keys(p)) if (!PHRASE_KEYS.includes(k)) err(where, `unknown field "${k}" (typo?)`);
      if (!ID.test(p.id ?? '')) err(where, 'id must be lower-case-with-hyphens');
      if (allIds.has(p.id)) err(where, `duplicate id, also in ${allIds.get(p.id)}`);
      allIds.set(p.id, unitId); bank.set(p.id, p);
      for (const k of ['ar', 'arabizi', 'en']) if (typeof p[k] !== 'string' || !p[k].trim()) err(where, `missing ${k}`);
      if (p.ar && !ARABIC.test(p.ar)) err(where, 'ar has no Arabic letters');
      if (p.arabizi && ARABIC.test(p.arabizi)) err(where, 'arabizi contains Arabic letters');
      if (p.en && ARABIC.test(p.en)) err(where, 'en contains Arabic letters');
      if (!Array.isArray(p.arabiziAlt)) err(where, 'arabiziAlt must be a list (can be empty)');
      if (![null, 'm', 'f', 'pl'].includes(p.addressee)) err(where, 'addressee must be null, m, f or pl');
      if (![null, 'm', 'f'].includes(p.speaker)) err(where, 'speaker must be null, m or f');
      if (!['informal', 'neutral', 'formal'].includes(p.register)) err(where, 'register must be informal, neutral or formal');
      if (typeof p.check !== 'boolean') err(where, 'check must be true or false');
      if (p.check && !p.checkNote) err(where, 'check is true but checkNote is empty: say what is in doubt');
      if (p.audio !== null && p.audio !== undefined) {
        if (typeof p.audio !== 'string') err(where, 'audio must be null or a file name');
        else if (!fs.existsSync(path.join(audioDir, p.audio))) err(where, `audio file ${p.audio} not found in ${audioDir}`);
      }
      for (const [k, f] of Object.entries(p.forms ?? {})) {
        if (!['m', 'f', 'pl'].includes(k)) err(where, `forms key "${k}" must be m, f or pl`);
        if (!f?.ar || !ARABIC.test(f.ar) || !f?.arabizi) err(where, `forms.${k} needs ar and arabizi`);
      }
      if (!Array.isArray(p.tags)) err(where, 'tags must be a list');
    });

    const taught = new Set(prior.keys());
    const has = (id) => bank.has(id) || prior.has(id);
    const get = (id) => bank.get(id) ?? prior.get(id);
    const lessonFiles = new Set(fs.existsSync(path.join(udir, 'lessons')) ? fs.readdirSync(path.join(udir, 'lessons')) : []);
    for (const lessonId of u.lessons ?? []) {
      const lfile = path.join(udir, 'lessons', `${lessonId}.json`);
      lessonFiles.delete(`${lessonId}.json`);
      if (!fs.existsSync(lfile)) { err(ufile, `lesson "${lessonId}" not found`); continue; }
      const l = read(lfile);
      if (!l) continue;
      if (l.id !== lessonId) err(lfile, `id should be "${lessonId}"`);
      if (lessonIds.has(lessonId)) err(lfile, `lesson id "${lessonId}" is also used in unit ${lessonIds.get(lessonId)}`);
      lessonIds.set(lessonId, unitId);
      if (!l.title) err(lfile, 'missing title');
      if (typeof l.minutes !== 'number' || l.minutes < 3 || l.minutes > 10) err(lfile, 'minutes must be 3 to 10');
      const need = (id, ctx) => { if (!has(id)) err(lfile, `${ctx}: unknown phrase "${id}"`); };
      for (const id of l.teaches ?? []) {
        need(id, 'teaches');
        if (taught.has(id)) err(lfile, `"${id}" is already taught in an earlier lesson`);
      }
      const known = new Set([...taught, ...(l.teaches ?? [])]);
      const seen = new Set(taught);
      const usable = (id, ctx) => {
        need(id, ctx);
        if (has(id) && !known.has(id)) err(lfile, `${ctx}: "${id}" is tested but never taught in this unit`);
        else if (has(id) && !seen.has(id)) err(lfile, `${ctx}: "${id}" is tested before its teach step`);
      };
      let seconds = 0;
      (l.steps ?? []).forEach((s, i) => {
        const ctx = `step ${i + 1} (${s.type})`;
        if (!(s.type in STEP_TYPES)) { err(lfile, `${ctx}: unknown step type`); return; }
        seconds += STEP_TYPES[s.type];
        if (s.type === 'teach') { need(s.phrase, ctx); seen.add(s.phrase); if (!(l.teaches ?? []).includes(s.phrase)) err(lfile, `${ctx}: "${s.phrase}" is taught but not listed in teaches`); }
        if (['choose', 'build', 'type', 'listen'].includes(s.type)) usable(s.phrase, ctx);
        if (s.type === 'choose' && !['ar', 'arabizi', 'en'].includes(s.show ?? 'ar')) err(lfile, `${ctx}: show must be ar, arabizi or en`);
        if (s.type === 'type' && !['arabizi', 'ar'].includes(s.answerIn)) err(lfile, `${ctx}: answerIn must be arabizi or ar`);
        if (s.type === 'match') {
          if (!Array.isArray(s.phrases) || s.phrases.length < 3 || s.phrases.length > 5) err(lfile, `${ctx}: match needs 3 to 5 phrases`);
          else { if (new Set(s.phrases).size !== s.phrases.length) err(lfile, `${ctx}: repeated phrase`); s.phrases.forEach((id) => usable(id, ctx)); }
        }
        if (s.type === 'pattern') { if (!s.text) err(lfile, `${ctx}: missing text`); (s.phrases ?? []).forEach((id) => usable(id, ctx)); }
        if (s.type === 'dialogue') {
          if (!Array.isArray(s.lines) || s.lines.length < 2) err(lfile, `${ctx}: dialogue needs at least 2 lines`);
          else s.lines.forEach((ln) => { if (!ln.who) err(lfile, `${ctx}: line without who`); usable(ln.phrase, ctx); seconds += 8; });
        }
        if (s.type === 'sentence') {
          if (!Array.isArray(s.phrases) || s.phrases.length < 2 || s.phrases.length > 4) err(lfile, `${ctx}: sentence needs 2 to 4 phrases`);
          else s.phrases.forEach((id) => {
            usable(id, ctx);
            if (!has(id)) return;
            const p = get(id);
            seconds += 6 * words(p.ar).length;
            if (words(p.ar).length !== words(p.arabizi).length) err(lfile, `${ctx}: "${id}" has ${words(p.ar).length} Arabic words but ${words(p.arabizi).length} Arabizi words; tiles need them to line up`);
          });
          (s.extra ?? []).forEach((t) => { if (!t.ar || !ARABIC.test(t.ar) || !t.arabizi) err(lfile, `${ctx}: extra tile needs ar and arabizi`); });
        }
        if (s.type === 'reply') {
          if (!Array.isArray(s.lines) || s.lines.length < 3) err(lfile, `${ctx}: reply needs at least 3 lines`);
          else {
            if (s.lines.filter((ln) => ln.you).length < 2) err(lfile, `${ctx}: reply needs at least 2 lines marked you`);
            s.lines.forEach((ln) => { if (!ln.who) err(lfile, `${ctx}: line without who`); usable(ln.phrase, ctx); seconds += ln.you ? STEP_TYPES.type : 8; });
          }
        }
        if (s.type === 'build' && has(s.phrase)) {
          const p = get(s.phrase);
          const a = words(p.ar), z = words(p.arabizi);
          if (a.length < 2) err(lfile, `${ctx}: "${s.phrase}" is one word, nothing to build`);
          if (a.length !== z.length) err(lfile, `${ctx}: "${s.phrase}" has ${a.length} Arabic words but ${z.length} Arabizi words; tiles need them to line up`);
          (s.extra ?? []).forEach((t) => { if (!t.ar || !ARABIC.test(t.ar) || !t.arabizi) err(lfile, `${ctx}: extra tile needs ar and arabizi`); });
        }
      });
      for (const id of l.teaches ?? []) if (!seen.has(id) || ![...(l.steps ?? [])].some((s) => s.type === 'teach' && s.phrase === id)) err(lfile, `"${id}" is in teaches but has no teach step`);
      const practised = new Set((l.steps ?? []).flatMap((s) => ['choose', 'build', 'type', 'match', 'sentence'].includes(s.type) ? (s.phrases ?? [s.phrase]) : s.type === 'reply' ? s.lines.filter((ln) => ln.you).map((ln) => ln.phrase) : []));
      for (const id of l.teaches ?? []) if (!practised.has(id)) err(lfile, `"${id}" is taught but never practised (choose, match, build or type) in this lesson`);
      (l.steps ?? []).forEach((s, i) => { if (s.type === 'build' && has(s.phrase) && words(get(s.phrase).ar).length + (s.extra ?? []).length < 3) err(lfile, `step ${i + 1} (build): fewer than 3 tiles tests nothing; add an extra tile`); });
      if (seconds > MAX_SECONDS) err(lfile, `estimated ${Math.round(seconds / 60)} minutes, over the 10 minute limit`);
      (l.teaches ?? []).forEach((id) => taught.add(id));
    }
    for (const f of lessonFiles) err(path.join(udir, 'lessons', f), 'not listed in unit.json lessons');
    for (const id of bank.keys()) if (!taught.has(id)) err(pfile, `"${id}" is never taught in any lesson`);
    for (const [id, ph] of bank) prior.set(id, ph);
  }
  // Recordings are matched to phrases by file name (src/lib/content.ts), so a name that matches nothing would be silently unused.
  for (const dir of [audioDir, path.join(audioDir, 'computer')]) if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) {
    if (f.startsWith('.') || f === 'computer' || f === 'say.json') continue;
    if (!prior.has(path.parse(f).name) && ![...prior.values()].some((p) => p.audio === f)) err(path.join(dir, f), 'no phrase has this id; rename it to <phrase id>.m4a (see /record/)');
  }
}

if (errors.length) {
  console.error(`\nContent check failed (${errors.length}):\n\n${errors.join('\n')}\n`);
  process.exit(1);
}
console.log('Content check passed.');
