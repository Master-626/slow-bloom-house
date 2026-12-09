import { describe, expect, it } from 'vitest';
import { allowedFlowers, flowerById, flowers, isFlowerAllowed, matchFlowers, meaningFor } from '../src/core/floriography';
import sources from '../src/data/sources.json';
import rawFlowers from '../src/data/floriography.json';
import { CULTURES, LIMITS, LOCALES, OCCASIONS } from '../src/types';
import { codePointLength } from '../src/core/text';
import type { ComposeInput, Flower } from '../src/types';

const input: ComposeInput = { message: 'Thank you for always being there.', recipient: 'Friend', sender: '', culture: 'mixed', occasion: 'gratitude', locale: 'en' };

describe('the reusable flower dataset', () => {
  it('has at least 30 unique, fully localized flowers with resolved provenance', () => {
    expect(flowers.length).toBeGreaterThanOrEqual(30);
    expect(new Set(flowers.map((flower) => flower.id)).size).toBe(flowers.length);
    const sourceIds = new Set(sources.map((source) => source.id));
    for (const flower of rawFlowers) {
      expect(flower.id).toMatch(/^[a-z]+(?:-[a-z]+)*$/);
      expect(flower.scientific).toMatch(/^[A-Z][a-z]+ /);
      expect(flower.color).toMatch(/^#[\da-f]{6}$/i);
      expect(flower.tags.length).toBeGreaterThan(0);
      expect(new Set(flower.tags).size, `${flower.id} tags must not double keyword scores`).toBe(flower.tags.length);
      expect(flower.occasions.length).toBeGreaterThan(0);
      for (const occasion of flower.occasions) expect(OCCASIONS).toContain(occasion);
      for (const locale of LOCALES) {
        expect(flower.names[locale].trim().length).toBeGreaterThan(0);
        for (const culture of ['chinese', 'japanese', 'western'] as const) {
          const meaning = flower.meanings[culture];
          expect(meaning.text[locale].trim().length).toBeGreaterThan(0);
          expect(['documented-association', 'contemporary-editorial']).toContain(meaning.basis);
          expect(meaning.sourceIds.length).toBeGreaterThan(0);
          for (const id of meaning.sourceIds) expect(sourceIds.has(id)).toBe(true);
        }
      }
      for (const caution of flower.cautions) {
        for (const locale of LOCALES) expect(caution.reason[locale]).not.toBe('');
        for (const id of caution.sourceIds) expect(sourceIds.has(id)).toBe(true);
      }
    }
  });

  it('resolves IDs without prototype-property mistakes', () => {
    expect(flowerById('rose')?.scientific).toContain('Rosa');
    expect(flowerById('not-a-flower')).toBeUndefined();
    expect(flowerById('__proto__')).toBeUndefined();
  });
});

describe('culture cautions', () => {
  it('reserves white chrysanthemums for memorial messages in every mode', () => {
    const flower = flowerById('chrysanthemum')!;
    for (const culture of CULTURES) {
      expect(isFlowerAllowed(flower, culture, 'memorial')).toBe(true);
      for (const occasion of OCCASIONS.filter((item) => item !== 'memorial')) {
        expect(isFlowerAllowed(flower, culture, occasion)).toBe(false);
      }
    }
  });

  it('mixed mode takes the union of culture restrictions', () => {
    const gardenia = flowerById('gardenia')!;
    expect(isFlowerAllowed(gardenia, 'western', 'celebration')).toBe(true);
    expect(isFlowerAllowed(gardenia, 'chinese', 'celebration')).toBe(false);
    expect(isFlowerAllowed(gardenia, 'mixed', 'celebration')).toBe(false);
    const camellia = flowerById('camellia')!;
    expect(isFlowerAllowed(camellia, 'japanese', 'encouragement')).toBe(false);
    expect(isFlowerAllowed(camellia, 'mixed', 'encouragement')).toBe(false);
    expect(isFlowerAllowed(camellia, 'chinese', 'encouragement')).toBe(true);
  });

  it('treats an empty allow-list and universal caution conservatively', () => {
    const flower: Flower = { ...flowers[0], cautions: [{ cultures: ['mixed'], avoidUnless: [], reason: flowers[0].names }] };
    for (const culture of CULTURES) expect(isFlowerAllowed(flower, culture, 'memorial')).toBe(false);
  });

  it('always has enough eligible choices across culture and occasion combinations', () => {
    for (const culture of CULTURES) for (const occasion of OCCASIONS) {
      expect(allowedFlowers(culture, occasion).length).toBeGreaterThanOrEqual(5);
    }
  });

  it('never chooses lavender with its distrust reading for a new Western or mixed gift', () => {
    const lavender = flowerById('lavender')!;
    for (const culture of ['western', 'mixed'] as const) for (const occasion of OCCASIONS) {
      expect(isFlowerAllowed(lavender, culture, occasion)).toBe(false);
      expect(matchFlowers({ ...input, culture, occasion, message: 'Lavender 薰衣草 ラベンダー' }, 42).flowers).not.toContain('lavender');
    }
    expect(isFlowerAllowed(lavender, 'japanese', 'encouragement')).toBe(true);
    expect(isFlowerAllowed(lavender, 'chinese', 'encouragement')).toBe(true);
  });
});

describe('offline matching', () => {
  it('is reproducible for the same seed and meaningfully varies between seeds', () => {
    expect(matchFlowers(input, 42)).toEqual(matchFlowers(input, 42));
    const sets = new Set(Array.from({ length: 24 }, (_, seed) => matchFlowers(input, seed).flowers.join(',')));
    expect(sets.size).toBeGreaterThan(4);
  });

  it('gives relevance to an explicitly named eligible flower', () => {
    for (const [message, id] of [['I miss you. Forget-me-not, please.', 'forget-me-not'], ['请种一朵梅花，为你加油。', 'plum'], ['大好きなコスモスを贈ります。', 'cosmos']]) {
      expect(matchFlowers({ ...input, message, occasion: 'thinking' }, 9).flowers).toContain(id);
    }
  });

  it('cannot override a taboo by asking for the excluded species', () => {
    const result = matchFlowers({ ...input, message: 'White chrysanthemum 白菊 please', occasion: 'celebration' }, 12);
    expect(result.flowers).not.toContain('chrysanthemum');
  });

  it('matches gratitude, loss, and encouragement in each language', () => {
    const thanks = matchFlowers({ ...input, message: 'Thank you, mother, for your care.', occasion: 'gratitude' }, 42);
    expect(thanks.flowers).toContain('carnation');
    const hope = matchFlowers({ ...input, message: '寒冬中也要坚持，梅花为你加油。', occasion: 'encouragement' }, 42);
    expect(hope.flowers).toContain('plum');
    const memorial = matchFlowers({ ...input, message: '白菊を添えて、静かに偲ぶ。', occasion: 'memorial', culture: 'japanese' }, 42);
    expect(memorial.flowers).toContain('chrysanthemum');
  });

  it('produces 3 or 5 unique allowed flowers, annotations, and a localized note for every combination', () => {
    for (const locale of LOCALES) for (const culture of CULTURES) for (const occasion of OCCASIONS) {
      const result = matchFlowers({ ...input, locale, culture, occasion, message: 'A real message. 我想你。ありがとう。' }, 123);
      expect([3, 5]).toContain(result.flowers.length);
      expect(new Set(result.flowers).size).toBe(result.flowers.length);
      expect(result.reasons).toHaveLength(result.flowers.length);
      expect(result.source).toBe('offline');
      expect(result.note).toContain('A real message. 我想你。ありがとう。');
      expect(codePointLength(result.note)).toBeLessThanOrEqual(LIMITS.note);
      result.flowers.forEach((id, index) => {
        const flower = flowerById(id)!;
        expect(isFlowerAllowed(flower, culture, occasion)).toBe(true);
        expect(result.reasons[index]).toBe(meaningFor(flower, culture, locale));
      });
    }
  });

  it('shortens very long Unicode messages visibly without splitting surrogate pairs', () => {
    for (const locale of LOCALES) {
      const result = matchFlowers({ ...input, locale, message: '🌿ありがとうございます。'.repeat(180) }, 1);
      expect(codePointLength(result.note)).toBeLessThanOrEqual(LIMITS.note);
      expect(result.note).toContain('…');
      expect(result.note).not.toMatch(/\uFFFD/);
      expect(JSON.parse(JSON.stringify(result.note))).toBe(result.note);
      expect(Array.from(result.note).every((character) => character.length === 2 || !/[\uD800-\uDFFF]/.test(character))).toBe(true);
    }
  });

  it('uses the complete code-point note budget for supplementary-plane characters', () => {
    for (const locale of LOCALES) {
      const result = matchFlowers({ ...input, locale, message: '🌿'.repeat(LIMITS.message) }, 5);
      expect(codePointLength(result.note)).toBe(LIMITS.note);
      expect(result.note.length).toBeGreaterThan(LIMITS.note);
      expect(result.note.endsWith('…”')).toBe(true);
    }
  });

  it('matches a relevant flower near the code-point end of an emoji-heavy message', () => {
    const result = matchFlowers({ ...input, message: `${'🌿'.repeat(1100)} Plum blossom`, occasion: 'encouragement' }, 42);
    expect(result.flowers).toContain('plum');
  });

  it('keeps empty input useful without claiming to have analyzed a message', () => {
    const result = matchFlowers({ ...input, message: '' }, 0);
    expect(result.note).toBe('A little garden for a very real thank-you.');
    expect(result.flowers.length).toBeGreaterThanOrEqual(3);
  });
});
