import { describe, it, expect } from 'vitest';
import { FIRST } from '../src/lib/first';
import { units, DIALECT_IDS } from '../src/lib/content';
import { isNextDay } from '../src/lib/count';

describe('the first minute', () => {
  it.each(DIALECT_IDS)('%s uses first-unit phrases that are not in doubt, and teaches each before asking', (d) => {
    const bank = new Map(units.find((u) => u.dialect === d)!.phrases.map((p) => [p.id, p]));
    const taught = new Set<string>();
    for (const s of FIRST[d].steps) {
      const ids = 'phrase' in s ? [s.phrase] : 'phrases' in s ? s.phrases : 'lines' in s ? s.lines.map((l) => l.phrase) : [];
      for (const id of ids) {
        expect(bank.get(id)?.check, id).toBe(false);
        if (s.type === 'teach') taught.add(id); else expect(taught.has(id), id).toBe(true);
      }
    }
    expect(taught.has(FIRST[d].share)).toBe(true);
  });
});

describe('next day', () => {
  it('is true only the day after, across a month end', () => {
    const now = new Date('2027-01-01T09:00:00');
    expect(isNextDay('2026-12-31', now)).toBe(true);
    expect(isNextDay('2027-01-01', now)).toBe(false);
    expect(isNextDay('2026-12-30', now)).toBe(false);
    expect(isNextDay(undefined, now)).toBe(false);
  });
});
