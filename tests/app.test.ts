import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GardenOptions } from '../src/flora-grow/types';
import { ageInDays } from '../src/flora-grow/growth';

vi.mock('../src/flora-grow', () => ({
  ageInDays,
  createGarden: vi.fn((host: HTMLElement, _options: GardenOptions) => {
    const canvas = document.createElement('canvas');
    host.append(canvas);
    return { canvas, isFallback: false, update: vi.fn(), render: vi.fn(), capture: vi.fn(() => canvas), dispose: vi.fn(() => canvas.remove()) };
  }),
}));

vi.mock('../src/core/export', () => ({
  canRecordWebM: vi.fn(() => false),
  exportPoster: vi.fn(async () => new Blob(['png'], { type: 'image/png' })),
  exportFrames: vi.fn(async () => new Blob(['frames'], { type: 'application/zip' })),
  exportVideo: vi.fn(async () => new Blob(['video'], { type: 'video/webm' })),
}));

import { SlowBloomApp } from '../src/app';
import { createGarden } from '../src/flora-grow';
import { decodeGift, encodeGift } from '../src/core/share';
import { loadSettings, saveSettings } from '../src/providers';
import { t } from '../src/i18n';
import type { Gift } from '../src/types';

const gift: Gift = { v: 1, flowers: ['sunflower', 'cosmos', 'freesia'], pot: 'celadon', seed: 42,
  sentAt: Date.UTC(2026, 11, 1), note: 'A small note for you. ありがとう。', locale: 'en',
  culture: 'mixed', occasion: 'gratitude', recipient: 'Friend', sender: 'A gardener' };

let app: SlowBloomApp | undefined;
let root: HTMLElement;

function element<T extends HTMLElement = HTMLElement>(selector: string): T {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`Test element missing: ${selector}`);
  return found;
}

function click(selector: string): void { element(selector).click(); }

function enter(selector: string, value: string, event = 'input'): void {
  const input = element<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(selector);
  input.value = value;
  input.dispatchEvent(new Event(event, { bubbles: true }));
}

function compose(message = 'Thank you for the little kindnesses.'): void {
  click('[data-action="create"]');
  enter('#message', message);
  enter('#recipient', 'A friend');
  enter('#sender', 'A gardener');
  element<HTMLFormElement>('#compose-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 11, 7, 10));
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network must not be used in offline UI tests')));
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US']);
  vi.stubGlobal('scrollTo', vi.fn());
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
  localStorage.clear();
  history.replaceState(null, '', '/slow-bloom-house/');
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
  vi.mocked(createGarden).mockClear();
});

afterEach(() => {
  app?.dispose();
  app = undefined;
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/slow-bloom-house/');
});

