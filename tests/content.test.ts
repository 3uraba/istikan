import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { checkArabizi, checkArabic, normArabizi, normArabic, looseArabizi } from '../src/lib/match';

const dir = 'content/iraqi-baghdadi/units/01-greetings/phrases.json';
const phrases = JSON.parse(fs.readFileSync(dir, 'utf8'));

describe('unit 1 phrases against the marker', () => {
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
