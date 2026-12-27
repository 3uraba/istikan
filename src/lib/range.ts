/** The part of a clip a Range header asks for, as [first, last] byte, or null for the whole clip.
 *  Safari only plays audio from the offline cache if it gets exactly the part it asked for.
 *  sw.js.ts copies this function into the service worker as text, so it must not use anything outside itself. */
export function byteRange(header: string | null, size: number): [number, number] | null {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header || '');
  if (!m || (!m[1] && !m[2])) return null;
  const first = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const last = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return first <= last ? [first, last] : null;
}
