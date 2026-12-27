// The picture offered at the end of a lesson: one phrase just learned, in the notebook's own colours and fonts.
// Drawn on this device; nothing is uploaded.
import type { Phrase } from '../lib/types';
import { count } from '../lib/count';

export type ShareInfo = { phrase: Phrase; course: string; dialect: string };
const W = 1080, H = 1350, M = 96;

/** Resolves a colour token to a plain colour: custom properties come back unresolved (light-dark, color-mix). */
function colour(token: string) {
  const el = document.createElement('i');
  el.style.color = `var(${token})`;
  document.body.append(el);
  const c = getComputedStyle(el).color;
  el.remove();
  return c;
}
const family = (token: string) => getComputedStyle(document.documentElement).getPropertyValue(token).trim();

async function draw({ phrase, course }: ShareInfo): Promise<Blob | null> {
  const display = family('--display'), arabic = family('--arabic'), sans = family('--font');
  const px = (n: number) => `${n}px`;
  await Promise.all([document.fonts.load(`600 ${px(80)} ${display}`), document.fonts.load(`italic 500 ${px(80)} ${display}`), document.fonts.load(`500 ${px(160)} ${arabic}`, phrase.ar), document.fonts.load(`400 ${px(40)} ${sans}`)]);
  const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const g = c.getContext('2d');
  if (!g) return null;
  const ink = colour('--ink'), muted = colour('--muted'), accent = colour('--accent');
  g.fillStyle = colour('--paper'); g.fillRect(0, 0, W, H);
  /** Biggest size that fits the width, on one line. */
  const fit = (text: string, size: number, style: string, fam: string) => {
    let s = size;
    do { g.font = `${style} ${px(s)} ${fam}`; s -= 4; } while (g.measureText(text).width > W - 2 * M && s > 28);
  };
  const rule = (y: number) => { g.fillStyle = colour('--line'); g.fillRect(M, y, W - 2 * M, 2); };

  g.fillStyle = muted; g.font = `400 ${px(40)} ${sans}`; g.fillText('Today I learned', M, 170);
  g.fillStyle = accent; g.font = `italic 500 ${px(76)} ${display}`; g.fillText(course, M, 262);
  rule(330);
  g.textAlign = 'center';
  g.direction = 'rtl'; g.fillStyle = ink; fit(phrase.ar, 210, '500', arabic); g.fillText(phrase.ar, W / 2, 660);
  g.direction = 'ltr'; fit(phrase.arabizi, 96, '600', display); g.fillText(phrase.arabizi, W / 2, 860);
  g.fillStyle = muted; fit(phrase.en, 48, '400', sans); g.fillText(phrase.en, W / 2, 950);
  g.textAlign = 'left';
  rule(1130);
  g.fillStyle = ink; g.font = `600 ${px(64)} ${display}`; g.fillText('Isti', M, 1240);
  const w = g.measureText('Isti').width;
  g.fillStyle = accent; g.font = `italic 500 ${px(64)} ${display}`; g.fillText('kan', M + w, 1240);
  g.fillStyle = muted; g.font = `400 ${px(32)} ${sans}`; g.textAlign = 'right'; g.fillText(location.host, W - M, 1236);
  return new Promise((r) => c.toBlob(r, 'image/png'));
}

/** A share button, or a save button where the browser can't share files. The picture is drawn ahead of the tap,
 *  because browsers only open the share sheet straight after one. */
export function shareButton(info: ShareInfo): HTMLElement {
  const box = document.createElement('div');
  box.className = 'stack';
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn btn--quiet'; b.textContent = 'Share this phrase'; b.disabled = true;
  const msg = document.createElement('p');
  msg.className = 'muted small'; msg.setAttribute('role', 'status');
  box.append(b);
  const url = `${location.origin}/start/${info.dialect}/`;
  const text = `${info.phrase.arabizi} = ${info.phrase.en}. I'm learning ${info.course}: ${url}`;
  draw(info).then((blob) => {
    if (!blob) return box.remove();
    const file = new File([blob], 'istikan.png', { type: 'image/png' });
    const canShare = !!navigator.canShare?.({ files: [file] });
    if (!canShare) b.textContent = 'Save as a picture';
    b.disabled = false;
    b.addEventListener('click', async () => {
      if (canShare) {
        try { await navigator.share({ files: [file], text }); count('shared', { dialect: info.dialect }); } catch { /* closed the share sheet */ }
        return;
      }
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'istikan.png' });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      count('shared', { dialect: info.dialect });
      msg.textContent = 'Picture saved.'; box.append(msg);
    });
  }).catch(() => box.remove());
  return box;
}
