// Marks typed answers with no AI and no network. Two levels:
//   right: same after spelling is normalised (case, punctuation, spaces, 5/kh, 8/gh, ee/i, ei/ay, doubled letters...)
//   near:  counted right, with a note on the usual spelling. Either
//          'sounds': same consonant skeleton (3, 7, 9, 6 typed as plain letters, other vowels, el/al/il for the article), or
//          'typo':   one slip (a swapped, missing, extra or wrong letter; two in long phrases), as long as the answer
//                    isn't as close to another phrase or form the learner could mean.
export type Mark = { result: 'right' | 'near' | 'wrong'; expected: string; why?: 'sounds' | 'typo' };
type Target = { arabizi: string; arabiziAlt?: string[] };

const collapse = (s: string) => s.replace(/(.)\1+/g, '$1');
const COMBINING = /[\u0300-\u036f]/g;

/** Optimal string alignment distance: insert, delete, substitute, or swap two neighbours, each costing 1. */
export function editDistance(a: string, b: string): number {
  const A = [...a], B = [...b];
  const d: number[][] = Array.from({ length: A.length + 1 }, (_, i) => [i, ...Array(B.length).fill(0)]);
  for (let j = 0; j <= B.length; j++) d[0][j] = j;
  for (let i = 1; i <= A.length; i++) {
    for (let j = 1; j <= B.length; j++) {
      const cost = A[i - 1] === B[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && A[i - 1] === B[j - 2] && A[i - 2] === B[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[A.length][B.length];
}

/** Slips allowed for a normalised Arabizi answer of this length. Short words get none: one letter changes too much. */
const slips = (n: number) => (n >= 14 ? 2 : n >= 6 ? 1 : 0);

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

/** `others`: other phrases and forms the learner could have meant (shlonich when shlonak is asked). A typo that is
 *  at least as close to one of them isn't given the benefit of the doubt. */
export function checkArabizi(input: string, target: Target, others: Target[] = []): Mark {
  const expected = target.arabizi;
  const answer = normArabizi(input);
  if (!answer) return { result: 'wrong', expected };
  const options = [target.arabizi, ...(target.arabiziAlt ?? [])];
  if (options.some((o) => normArabizi(o) === answer)) return { result: 'right', expected };
  const loose = looseArabizi(input);
  if (loose.length >= 2 && options.some((o) => looseArabizi(o) === loose)) return { result: 'near', expected, why: 'sounds' };
  const best = Math.min(...options.map((o) => { const n = normArabizi(o); return editDistance(answer, n) <= slips(n.length) ? editDistance(answer, n) : Infinity; }));
  if (best === Infinity) return { result: 'wrong', expected };
  const rival = others.flatMap((t) => [t.arabizi, ...(t.arabiziAlt ?? [])]).some((o) => editDistance(answer, normArabizi(o)) <= best);
  return rival ? { result: 'wrong', expected } : { result: 'near', expected, why: 'typo' };
}

/** Arabic letters compared without harakat; keeps spaces so words can be told apart. */
function arabicWords(input: string): string {
  return input
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '') // harakat, dagger alif, tatweel
    .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627') // alif forms
    .replace(/\u0629/g, '\u0647') // ta marbuta -> ha
    .replace(/\u0649/g, '\u064A') // alif maqsura -> ya
    .replace(/\u0686/g, '\u062C') // che -> jim
    .replace(/\u06AF/g, '\u0643') // gaf -> kaf
    .replace(/\u06A4/g, '\u0641') // ve -> fa
    .replace(/[\u061F?\u060C,.!\u061B:\-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export const normArabic = (input: string) => arabicWords(input).replace(/ /g, '');

/** One slip inside one word of four letters or more. The first and last letters must match, because that is where
 *  Arabic puts person, gender and pronoun (يعطيك / تعطيك / يعطيج), which change the meaning. */
function arabicTypo(answer: string, target: string): boolean {
  const a = arabicWords(answer).split(' '), t = arabicWords(target).split(' ');
  if (a.length !== t.length) return false;
  const diff = a.map((w, i) => [w, t[i]] as const).filter(([x, y]) => x !== y);
  if (diff.length !== 1) return false;
  const [x, y] = diff[0];
  const X = [...x], Y = [...y];
  return Y.length >= 4 && X[0] === Y[0] && X[X.length - 1] === Y[Y.length - 1] && editDistance(x, y) === 1;
}

export function checkArabic(input: string, target: string, others: string[] = []): Mark {
  const answer = normArabic(input);
  if (!answer) return { result: 'wrong', expected: target };
  if (answer === normArabic(target)) return { result: 'right', expected: target };
  if (arabicTypo(input, target) && !others.some((o) => normArabic(o) === answer || arabicTypo(input, o))) return { result: 'near', expected: target, why: 'typo' };
  return { result: 'wrong', expected: target };
}
