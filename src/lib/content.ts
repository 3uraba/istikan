// Build-time loader: reads every JSON file under content/. Nothing here ships to the browser except what pages embed.
import type { Lesson, Phrase, Unit, ArabiziRow } from './types';

const files = import.meta.glob('../../content/**/*.json', { eager: true, import: 'default' }) as Record<string, unknown>;
const get = <T>(rel: string) => files[`../../content/${rel}`] as T;

export const DIALECT = 'iraqi-baghdadi';
const dialect = get<{ name: string; variety: string; units: string[]; arabizi: ArabiziRow[] }>(`${DIALECT}/dialect.json`);

export type FullUnit = Unit & { phrases: Phrase[]; lessonData: Lesson[] };

export const units: FullUnit[] = dialect.units.map((id) => {
  const base = `${DIALECT}/units/${id}`;
  const unit = get<Unit>(`${base}/unit.json`);
  return {
    ...unit,
    phrases: get<Phrase[]>(`${base}/phrases.json`),
    lessonData: unit.lessons.map((l) => get<Lesson>(`${base}/lessons/${l}.json`)),
  };
});

export const allPhrases: Phrase[] = units.flatMap((u) => u.phrases);
export const arabiziTable = dialect.arabizi;
export const dialectName = dialect.name;
export const variety = dialect.variety;

export const lessonList = units.flatMap((u) => u.lessonData.map((l) => ({ unit: u, lesson: l })));
export const lessonUrl = (id: string) => `/lesson/${id}/`;