describe('offline sender and recipient flows', () => {
  it('composes, reviews, seals, and opens a gift without keys or any network request', () => {
    app = new SlowBloomApp(root);
    compose();
    expect(element('main').className).toBe('view-review');
    expect(vi.mocked(createGarden).mock.calls.at(-1)?.[1].ageDays).toBe(0);
    expect(element<HTMLTextAreaElement>('#note').value).toContain('Thank you for the little kindnesses.');
    enter('#note', 'Our edited little letter. 谢谢 🌿');
    const pot = element<HTMLInputElement>('input[name="pot"][value="celadon"]');
    pot.checked = true;
    pot.dispatchEvent(new Event('change', { bubbles: true }));
    click('#seal');
    const url = new URL(element<HTMLInputElement>('#share-url').value);
    const decoded = decodeGift(url.hash);
    expect(decoded.note).toBe('Our edited little letter. 谢谢 🌿');
    expect(decoded.sender).toBe('A gardener');
    expect(decoded.recipient).toBe('A friend');
    expect(decoded.pot).toBe('celadon');
    expect(decoded.sentAt).toBe(Date.now());
    expect(decoded.flowers.length).toBeGreaterThanOrEqual(3);
    expect(localStorage.length).toBe(0);
    app.dispose();
    history.replaceState(null, '', url);
    app = new SlowBloomApp(root);
    expect(element('main').className).toBe('view-receive');
    expect(element('blockquote').textContent).toBe(decoded.note);
    expect(root.querySelector('#api-key')).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('does not reset the timestamp by sealing an unchanged link twice', () => {
    app = new SlowBloomApp(root);
    compose();
    click('#seal');
    const first = element<HTMLInputElement>('#share-url').value;
    vi.advanceTimersByTime(5000);
    click('#seal');
    expect(element<HTMLInputElement>('#share-url').value).toBe(first);
    enter('#note', 'A revised note');
    expect(element('#share-panel').hidden).toBe(true);
    click('#seal');
    const revised = decodeGift(new URL(element<HTMLInputElement>('#share-url').value).hash);
    expect(revised.sentAt).toBe(Date.now());
    expect(revised.note).toBe('A revised note');
  });

  it('preserves the compose draft when changing the interface language', () => {
    app = new SlowBloomApp(root);
    click('[data-action="create"]');
    enter('#message', 'An unfinished letter. 你好。');
    enter('#recipient', '友人');
    enter('#culture', 'japanese', 'change');
    enter('#locale', 'zh-Hant', 'change');
    expect(document.documentElement.lang).toBe('zh-Hant');
    expect(element<HTMLTextAreaElement>('#message').value).toBe('An unfinished letter. 你好。');
    expect(element<HTMLInputElement>('#recipient').value).toBe('友人');
    expect(element<HTMLSelectElement>('#culture').value).toBe('japanese');
    expect(element('h1').textContent).toBe(t('zh-Hant', 'composeTitle'));
  });

  it('pins the received locale, and allows changing the UI without rewriting the gift', () => {
    const hash = `#${encodeGift({ ...gift, locale: 'ja' })}`;
    history.replaceState(null, '', `/slow-bloom-house/${hash}`);
    app = new SlowBloomApp(root);
    expect(document.documentElement.lang).toBe('ja');
    expect(element('h1').textContent).toBe(t('ja', 'recipientTitle'));
    enter('#locale', 'zh-Hans', 'change');
    expect(document.documentElement.lang).toBe('zh-Hans');
    expect(location.hash).toBe(hash);
    expect(decodeGift(location.hash).locale).toBe('ja');
    expect(element('blockquote').textContent).toBe(gift.note);
  });

  it('renders hostile shared notes and display names as plain text', () => {
    const note = '<img src=x onerror="alert(1)"><script>void 0</script> & 花';
    const recipient = '<svg onload="alert(1)">';
    history.replaceState(null, '', `/slow-bloom-house/#${encodeGift({ ...gift, note, recipient, sender: '<b>not markup</b>' })}`);
    app = new SlowBloomApp(root);
    expect(element('blockquote').textContent).toBe(note);
    expect(root.querySelector('img')).toBeNull();
    expect(root.querySelector('script')).toBeNull();
    expect(root.querySelector('[onload], [onerror]')).toBeNull();
    expect(element('.recipient-heading .eyebrow').textContent).toContain(recipient);
    expect(element('.received-note .letter-signature').textContent).toContain('<b>not markup</b>');
  });

  it('offers a recoverable invalid-link screen instead of making a request', () => {
    history.replaceState(null, '', '/slow-bloom-house/#bloom1.broken');
    app = new SlowBloomApp(root);
    expect(element('main').className).toBe('view-invalid');
    expect(vi.mocked(createGarden)).not.toHaveBeenCalled();
    click('.invalid-link [data-action="home"]');
    expect(element('main').className).toBe('view-home');
    expect(location.hash).toBe('');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('labels the demo and keeps growth previews separate from real time', () => {
    app = new SlowBloomApp(root);
    click('[data-action="demo"]');
    expect(element('.demo-banner').textContent).toContain('DEMO');
    expect(element('#preview-state').textContent).toBe(t('en', 'realGrowth'));
    const initialAge = Number(element<HTMLInputElement>('#growth-age').value);
    expect(initialAge).toBe(7);
    click('[data-age="18"]');
    expect(element<HTMLInputElement>('#growth-age').value).toBe('18');
    expect(element('#preview-state').textContent).toBe(t('en', 'previewLabel'));
    click('#reset-time');
    expect(Number(element<HTMLInputElement>('#growth-age').value)).toBe(initialAge);
    expect(element('#reset-time').hidden).toBe(true);
    expect(location.hash).toBe('');
  });

  it('keeps a future gift at day zero with an explanatory message', () => {
    history.replaceState(null, '', `/slow-bloom-house/#${encodeGift({ ...gift, sentAt: Date.now() + 86400000 })}`);
    app = new SlowBloomApp(root);
    expect(element<HTMLInputElement>('#growth-age').value).toBe('0');
    expect(element('.notice').textContent).toBe(t('en', 'futureClock'));
  });

  it('never reuses a stored key for another provider and clears it in one click', () => {
    saveSettings({ provider: 'openai', model: 'model', key: 'credential-sentinel-for-test', baseUrl: 'https://api.openai.com/v1' });
    app = new SlowBloomApp(root);
    click('[data-action="create"]');
    click('#use-ai');
    expect(element<HTMLInputElement>('#api-key').value).toBe('credential-sentinel-for-test');
    enter('#provider', 'gemini', 'change');
    expect(element<HTMLInputElement>('#api-key').value).toBe('');
    expect(loadSettings().key).toBe('');
    enter('#api-key', 'another-test-sentinel');
    click('#forget-key');
    expect(element<HTMLInputElement>('#api-key').value).toBe('');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('skips to content without turning a recipient fragment into an invalid gift', () => {
    const hash = `#${encodeGift(gift)}`;
    history.replaceState(null, '', `/slow-bloom-house/${hash}`);
    app = new SlowBloomApp(root);
    click('.skip-link');
    expect(document.activeElement).toBe(element('main'));
    expect(location.hash).toBe(hash);
    expect(element('main').className).toBe('view-receive');
  });

  it('requires explicit AI consent and reveals an offline fallback when a request fails', async () => {
    app = new SlowBloomApp(root);
    click('[data-action="create"]');
    enter('#message', 'This letter has not yet been approved for sending.');
    click('#use-ai');
    enter('#api-key', 'credential-sentinel-for-test');
    const submit = () => element<HTMLFormElement>('#compose-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    submit();
    expect(fetch).not.toHaveBeenCalled();
    expect(element('#compose-error').textContent).toBe(t('en', 'keyRequired'));
    click('#ai-consent');
    submit();
    await vi.advanceTimersByTimeAsync(0);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(element('main').className).toBe('view-review');
    expect(element('.notice').textContent).toContain(t('en', 'fallback'));
    expect(element('.fallback-detail').dataset.errorCode).toBe('cors_or_network');
    expect(element('.fallback-detail').textContent).toContain(t('en', 'errorNetwork'));
    expect(element<HTMLTextAreaElement>('#note').value).toContain('This letter has not yet been approved for sending.');
  });

  it('preserves the draft when changing language cancels an in-flight AI request', async () => {
    vi.mocked(fetch).mockImplementation(() => new Promise(() => {}));
    app = new SlowBloomApp(root);
    click('[data-action="create"]');
    enter('#message', 'Please keep these words while I change the language.');
    enter('#recipient', 'Recipient');
    enter('#culture', 'japanese', 'change');
    click('#use-ai');
    enter('#api-key', 'credential-sentinel-for-test');
    click('#ai-consent');
    element<HTMLFormElement>('#compose-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(element<HTMLInputElement>('#message').disabled).toBe(true);
    enter('#locale', 'ja', 'change');
    await vi.advanceTimersByTimeAsync(0);
    expect(element('main').className).toBe('view-compose');
    expect(document.documentElement.lang).toBe('ja');
    expect(element<HTMLTextAreaElement>('#message').value).toBe('Please keep these words while I change the language.');
    expect(element<HTMLInputElement>('#recipient').value).toBe('Recipient');
    expect(element<HTMLSelectElement>('#culture').value).toBe('japanese');
    expect(element<HTMLInputElement>('#message').disabled).toBe(false);
    expect((vi.mocked(fetch).mock.calls[0][1]?.signal as AbortSignal).aborted).toBe(true);
  });
});
