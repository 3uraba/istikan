// Little monsters drawn from one number: body, colour, eyes and mouth.
const COLOURS = ['#ff6240', '#4c8dff', '#2fc77a', '#ff8fc0', '#ffc928', '#b98cff', '#3fd0d4', '#ff9d2e'];
const burst = Array.from({ length: 20 }, (_, i) => { const r = i % 2 ? 34 : 43, a = (i / 20) * 2 * Math.PI; return `${(50 + r * Math.sin(a)).toFixed(1)} ${(50 - r * Math.cos(a)).toFixed(1)}`; }).join('L');
const BODIES = [
  'M50 8C78 8 91 32 91 57S76 92 50 92 9 82 9 57 22 8 50 8Z',
  'M13 50C13 24 29 8 50 8S87 24 87 50V91L75 80 62 91 50 80 38 91 25 80 13 91Z',
  'M25 12H75Q90 12 90 27V77Q90 92 75 92H25Q10 92 10 77V27Q10 12 25 12Z',
  `M${burst}Z`,
  'M14 9L36 23Q50 19 64 23L86 9 90 54C90 78 73 92 50 92S10 78 10 54Z',
];
const W = 'fill="#fff8e7"', K = 'fill="#1a1423" stroke="none"', L = 'fill="none"';
const EYES = [
  `<circle cx="36" cy="44" r="10" ${W}/><circle cx="64" cy="44" r="10" ${W}/><circle cx="38" cy="45" r="4.5" ${K}/><circle cx="62" cy="45" r="4.5" ${K}/>`,
  `<circle cx="50" cy="42" r="15" ${W}/><circle cx="52" cy="44" r="7" ${K}/>`,
  `<path d="M27 46Q36 36 44 46M56 46Q64 36 73 46" ${L}/>`,
  `<circle cx="35" cy="45" r="8" ${W}/><circle cx="63" cy="41" r="13" ${W}/><circle cx="36" cy="46" r="4" ${K}/><circle cx="61" cy="43" r="5.5" ${K}/>`,
];
const MOUTHS = [
  `<path d="M36 65Q50 78 64 65" ${L}/>`,
  '<path d="M35 63H65Q63 81 50 81T35 63Z" fill="#1a1423"/>',
  `<path d="M34 65H66V74H34ZM45 65V74M55 65V74" ${W}/>`,
  `<path d="M36 70Q43 62 50 70T64 70" ${L}/>`,
];
export const AVATARS = COLOURS.length * BODIES.length * EYES.length * MOUTHS.length;
export function avatar(n: number) {
  let v = n % AVATARS;
  const take = (len: number) => { const r = v % len; v = Math.floor(v / len); return r; };
  const c = COLOURS[take(8)], b = BODIES[take(5)], e = EYES[take(4)], m = MOUTHS[take(4)];
  return `<svg class="av" viewBox="0 0 100 100" aria-hidden="true"><g stroke="#1a1423" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><path d="${b}" fill="${c}"/>${e}${m}</g></svg>`;
}
