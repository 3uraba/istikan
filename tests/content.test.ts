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
      for (const k of [normArabizi(p.arabizi), 'loose:' + looseArabizi(p.arabizi), 'ar:' + normArabic(p.ar)]) {
        expect(seen.get(k), `${p.id} collides with ${seen.get(k)}`).toBeUndefined();
        seen.set(k, p.id);
      }
    }
  });
});
