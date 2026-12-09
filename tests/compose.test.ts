import { afterEach, describe, expect, it, vi } from 'vitest';
import { validateCompose } from '../src/core/compose';
import { copyText, escapeHtml, query, safeText } from '../src/ui/dom';
import { CULTURES, LIMITS, LOCALES, OCCASIONS, type ComposeInput } from '../src/types';

const input: ComposeInput = { message: 'A thoughtful letter.', recipient: 'A friend', sender: '', culture: 'mixed', occasion: 'gratitude', locale: 'en' };

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); document.body.innerHTML = ''; });

describe('composition validation', () => {
  it('accepts every supported locale, culture, and occasion', () => {
    for (const locale of LOCALES) for (const culture of CULTURES) for (const occasion of OCCASIONS) {
      expect(validateCompose({ ...input, locale, culture, occasion })).toEqual({ ...input, locale, culture, occasion });
    }
  });

  it('trims outer whitespace while preserving paragraphs and original wording', () => {
    const original = { ...input, message: '  谢谢你。\n\nThank you.  ', recipient: '  友  ', sender: '  ' };
    expect(validateCompose(original)).toEqual({ ...original, message: '谢谢你。\n\nThank you.', recipient: '友', sender: '' });
    expect(original.message.startsWith('  ')).toBe(true);
  });

  it('rejects empty messages, overlong fields, and unsupported choices', () => {
    expect(() => validateCompose({ ...input, message: ' \n\t ' })).toThrow('message');
    expect(() => validateCompose({ ...input, message: 'x'.repeat(LIMITS.message + 1) })).toThrow('message');
    expect(() => validateCompose({ ...input, recipient: '友'.repeat(LIMITS.name + 1) })).toThrow('name');
    expect(() => validateCompose({ ...input, sender: 'x'.repeat(LIMITS.name + 1) })).toThrow('name');
    for (const update of [{ culture: 'unsupported' }, { occasion: 'unsupported' }, { locale: 'unsupported' }]) {
      expect(() => validateCompose({ ...input, ...update } as ComposeInput)).toThrow('choice');
    }
  });

  it('counts complete Unicode code points at the length limit', () => {
    expect(validateCompose({ ...input, message: '🌿'.repeat(LIMITS.message) }).message).toHaveLength(LIMITS.message * 2);
    expect(validateCompose({ ...input, recipient: '🌸'.repeat(LIMITS.name) }).recipient).toHaveLength(LIMITS.name * 2);
    expect(() => validateCompose({ ...input, message: '🌿'.repeat(LIMITS.message + 1) })).toThrow('message');
  });
});

describe('safe UI helpers', () => {
  it('escapes both text and quoted attribute contexts, preserving Unicode', () => {
    const unsafe = '<img src=x onerror="boom()"> & \'花\' 🌿';
    const host = document.createElement('div');
    host.innerHTML = `<p>${escapeHtml(unsafe)}</p><input value="${escapeHtml(unsafe)}">`;
    expect(host.querySelector('p')?.textContent).toBe(unsafe);
    expect(host.querySelector('input')?.value).toBe(unsafe);
    expect(host.querySelector('img')).toBeNull();
    expect(escapeHtml(123)).toBe('123');
  });

  it('clips strings by code point without broken surrogate pairs', () => {
    expect(safeText('  🌿你好🌼  ', 3)).toBe('🌿你好');
    expect(safeText('  plain text  ', 20)).toBe('plain text');
    expect(safeText('anything', 0)).toBe('');
  });

  it('queries inside the supplied root and reports a missing element', () => {
    document.body.innerHTML = '<p id="outside"></p><section><p id="inside"></p></section>';
    const section = query('section');
    expect(query('#inside', section).id).toBe('inside');
    expect(() => query('#outside', section)).toThrow('Missing element: #outside');
  });

  it('copies through the platform clipboard when permitted', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    expect(await copyText('a link with 🌿')).toBe(true);
    expect(writeText).toHaveBeenCalledExactlyOnceWith('a link with 🌿');
  });

  it('returns a manual-copy fallback for an absent or blocked clipboard', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
    expect(await copyText('link')).toBe(false);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } });
    expect(await copyText('link')).toBe(false);
  });
});
