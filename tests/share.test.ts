import { describe, expect, it } from 'vitest';
import { deflateSync, strToU8 } from 'fflate';
import { decodeGift, encodeGift, giftUrl, GiftLinkError, validateGift } from '../src/core/share';
import { ageInDays } from '../src/flora-grow/growth';
import { LIMITS, LOCALES, POTS, type Gift } from '../src/types';

const gift: Gift = {
  v: 1, flowers: ['sunflower', 'cosmos', 'freesia'], pot: 'terracotta', seed: 1234567890,
  sentAt: Date.UTC(2026, 11, 7), note: 'Thank you. 谢谢你。謝謝你。ありがとう。🌱', locale: 'en',
  culture: 'mixed', occasion: 'gratitude', recipient: 'A dear friend', sender: 'Someone who cares',
};

function rawFragment(value: unknown): string {
  const compressed = deflateSync(strToU8(JSON.stringify(value)), { level: 9 });
  return `bloom1.${btoa(String.fromCharCode(...compressed)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

function fields(item: Gift): unknown[] {
  return [item.v, item.flowers, item.pot, item.seed, item.sentAt, item.note, item.locale, item.culture, item.occasion, item.recipient, item.sender];
}

describe('portable gift links', () => {
  it('round trips every locale, pot, seed boundary, and Unicode letter without loss', () => {
    for (const locale of LOCALES) for (const pot of POTS) for (const seed of [0, 1, 4294967295]) {
      const original = { ...gift, locale, pot, seed, note: '你好，朋友。繁體字。ありがとう。🌿👩🏽‍🌾 e\u0301 & < > " \'\nSecond line.' };
      const encoded = encodeGift(original);
      expect(encoded).toMatch(/^bloom1\.[A-Za-z0-9_-]+$/);
      expect(decodeGift(encoded)).toEqual(original);
      expect(decodeGift(`#${encoded}`)).toEqual(original);
    }
  });

  it('is deterministic and keeps only approved fields in the URL fragment', () => {
    expect(encodeGift(gift)).toBe(encodeGift({ ...gift }));
    const url = new URL(giftUrl(gift, 'https://example.org/slow-bloom-house/?tracking=discard#old'));
    expect(url.pathname).toBe('/slow-bloom-house/');
    expect(url.search).toBe('');
    expect(decodeGift(url.hash)).toEqual(gift);
    expect(url.href).not.toContain('Thank you');
    expect(url.href).not.toContain('tracking');
    expect(Object.keys(decodeGift(url.hash))).toEqual(Object.keys(gift));
  });

  it('supports code-point boundaries for non-BMP notes and names', () => {
    const original = { ...gift, note: '🌿'.repeat(LIMITS.note), recipient: '🌼'.repeat(LIMITS.name), sender: '友'.repeat(LIMITS.name) };
    expect(decodeGift(encodeGift(original))).toEqual(original);
    expect(() => encodeGift({ ...original, note: `${original.note}🌿` })).toThrow(GiftLinkError);
    expect(() => encodeGift({ ...original, recipient: `${original.recipient}🌼` })).toThrow(GiftLinkError);
  });

  it('makes an independent flower array during validation', () => {
    const result = validateGift(gift);
    result.flowers[0] = 'rose';
    expect(gift.flowers[0]).toBe('sunflower');
  });

  it('accepts plausible future planting times without changing them', () => {
    const future = { ...gift, sentAt: Date.UTC(2099, 0, 1) };
    const decoded = decodeGift(encodeGift(future));
    expect(decoded.sentAt).toBe(future.sentAt);
    expect(ageInDays(decoded.sentAt, gift.sentAt)).toBe(0);
  });

  it('keeps existing v1 lavender encouragement gifts readable while blocking new ones', () => {
    for (const culture of ['western', 'mixed'] as const) {
      const legacy: Gift = { ...gift, culture, occasion: 'encouragement', flowers: ['sunflower', 'cosmos', 'lavender'] };
      expect(() => encodeGift(legacy)).toThrow(GiftLinkError);
      expect(decodeGift(rawFragment(fields(legacy)))).toEqual(legacy);
      expect(() => decodeGift(rawFragment(fields({ ...legacy, occasion: 'anniversary' })))).toThrow(GiftLinkError);
      expect(() => decodeGift(rawFragment(fields({ ...legacy, flowers: ['chrysanthemum', 'cosmos', 'lavender'] })))).toThrow(GiftLinkError);
    }
  });
});

