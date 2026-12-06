import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { checkArabizi, checkArabic, normArabizi, normArabic, looseArabizi } from '../src/lib/match';

const root = 'content/iraqi-baghdadi/units';
const phrases = fs.readdirSync(root).flatMap((u) => JSON.parse(fs.readFileSync(`${root}/${u}/phrases.json`, 'utf8')));

describe('every phrase against the marker', () => {
  it('every phrase accepts its own Arabizi, listed spellings and Arabic', () => {
    for (const p of phrases) {
      for (const a of [p.arabizi, ...p.arabiziAlt]) expect(checkArabizi(a, p).result, `${p.id}: ${a}`).toBe('right');
      expect(checkArabic(p.ar, p.ar).result).toBe('right');
    }
  });
  it('no two phrases look the same to the marker', () => {
    const seen = new Map<string, string>();
    for (const p of phrases) {
      const loose = looseArabizi(p.arabizi);
      // checkArabizi ignores skeletons under 2 letters (3ammi and ummi are both "m"), so they can't collide.
      for (const k of [normArabizi(p.arabizi), ...(loose.length >= 2 ? ['loose:' + loose] : []), 'ar:' + normArabic(p.ar)]) {
        expect(seen.get(k), `${p.id} collides with ${seen.get(k)}`).toBeUndefined();
        seen.set(k, p.id);
      }
    }
  });
});
