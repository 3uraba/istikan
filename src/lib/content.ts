// Build-time loader: reads every JSON file under content/. Nothing here ships to the browser except what pages embed.
import type { Lesson, Phrase, Unit, ArabiziRow } from './types';

const files = import.meta.glob('../../content/**/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;
const get = <T>(rel: string) => files[`../../content/${rel}`] as T;

/** Every dialect with a folder under content/. Phrase, lesson and unit ids are unique across all of them (check-content enforces it). */
export const DIALECT_IDS = ['iraqi-baghdadi', 'saudi-najdi'];
export const DEFAULT_DIALECT = DIALECT_IDS[0];

type DialectFile = { name: string; short: string; variety: string; units: string[]; arabizi: ArabiziRow[] };
export const dialects = DIALECT_IDS.map((id) => ({ id, ...get<DialectFile>(`${id}/dialect.json`) }));

export type FullUnit = Unit & { dialect: string; phrases: Phrase[]; lessonData: Lesson[] };

export const units: FullUnit[] = dialects.flatMap((d) => d.units.map((uid) => {
  const base = `${d.id}/units/${uid}`;
  const unit = get<Unit>(`${base}/unit.json`);
  return {
    ...unit,
    dialect: d.id,
    phrases: get<Phrase[]>(`${base}/phrases.json`),
    lessonData: unit.lessons.map((l) => get<Lesson>(`${base}/lessons/${l}.json`)),
  };
}));

export const allPhrases: Phrase[] = units.flatMap((u) => u.phrases);
export const dialectOfPhrase: Record<string, string> = Object.fromEntries(units.flatMap((u) => u.phrases.map((p) => [p.id, u.dialect])));

export const lessonList = units.flatMap((u) => u.lessonData.map((l) => ({ unit: u, lesson: l })));
export const lessonUrl = (id: string) => `/lesson/${id}/`;
