import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isNightHour } from '../src/flora-grow/lighting';
const styles = readFileSync(resolve(process.cwd(), 'src/style.css'), 'utf8');

function luminance(color: string): number {
  const values = color.startsWith('#')
    ? color.slice(1).match(/.{2}/g)!.map((part) => parseInt(part, 16))
    : color.match(/[\d.]+/g)!.slice(0, 3).map(Number);
  const channels = values.map((value) => {
    const normalized = value / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrast(first: string, second: string): number {
  const one = luminance(first);
  const two = luminance(second);
  return (Math.max(one, two) + 0.05) / (Math.min(one, two) + 0.05);
}

describe('readable garden labels and secondary copy', () => {
  let style: HTMLStyleElement;
  beforeEach(() => {
    style = document.createElement('style');
    style.textContent = styles;
    document.head.append(style);
  });
  afterEach(() => { style.remove(); document.body.replaceChildren(); });

  it('uses opaque AA-contrast label surfaces in both day and night modes', () => {
    const frame = document.createElement('div');
    document.body.append(frame);
    for (const className of ['garden-frame', 'garden-frame is-night']) {
      frame.className = className;
      const computed = getComputedStyle(frame);
      const foreground = computed.getPropertyValue('--garden-label-ink').trim();
      const background = computed.getPropertyValue('--garden-label-bg').trim();
      expect(foreground).toMatch(/^#[\da-f]{6}$/i);
      expect(background).toMatch(/^#[\da-f]{6}$/i);
      expect(contrast(foreground, background)).toBeGreaterThanOrEqual(4.5);
    }
    const labels = Array.from(style.sheet!.cssRules).find((rule) => 'selectorText' in rule && (rule as CSSStyleRule).selectorText === '.garden-topline, .garden-bottomline') as CSSStyleRule;
    expect(labels.style.getPropertyValue('color')).toBe('var(--garden-label-ink)');
    expect(labels.style.getPropertyValue('background')).toBe('var(--garden-label-bg)');
  });

  it('keeps secondary text readable on all paper surfaces used by forms and notes', () => {
    for (const className of ['quiet-note', 'field-hint', 'field-meta', 'letter-signature', 'site-footer', 'ai-reasons-notice']) {
      const element = document.createElement('p');
      element.className = className;
      document.body.append(element);
      const foreground = getComputedStyle(element).color;
      for (const background of ['#f5f1e9', '#fbf8f1', '#fffdf7', '#efeee3', '#e9eddf']) {
        expect(contrast(foreground, background), `${className} on ${background}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('keeps input placeholder text readable without opacity-based fading', () => {
    const rule = Array.from(style.sheet!.cssRules).find((item) => 'selectorText' in item && (item as CSSStyleRule).selectorText === 'textarea::placeholder, input::placeholder') as CSSStyleRule;
    expect(rule.style.opacity).toBe('1');
    expect(contrast(rule.style.color, '#fffdf7')).toBeGreaterThanOrEqual(4.5);
  });

  it('does not reintroduce 7–10px copy anywhere in the stylesheet', () => {
    const sizes = Array.from(styles.matchAll(/font-size:\s*([\d.]+)px/g), (match) => Number(match[1]));
    expect(sizes.length).toBeGreaterThan(30);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(11);
  });

  it('sets baseline and dialog button targets to at least 44px', () => {
    const rules = Array.from(style.sheet!.cssRules).filter((rule) => 'selectorText' in rule) as CSSStyleRule[];
    const baseline = rules.find((rule) => rule.selectorText === 'button' && rule.style.getPropertyValue('min-height'))!;
    expect(parseFloat(baseline.style.getPropertyValue('min-height'))).toBeGreaterThanOrEqual(44);
    expect(parseFloat(baseline.style.getPropertyValue('min-width'))).toBeGreaterThanOrEqual(44);
    const dialog = rules.find((rule) => rule.selectorText === '.dialog-heading .secondary')!;
    expect(parseFloat(dialog.style.getPropertyValue('min-height'))).toBeGreaterThanOrEqual(44);
  });

  it('explicitly overrides both mobile iOS zoom regressions and the library touch target', () => {
    const mobile = Array.from(style.sheet!.cssRules).find((rule) => 'conditionText' in rule && (rule as CSSMediaRule).conditionText === '(max-width: 740px)') as CSSMediaRule;
    const rules = Array.from(mobile.cssRules) as CSSStyleRule[];
    const fields = rules.find((rule) => rule.selectorText === '#locale, #share-url')!;
    expect(parseFloat(fields.style.getPropertyValue('font-size'))).toBeGreaterThanOrEqual(16);
    const regular = rules.find((rule) => rule.selectorText?.startsWith('input:not('))!;
    expect(parseFloat(regular.style.getPropertyValue('font-size'))).toBeGreaterThanOrEqual(16);
    const library = rules.find((rule) => rule.selectorText === '.library-button')!;
    expect(parseFloat(library.style.getPropertyValue('min-width'))).toBeGreaterThanOrEqual(44);
    expect(parseFloat(library.style.getPropertyValue('min-height'))).toBeGreaterThanOrEqual(44);
  });

  it('keeps text fields at 16px outside narrow media queries for landscape phones and tablets', () => {
    const rules = Array.from(style.sheet!.cssRules).filter((rule) => 'selectorText' in rule) as CSSStyleRule[];
    const regular = rules.find((rule) => rule.selectorText.startsWith('input:not('))!;
    const language = rules.find((rule) => rule.selectorText === '.language-picker select')!;
    const share = rules.find((rule) => rule.selectorText === '#share-url')!;
    for (const rule of [regular, language, share]) {
      expect(parseFloat(rule.style.getPropertyValue('font-size'))).toBeGreaterThanOrEqual(16);
    }
  });
});

describe('shared local night boundary', () => {
  it('switches at 19:00 and 06:00 consistently for overlays and both renderers', () => {
    for (const hour of [0, 5, 5.999, 19, 23, 23.999]) expect(isNightHour(hour)).toBe(true);
    for (const hour of [6, 12, 18, 18.999]) expect(isNightHour(hour)).toBe(false);
  });

  it('normalizes wrapped hour values and safely handles non-finite input', () => {
    expect(isNightHour(24)).toBe(true);
    expect(isNightHour(-1)).toBe(true);
    expect(isNightHour(30)).toBe(false);
    expect(isNightHour(NaN)).toBe(false);
    expect(isNightHour(Infinity)).toBe(false);
  });
});
