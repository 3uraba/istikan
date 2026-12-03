// Marks typed answers with no AI and no network. Two levels:
//   right: same after spelling is normalised (case, punctuation, spaces, 5/kh, 8/gh, ee/i, ei/ay, doubled letters...)
//   near:  same consonant skeleton: 3, 7, 9, 6 typed as plain letters, other vowels, el/al/il for the article.
//          Counted right, with a note on the usual spelling.
export type Mark = { result: 'right' | 'near' | 'wrong'; expected: string };
type Target = { arabizi: string; arabiziAlt?: string[] };

const collapse = (s: string) => s.replace(/(.)\1+/g, '$1');
const COMBINING = /[\u0300-\u036f]/g;

export function normArabizi(input: string): string {
  let s = input.toLowerCase().normalize('NFKD').replace(COMBINING, '');
  s = s.replace(/[?!.,;:'\u2019`"()\-]/g, ' ');
  s = s.replace(/([aiu])h\b/g, '$1'); // il-7amdillah = il-7amdilla, allah = alla
  s = s.replace(/\s+/g, '');
  s = s.replace(/5/g, 'kh').replace(/8/g, 'gh').replace(/2/g, '');
  s = s.replace(/ee/g, 'i').replace(/oo|ou/g, 'u').replace(/o/g, 'u');
  s = s.replace(/ei|ey|ai/g, 'ay');
  return collapse(s);
}

export function looseArabizi(input: string): string {
  let s = input.toLowerCase().normalize('NFKD').replace(COMBINING, '');
  s = s.replace(/[?!.,;:'\u2019`"()]/g, ' ');
  s = s.replace(/7/g, 'h').replace(/3/g, '').replace(/9/g, 's').replace(/6/g, 't').replace(/q/g, 'g');
  s = s.replace(/\b[aei](?=([tdrzsn])-?\1)/g, ''); // assimilated article: is-salama, it-tamr
  s = s.replace(/\b[aei]l[- ]?(?=[a-z])/g, ''); // plain article: il-, el, al
  s = normArabizi(s);
  s = s.replace(/ay/g, '').replace(/[aeiou]/g, '');
  return collapse(s);
}

export function checkArabizi(input: string, target: Target): Mark {
  const expected = target.arabizi;
  const answer = normArabizi(input);
  if (!answer) return { result: 'wrong', expected };
  const options = [target.arabizi, ...(target.arabiziAlt ?? [])];
  if (options.some((o) => normArabizi(o) === answer)) return { result: 'right', expected };
  const loose = looseArabizi(input);
  if (loose.length >= 2 && options.some((o) => looseArabizi(o) === loose)) return { result: 'near', expected };
  return { result: 'wrong', expected };
}

export function normArabic(input: string): string {
  return input
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // harakat, dagger alif, tatweel
    .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627') // alif forms
    .replace(/\u0629/g, '\u0647') // ta marbuta -> ha
    .replace(/\u0649/g, '\u064A') // alif maqsura -> ya
    .replace(/\u0686/g, '\u062C') // che -> jim
    .replace(/\u06AF/g, '\u0643') // gaf -> kaf
    .replace(/\u06A4/g, '\u0641') // ve -> fa
    .replace(/[\u061F?\u060C,.!\u061B:\-]/g, '')
    .replace(/\s+/g, '');
}

export function checkArabic(input: string, target: string): Mark {
  const answer = normArabic(input);
  return { result: answer && answer === normArabic(target) ? 'right' : 'wrong', expected: target };
}
