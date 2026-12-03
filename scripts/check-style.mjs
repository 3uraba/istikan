// Fails the build when a component, page, layout or script bypasses the tokens.
// Raw colours, font names, raw font sizes, durations and easings belong in src/styles/tokens.css only.
import fs from 'node:fs';
import path from 'node:path';

const ROOTS = ['src/components', 'src/layouts', 'src/pages', 'src/scripts', 'src/styles/base.css', 'src/styles/app.css'];
const RULES = [
  [/(:|\s|')#[0-9a-fA-F]{3,8}\b/, 'raw hex colour (use a colour token)'],
  [/\brgba?\(|\bhsla?\(|\boklch\(/, 'raw colour function (use a colour token)'],
  [/font-family\s*:(?!\s*var\(--(font|display|mono|arabic)\))/, 'font-family (use a font token)'],
  [/font-size\s*:\s*[\d.]+(px|rem|em|pt)/, 'raw font-size (use a --t-* token)'],
  [/(transition|animation)[^;{]*?\b\d+(\.\d+)?m?s\b/, 'raw duration (use a --d-* token)'],
  [/cubic-bezier\(/, 'raw easing (use var(--ease))'],
  [/(?<![\w-])\d*\.?\d+(px|rem)\b/, 'raw size in px or rem (use a size token)'],
  [/(?<![\w-])\d*\.?\d+em\b/, 'raw size in em (use a token)'],
  [/(line-height|letter-spacing|font-weight)\s*:\s*-?[\d.]+\s*[;}]/, 'raw line-height, letter-spacing or weight (use a token)'],
  [/box-shadow\s*:(?!\s*none)/, 'shadow (the look has none)'],
  [/gradient\(/, 'gradient (the look has none)'],
  [/@keyframes(?!\s+(rise|shake|settle|heron-[a-z]+)\b)/, 'new keyframes (only rise, shake, settle, and heron-* for the heron)'],
  [/(transition|animation)(-property)?\s*:[^;]*\b(width|height|top|left|margin|padding|background|color)\b/, 'animates layout or colour (only transform and opacity)'],
];

const files = [];
const walk = (p) => {
  const st = fs.statSync(p);
  if (st.isDirectory()) fs.readdirSync(p).forEach((f) => walk(path.join(p, f)));
  else if (/\.(astro|css|ts)$/.test(p)) files.push(p);
};
ROOTS.filter(fs.existsSync).forEach(walk);

const problems = [];
for (const file of files) {
  fs.readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    if (line.includes('check-style-ignore')) return;
    for (const [re, msg] of RULES) if (re.test(line)) problems.push(`${file}:${i + 1}  ${msg}\n    ${line.trim()}`);
  });
}
if (problems.length) {
  console.error(`\nStyle check failed (${problems.length}):\n\n${problems.join('\n')}\n\nFix these or add the value to src/styles/tokens.css.\n`);
  process.exit(1);
}
console.log(`Style check passed (${files.length} files).`);
