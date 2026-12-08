import { describe, it, expect } from 'vitest';
import { checkArabizi, checkArabic, normArabic } from '../src/lib/match';

const shlonak = { arabizi: 'shlonak?', arabiziAlt: ['shlonek', 'shloonak'] };
const khayr = { arabizi: 'sabah il-khayr', arabiziAlt: [] };
const hamd = { arabizi: 'zeyn, il-7amdilla', arabiziAlt: [] };
const salam = { arabizi: 'ma3a s-salama', arabiziAlt: [] };

describe('Arabizi answers', () => {
  it('accepts the exact answer, any case and punctuation', () => {
    expect(checkArabizi('Shlonak', shlonak).result).toBe('right');
    expect(checkArabizi('  shlonak ?? ', shlonak).result).toBe('right');
  });
  it('accepts listed spellings', () => expect(checkArabizi('shloonak', shlonak).result).toBe('right'));
  it('treats 5, kh and x the same, and spaces and hyphens as optional', () => {
    expect(checkArabizi('saba7 il5ayr', { arabizi: 'saba7 il-khayr', arabiziAlt: [] }).result).toBe('right');
    expect(checkArabizi('sabah ilkhayr', khayr).result).toBe('right');
  });
  it('treats ee/i, oo/u, ei/ai/ay and doubled letters the same', () => {
    expect(checkArabizi('zayn il7amdila', hamd).result).toBe('right');
    expect(checkArabizi('zein il7amdilla', hamd).result).toBe('right');
    expect(checkArabizi('kulish zein', { arabizi: 'kullish zeyn', arabiziAlt: [] }).result).toBe('right');
  });
  it('treats 8 and gh the same', () => expect(checkArabizi('8ali', { arabizi: 'ghali', arabiziAlt: [] }).result).toBe('right'));
  it('counts plain letters for 3, 7, 9, 6 as nearly right, with a note', () => {
    const r = checkArabizi('zeyn il hamdilla', hamd);
    expect(r.result).toBe('near');
    const s = checkArabizi('ma a salama', salam);
    expect(s.result).toBe('near');
  });
  it('counts common chat spellings as nearly right', () => {
    const near = (a: string, t: string) => expect(['right', 'near'], `${a} vs ${t}`).toContain(checkArabizi(a, { arabizi: t, arabiziAlt: [] }).result);
    near('kullish zeen', 'kullish zeyn');
    near('zeen il7amdulla', 'zeyn, il-7amdilla');
    near('saba7 el khair', 'sabah il-kheir');
    near('sabah elkheer', 'sabah il-kheir');
    near('salam alaikum', 'issalamu 3aleykum');
    near('ma3 alsalama', 'ma3a s-salama');
  });
  it('rejects a different phrase', () => {
    expect(checkArabizi('shlonich', shlonak).result).toBe('wrong');
    expect(checkArabizi('', shlonak).result).toBe('wrong');
    expect(checkArabizi('masa il-khayr', khayr).result).toBe('wrong');
    expect(checkArabizi('ana zeyn', { arabizi: 'ani zeyn', arabiziAlt: ['aani zein'] }).result).not.toBe('right');
    expect(checkArabizi('shlonkum', shlonak).result).toBe('wrong');
  });
});

describe('Typos', () => {
  const afya = { arabizi: 'ya3teek il-3afya', arabiziAlt: [] };
  it('counts one swapped, missing or extra letter as nearly right', () => {
    expect(checkArabizi('ya3teek il 3ayfa', afya)).toMatchObject({ result: 'near', why: 'typo' });
    expect(checkArabizi('ya3tik il3afia', afya).result).not.toBe('wrong');
    expect(checkArabizi('ya3teek il-3afyaa', afya).result).not.toBe('wrong');
    expect(checkArabizi('ya3teek il-3fya', afya).result).toBe('near');
  });
  it('does not stretch short phrases', () => {
    expect(checkArabizi('shlonk', { arabizi: 'shlon', arabiziAlt: [] }).result).toBe('wrong');
    expect(checkArabizi('la', { arabizi: 'ii', arabiziAlt: [] }).result).toBe('wrong');
  });
  it('refuses a typo that is closer to another phrase or form', () => {
    expect(checkArabizi('ya3teech il-3afya', { arabizi: 'ya3teek il-3afya' }, [{ arabizi: 'ya3teech il-3afya' }]).result).toBe('wrong');
  });
  it('allows a swapped or wrong letter inside an Arabic word, not at its start or end', () => {
    expect(checkArabic('يعطيك العفاية', 'يَعْطيك العافِيَة')).toMatchObject({ result: 'near', why: 'typo' });
    expect(checkArabic('يعطيك العافيه', 'يَعْطيك العافِيَة').result).toBe('right');
    expect(checkArabic('يعطيك العاقية', 'يَعْطيك العافِيَة').result).toBe('near');
    expect(checkArabic('تعطيك العافية', 'يَعْطيك العافِيَة').result).toBe('wrong');
    expect(checkArabic('يعطيج العافية', 'يَعْطيك العافِيَة').result).toBe('wrong');
    expect(checkArabic('بيتي', 'بيتك').result).toBe('wrong');
  });
  it('refuses an Arabic typo that matches another form', () => {
    expect(checkArabic('شلونچ', 'شْلونَك؟', ['شْلونِچ؟']).result).toBe('wrong');
  });
});

describe('Arabic answers', () => {
  it('ignores harakat, tatweel and punctuation', () => {
    expect(normArabic('شْلونَك؟')).toBe(normArabic('شلونك'));
    expect(checkArabic('شلونـك', 'شْلونَك؟').result).toBe('right');
  });
  it('treats alif forms, ta marbuta/ha and alif maqsura/ya the same', () => {
    expect(checkArabic('اسفه', 'آسْفة').result).toBe('right');
    expect(checkArabic('الى', 'إلي').result).toBe('right');
  });
  it('accepts ج for چ and ك for گ', () => expect(checkArabic('شلونج', 'شْلونِچ؟').result).toBe('right'));
  it('makes spaces optional', () => expect(checkArabic('و عليكم السلام', 'وعَلَيْكُم السَّلام').result).toBe('right'));
  it('rejects a different word', () => expect(checkArabic('شلونكم', 'شْلونَك؟').result).toBe('wrong'));
});
