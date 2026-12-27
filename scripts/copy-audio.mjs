// Copies recordings from content/<dialect>/audio/ into public/audio/ so the site serves them at /audio/<file>.
import fs from 'node:fs';
import path from 'node:path';
const out = 'public/audio';
fs.rmSync(out, { recursive: true, force: true });
let n = 0;
for (const d of fs.readdirSync('content')) for (const sub of ['', 'computer']) {
  const dir = path.join('content', d, 'audio', sub);
  if (!fs.existsSync(dir)) continue;
  for (const f of fs.readdirSync(dir)) {
    if (!/\.(m4a|mp3|ogg|opus|wav|webm)$/i.test(f)) continue;
    fs.mkdirSync(path.join(out, sub), { recursive: true });
    fs.copyFileSync(path.join(dir, f), path.join(out, sub, f));
    n++;
  }
}
console.log(`Audio copied: ${n} file${n === 1 ? '' : 's'}.`);
