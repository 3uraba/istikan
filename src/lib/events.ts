// The only things the app counts. The Worker adds one to a daily total and stores nothing about who sent it.
export const EVENTS = [
  'start-opened', // opened the first-minute lesson
  'start-finished',
  'first-answer', // answered a question for the first time on this device
  'next-day', // opened the app the day after that first answer
  'first-lesson-started',
  'first-lesson-finished',
  'lesson-finished',
  'shared',
] as const;
export type CountEvent = (typeof EVENTS)[number];
