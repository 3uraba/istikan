// The first minute (/start/<dialect>/): three phrases that make one short conversation, before any account or course page.
// Only phrases that are not marked `check`, so a newcomer's first Arabic isn't one we doubt (tests/first.test.ts).
import type { Step } from './types';

type First = { can: string; share: string; steps: Step[] };
const make = (hi: string, ask: string, answer: string, can: string): First => ({
  can,
  share: ask,
  steps: [
    { type: 'teach', phrase: hi },
    { type: 'teach', phrase: ask },
    { type: 'choose', phrase: ask, show: 'ar' },
    { type: 'teach', phrase: answer },
    { type: 'match', phrases: [hi, ask, answer] },
    { type: 'dialogue', title: 'Bumping into a friend', lines: [{ who: 'A', phrase: hi }, { who: 'B', phrase: hi }, { who: 'A', phrase: ask }, { who: 'B', phrase: answer }] },
    { type: 'choose', phrase: answer, show: 'en' },
  ],
});

export const FIRST: Record<string, First> = {
  'iraqi-baghdadi': make('hala', 'shlonak', 'zeyn-il-hamdilla', 'You can say hi, ask a man how he is, and answer when someone asks you.'),
  'saudi-najdi': make('sa-hala', 'sa-weesh-akhbarak', 'sa-alhamdulillah', 'You can say hi, ask a man for his news, and answer when someone asks you.'),
};
