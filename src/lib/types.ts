export type Form = { ar: string; arabizi: string };
export type Phrase = {
  id: string; ar: string; arabizi: string; arabiziAlt: string[]; en: string; literal: string;
  addressee: null | 'm' | 'f' | 'pl'; speaker: null | 'm' | 'f'; register: 'informal' | 'neutral' | 'formal';
  forms: Partial<Record<'m' | 'f' | 'pl', Form>>; use: string; avoid: string; dialectNote: string;
  check: boolean; checkNote: string; audio: string | null; tags: string[];
};
export type Step =
  | { type: 'teach'; phrase: string }
  | { type: 'choose'; phrase: string; show?: 'ar' | 'arabizi' | 'en'; why?: string; options?: string[] }
  | { type: 'match'; phrases: string[] }
  | { type: 'build'; phrase: string; extra?: Form[]; why?: string }
  | { type: 'type'; phrase: string; from: 'en'; answerIn: 'arabizi' | 'ar'; why?: string; context?: (Line & { you?: boolean })[]; title?: string }
  /** Longer build: several taught phrases said one after another, from word tiles plus distractor words. */
  | { type: 'sentence'; phrases: string[]; extra?: Form[]; why?: string }
  /** Role-play: the learner types each line marked you, in Arabizi, with the conversation so far shown above. */
  | { type: 'reply'; title?: string; lines: (Line & { you?: boolean })[] }
  | { type: 'listen'; phrase: string }
  | { type: 'pattern'; text: string; phrases: string[] }
  | { type: 'dialogue'; title?: string; lines: Line[] };
export type Line = { who: string; phrase: string };
export type Lesson = { id: string; title: string; minutes: number; teaches: string[]; steps: Step[] };
export type Unit = { id: string; order: number; title: string; summary: string; canDo: string[]; lessons: string[] };
export type ArabiziRow = { letter: string; arabizi: string; note: string };
