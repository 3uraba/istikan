// Which course this device is learning. Kept on the device only; every course shares one progress record
// (phrase, lesson and unit ids never repeat across dialects), so nothing here needs to sync.
export const DEFAULT_DIALECT = 'iraqi-baghdadi';
const KEY = 'istikan:dialect';

export function getDialect(valid: string[] = [DEFAULT_DIALECT]): string {
  try { const d = localStorage.getItem(KEY); if (d && valid.includes(d)) return d; } catch { /* blocked storage */ }
  return DEFAULT_DIALECT;
}
export function setDialect(id: string) { try { localStorage.setItem(KEY, id); } catch { /* blocked storage */ } }
