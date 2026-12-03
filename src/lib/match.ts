// Marks typed answers with no AI and no network. Two levels:
//   right: same after spelling is normalised (case, punctuation, spaces, 5/kh, 8/gh, ee/i, ei/ay, doubled letters...)
//   near:  also the same if 3, 7, 9, 6 were typed as plain letters. Counted right, with a note on the proper spelling.
export type Mark = { result: 'right' | 'near' | 'wrong'; expected: string };
type Target = { arabizi: string; arabiziAlt?: string[] };

const collapse = (s: string) => s.replace(/(.)\1+/g, '$1');

export function normArabizi(input: string): string {
  let s = input.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  s = s.replace(/[?!.,;:'’`"()\-]/g, ' ');
  s = s.replace(/([aiu])h\b/g, '$1'); // il-7amdillah = il-7amdilla, allah = alla
  s = s.replace(/\s+/g, '');
  s = s.replace(/5/g, 'kh').replace(/8/g, 'gh').replace(/2/g, '');
  s = s.replace(/ee/g, 'i').replace(/oo|ou/g, 'u').replace(/o/g, 'u');
  s = s.replace(/ei|ey|ai/g, 'ay');
  return collapse(s);
}

export function looseArabizi(input: string): string {
  const s = normArabizi(input).replace(/7/g, 'h').replace(/3/g, '').replace(/9/g, 's').replace(/6/g, 't').replace(/q/g, 'g');
  return collapse(s);
}

export function checkArabizi(input: string, target: Target): Mark {
  const expected = target.arabizi;
  const answer = normArabizi(input);
  if (!answer) return { result: 'wrong', expected };
  const options = [target.arabizi, ...(target.arabiziAlt ?? [])];
  if (options.some((o) => normArabizi(o) === answer)) return { result: 'right', expected };
  const loose = looseArabizi(input);
  if (options.some((o) => looseArabizi(o) === loose)) return { result: 'near', expected };
  return { result: 'wrong', expected };
}

export function normArabic(input: string): string {
  return input
    .replace(/[ً-ٰٟـ]/g, '') // harakat, dagger alif, tatweel
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/چ/g, 'ج')
    .replace(/گ/g, 'ك')
    .replace(/ڤ/g, 'ف')
    .replace(/[؟?،,.!؛:\-]/g, '')
    .replace(/\s+/g, '');
}

export function checkArabic(input: string, target: string): Mark {
  const answer = normArabic(input);
  return { result: answer && answer === normArabic(target) ? 'right' : 'wrong', expected: target };
}
