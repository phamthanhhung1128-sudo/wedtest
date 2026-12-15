import { describe, expect, it } from 'vitest';
import { DICTS, LANGUAGES, getLang, setLang, translate, localized } from '../i18n/index.js';

function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    if (v && typeof v === 'object') flatten(v, `${prefix}${k}.`, out);
    else out[`${prefix}${k}`] = v;
  }
  return out;
}

describe('i18n', () => {
  it('defaults to Vietnamese', () => {
    expect(getLang()).toBe('vi');
    expect(LANGUAGES.map((l) => l.code)).toEqual(['vi', 'en']);
  });

  it('has full VI/EN parity', () => {
    const vi = flatten(DICTS.vi);
    const en = flatten(DICTS.en);
    expect(Object.keys(vi).sort()).toEqual(Object.keys(en).sort());
  });

  it('switches language and translates keys', () => {
    setLang('en');
    expect(translate('en', 'nav.home')).toBe('Home');
    setLang('vi');
    expect(translate('vi', 'nav.home')).toBe('Trang chủ');
  });

  it('interpolates variables', () => {
    expect(translate('vi', 'genres.songCount', { count: 7 })).toContain('7');
  });

  it('falls back to the key for unknown strings', () => {
    expect(translate('vi', 'does.not.exist')).toBe('does.not.exist');
  });

  it('localized() picks the right language field with fallback', () => {
    expect(localized({ nameVi: 'Không gian', nameEn: 'Ambient' }, 'name', 'vi')).toBe('Không gian');
    expect(localized({ nameVi: 'Không gian', nameEn: 'Ambient' }, 'name', 'en')).toBe('Ambient');
    expect(localized({ nameVi: 'Chỉ có Việt' }, 'name', 'en')).toBe('Chỉ có Việt');
    expect(localized(null, 'name', 'en')).toBe('');
  });
});
