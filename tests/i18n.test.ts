import { describe, expect, it } from 'vitest';
import { copy, detectLocale, documentLanguage, t, type CopyKey } from '../src/i18n';
import { LOCALES } from '../src/types';

describe('interface translations', () => {
  it('has every key in all four locales and preserves interpolation parameters', () => {
    for (const [key, translations] of Object.entries(copy)) {
      expect(translations, key).toHaveLength(LOCALES.length);
      const placeholders = (value: string) => [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
      for (const [index, translation] of translations.entries()) {
        expect(translation.trim().length, `${key}/${LOCALES[index]}`).toBeGreaterThan(0);
        expect(placeholders(translation), `${key}/${LOCALES[index]}`).toEqual(placeholders(translations[0]));
        expect(t(LOCALES[index], key as CopyKey)).toBe(translation);
      }
    }
  });

  it('substitutes values literally, preserving Unicode and punctuation', () => {
    expect(t('en', 'day', { day: 7 })).toBe('Day 7');
    expect(t('zh-Hans', 'day', { day: 18 })).toBe('第 18 天');
    expect(t('ja', 'day', { day: 0 })).toBe('0日目');
    expect(t('en', 'forName', { name: '友だち 🌿 <&>' })).toContain('友だち 🌿 <&>');
    expect(t('en', 'day')).toContain('{day}');
  });

  it('provides explicit document language values for screen readers', () => {
    for (const locale of LOCALES) expect(documentLanguage(locale)).toBe(locale);
  });
});

describe('browser locale selection', () => {
  it.each([
    [['zh-CN'], 'zh-Hans'], [['zh-SG'], 'zh-Hans'], [['zh-Hans'], 'zh-Hans'], [['zh'], 'zh-Hans'],
    [['zh-TW'], 'zh-Hant'], [['zh-HK'], 'zh-Hant'], [['zh-MO'], 'zh-Hant'], [['zh-Hant-CN'], 'zh-Hant'],
    [['ZH-hant-TW'], 'zh-Hant'], [['zh-Hans-HK'], 'zh-Hans'], [['ja-JP'], 'ja'], [['en-GB'], 'en'],
    [['fr-CA', 'ja-JP', 'en-US'], 'ja'], [['en-US', 'zh-TW'], 'en'], [['de-DE'], 'en'], [[], 'en'],
  ] as const)('maps preferred languages %j to %s', (languages, expected) => {
    expect(detectLocale(languages)).toBe(expected);
  });
});