describe('untrusted gift fragments', () => {
  it('rejects missing, extra, unknown-version, and wrong-type fields', () => {
    const { note: _note, ...withoutNote } = gift;
    const invalid: unknown[] = [null, undefined, [], '', 42, {}, withoutNote,
      { ...gift, extra: 'unexpected' }, { ...gift, apiKey: 'not-a-credential' }, { ...gift, v: 2 },
      { ...gift, pot: 'unsupported' }, { ...gift, locale: 'fr' }, { ...gift, culture: 'unknown' },
      { ...gift, occasion: 'unknown' }, { ...gift, note: null }, { ...gift, note: ' \n ' },
      { ...gift, sender: 1 }, { ...gift, recipient: {} }, { ...gift, flowers: 'rose' }];
    for (const value of invalid) expect(() => validateGift(value)).toThrow(GiftLinkError);
  });

  it('bounds numeric state and rejects unsafe or non-integer timestamps/seeds', () => {
    for (const seed of [-1, 4294967296, NaN, Infinity, 1.5, '1']) expect(() => validateGift({ ...gift, seed })).toThrow(GiftLinkError);
    for (const sentAt of [0, -1, 1577836799999, 4133980800001, NaN, Infinity, gift.sentAt + 0.5, String(gift.sentAt)]) {
      expect(() => validateGift({ ...gift, sentAt })).toThrow(GiftLinkError);
    }
  });

  it('validates flower counts, identifiers, uniqueness, and cultural cautions', () => {
    const invalid = [[], ['rose'], ['rose', 'tulip'], [...gift.flowers, 'rose', 'pink-rose', 'daisy'],
      ['rose', 'rose', 'tulip'], ['rose', 'tulip', 'unknown'], ['rose', 'tulip', '__proto__'], ['rose', 'tulip', 3],
      ['rose', 'tulip', 'chrysanthemum'], ['rose', 'tulip', 'gardenia']];
    for (const flowers of invalid) expect(() => validateGift({ ...gift, flowers })).toThrow(GiftLinkError);
    expect(validateGift({ ...gift, occasion: 'memorial', flowers: ['lily', 'chrysanthemum', 'forget-me-not'] }).flowers).toHaveLength(3);
    expect(validateGift({ ...gift, culture: 'western', flowers: ['gardenia', 'tulip', 'rose'] }).flowers).toContain('gardenia');
  });

  it('rejects malformed, unsupported, and oversized encoded input with one safe error', () => {
    const invalid = ['', '#', '#main-content', 'bloom2.abc', 'bloom1.', 'bloom1.!!!', 'bloom1.abc=',
      'bloom1.A', 'bloom1.AAAA', `bloom1.${'a'.repeat(LIMITS.hash)}`, 'bloom1.%3Cscript%3E'];
    for (const fragment of invalid) expect(() => decodeGift(fragment)).toThrow(GiftLinkError);
    expect(() => decodeGift(encodeGift(gift).slice(0, 16))).toThrow(GiftLinkError);
  });

  it('rejects valid compression that expands to the wrong schema', () => {
    for (const value of [gift, null, [], [...fields(gift), 'extra'], fields(gift).slice(0, -1)]) {
      expect(() => decodeGift(rawFragment(value))).toThrow(GiftLinkError);
    }
    const wrongVersion = fields(gift);
    wrongVersion[0] = 999;
    expect(() => decodeGift(rawFragment(wrongVersion))).toThrow(GiftLinkError);
  });

  it('bounds decompression of highly compressible hostile input', () => {
    const bomb = rawFragment('x'.repeat(1_000_000));
    expect(bomb.length).toBeLessThan(LIMITS.hash);
    expect(() => decodeGift(bomb)).toThrow(GiftLinkError);
  });

  it('treats HTML-like notes as data without mutating their contents', () => {
    const hostile = { ...gift, note: '<img src=x onerror="alert(1)"><script>void 0</script> & ordinary text' };
    expect(decodeGift(encodeGift(hostile)).note).toBe(hostile.note);
  });
});
