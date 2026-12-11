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
  canRecordWebM: vi.fn(() => true),
  exportPoster: vi.fn(), exportFrames: vi.fn(), exportVideo: vi.fn(),
}));
vi.mock('../src/ui/dom', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/ui/dom')>(),
  downloadBlob: vi.fn(),
}));

import { SlowBloomApp } from '../src/app';
import { createGarden } from '../src/flora-grow';
import { exportFrames, exportPoster, exportVideo } from '../src/core/export';
import { decodeGift, encodeGift } from '../src/core/share';
import { codePointLength } from '../src/core/text';
import { allowedFlowers } from '../src/core/floriography';
import { loadSettings, saveSettings } from '../src/providers';
import { downloadBlob } from '../src/ui/dom';
import { t } from '../src/i18n';
import { LIMITS, type Gift } from '../src/types';

let root: HTMLElement;
let app: SlowBloomApp | undefined;
const SENTINEL = 'non-credential-test-marker';
const flowers = allowedFlowers('mixed', 'gratitude').slice(0, 3).map((flower) => flower.id);
const responseNote = 'A little care goes a long way. 🌿';
const reasons = ['Your patience deserves a gentle thank-you.', 'For the quiet way you keep showing up.', 'A small sign of warm friendship.'];

function el<T extends HTMLElement = HTMLElement>(selector: string): T {
  const found = root.querySelector<T>(selector);
  if (!found) throw new Error(`Test element missing: ${selector}`);
  return found;
}
function click(selector: string): void { el(selector).click(); }
function enter(selector: string, value: string, event = 'input'): void {
  const input = el<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(selector);
  input.value = value;
  input.dispatchEvent(new Event(event, { bubbles: true }));
}
function submit(): void { el<HTMLFormElement>('#compose-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }
async function flush(): Promise<void> { await vi.advanceTimersByTimeAsync(0); }
function mount(): void { app = new SlowBloomApp(root); }
function startCompose(): void { mount(); click('[data-action="create"]'); enter('#message', 'Thank you for your patient kindness.'); }
function useAI(): void { click('#use-ai'); enter('#api-key', SENTINEL); click('#ai-consent'); }
function providerResponse(note = responseNote, outputReasons = reasons): Response {
  return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ flowers, note, reasons: outputReasons }) } }] }), { status: 200, headers: { 'content-type': 'application/json' } });
}
async function aiReview(): Promise<void> { startCompose(); useAI(); submit(); await flush(); expect(el('main').className).toBe('view-review'); }
function sampleGift(sentAt = Date.now()): Gift {
  return { v: 1, flowers, pot: 'terracotta', seed: 91, sentAt, note: 'A letter for today.', locale: 'en', culture: 'mixed', occasion: 'gratitude', recipient: 'Friend', sender: 'Sender' };
}
function openRecipient(gift = sampleGift()): void {
  history.replaceState(null, '', `/slow-bloom-house/#${encodeGift(gift)}`);
  mount();
}
function backdrop(dialog: HTMLDialogElement): void {
  dialog.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: -10, clientY: -10 }));
}
function escapeDialog(dialog: HTMLDialogElement): void {
  // Native browsers close an uncancelled dialog after their Escape-generated cancel event.
  if (dialog.dispatchEvent(new Event('cancel', { cancelable: true }))) dialog.close();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 9, 10, 0, 0));
  vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockImplementation(async () => providerResponse()));
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['en-US']);
  vi.stubGlobal('scrollTo', vi.fn());
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn().mockResolvedValue(undefined) } });
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { configurable: true, value: vi.fn() });
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.open = true; } });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.open = false; this.dispatchEvent(new Event('close')); } });
  localStorage.clear();
  history.replaceState(null, '', '/slow-bloom-house/');
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById('app')!;
  vi.mocked(createGarden).mockClear();
  vi.mocked(downloadBlob).mockClear();
  vi.mocked(exportPoster).mockReset().mockResolvedValue(new Blob(['poster'], { type: 'image/png' }));
  vi.mocked(exportFrames).mockReset().mockResolvedValue(new Blob(['frames'], { type: 'application/zip' }));
  vi.mocked(exportVideo).mockReset().mockResolvedValue(new Blob(['video'], { type: 'video/webm' }));
});
afterEach(() => {
  app?.dispose(); app = undefined;
  vi.clearAllTimers(); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/slow-bloom-house/');
});

describe('explicit AI consent and session credentials', () => {
  it('keeps a saved credential out of HTML and an inactive input, then fills only its property on opt-in', () => {
    saveSettings({ provider: 'openai', model: 'test-model', key: SENTINEL, baseUrl: 'https://api.openai.com/v1' });
    startCompose();
    expect(el<HTMLInputElement>('#api-key').value).toBe('');
    expect(el('#api-key').hasAttribute('value')).toBe(false);
    expect(root.innerHTML).not.toContain(SENTINEL);
    click('#use-ai');
    expect(el<HTMLInputElement>('#api-key').value).toBe(SENTINEL);
    expect(el('#api-key').hasAttribute('value')).toBe(false);
    expect(root.innerHTML).not.toContain(SENTINEL);
    click('#use-ai');
    expect(el<HTMLInputElement>('#api-key').value).toBe('');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('does not write localStorage for offline provider changes or forgetting an absent key', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    startCompose();
    enter('#provider', 'gemini', 'change');
    enter('#provider', 'openai', 'change');
    click('#forget-key');
    submit();
    expect(el('main').className).toBe('view-review');
    expect(setItem).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('sends only after consent and uses session-only credentials by default', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    startCompose(); click('#use-ai'); enter('#api-key', SENTINEL);
    expect(el<HTMLInputElement>('#remember-key').checked).toBe(false);
    expect(el('#request-preview').textContent).not.toContain(SENTINEL);
    submit();
    expect(fetch).not.toHaveBeenCalled();
    expect(el('#compose-error').hidden).toBe(false);
    click('#ai-consent'); submit(); await flush();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(el<HTMLTextAreaElement>('#note').value).toBe(responseNote);
    expect(setItem).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
  });

  it('persists only after remember-key opt-in and removes that key when unchecked', async () => {
    startCompose(); useAI(); click('#remember-key'); submit(); await flush();
    expect(loadSettings().key).toBe(SENTINEL);
    click('#edit-message');
    expect(el<HTMLInputElement>('#remember-key').checked).toBe(true);
    click('#remember-key');
    expect(loadSettings().key).toBe('');
    expect(el<HTMLInputElement>('#api-key').value).toBe(SENTINEL);
  });

  it('sends exactly the previewed prompt even when the draft has surrounding whitespace', async () => {
    startCompose(); useAI();
    enter('#message', '  A quiet thank-you. 🌿\n\n');
    const preview = el('#request-preview').textContent;
    click('#ai-consent'); submit(); await flush();
    const body = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body)) as { messages: Array<{ content: string }> };
    expect(body.messages[0].content).toBe(preview);
    expect(el('main').className).toBe('view-review');
  });

  it('shows safe personalized AI reasons in review without adding them to the gift link', async () => {
    const unsafeReasons = ['<img src=x onerror="fail()"> A sincere thank-you.', reasons[1], reasons[2]];
    vi.mocked(fetch).mockImplementation(async () => providerResponse(responseNote, unsafeReasons));
    await aiReview();
    const renderedReasons = [...root.querySelectorAll('.ai-reason')];
    expect(renderedReasons).toHaveLength(unsafeReasons.length);
    renderedReasons.forEach((element, index) => expect(element.textContent).toContain(unsafeReasons[index]));
    expect(root.querySelector('img')).toBeNull();
    expect(el('.ai-reasons-notice').textContent?.trim()).not.toBe('');
    click('#seal');
    const link = new URL(el<HTMLInputElement>('#share-url').value);
    expect(decodeGift(link.hash).note).toBe(responseNote);
    expect('reasons' in decodeGift(link.hash)).toBe(false);
    app?.dispose(); history.replaceState(null, '', link); mount();
    expect(root.querySelector('.ai-reason')).toBeNull();
    expect(el('.flower-notes').textContent).not.toContain(unsafeReasons[0]);
  });

  it('requires a fresh preview and consent for every AI regeneration, including a new locale', async () => {
    await aiReview();
    enter('#locale', 'ja', 'change');
    click('#regenerate');
    expect(el<HTMLDialogElement>('#regenerate-dialog').open).toBe(true);
    expect(el('#regenerate-preview').textContent).toContain('"locale": "ja"');
    expect(el('#regenerate-preview').closest('details')).toBeNull();
    expect(el<HTMLInputElement>('#regenerate-consent').checked).toBe(false);
    expect(el<HTMLButtonElement>('#regenerate-confirm').disabled).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
    click('#cancel-regenerate');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(el('#regenerate'));
    click('#regenerate'); click('#regenerate-consent'); click('#regenerate-confirm'); await flush();
    expect(fetch).toHaveBeenCalledTimes(2);
    const requestBody = JSON.parse(String(vi.mocked(fetch).mock.calls[1][1]?.body)) as { messages: Array<{ content: string }> };
    expect(requestBody.messages.map((message) => message.content).join('\n')).toContain('"locale": "ja"');
    click('#regenerate');
    expect(el<HTMLInputElement>('#regenerate-consent').checked).toBe(false);
    expect(el<HTMLButtonElement>('#regenerate-confirm').disabled).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('cancels review regeneration without replacing the old note, seed, or share URL', async () => {
    await aiReview(); click('#seal');
    const prior = el<HTMLInputElement>('#share-url').value;
    vi.mocked(fetch).mockImplementation(() => new Promise(() => {}));
    click('#regenerate'); click('#regenerate-consent'); click('#regenerate-confirm');
    expect(el('#cancel-request').hidden).toBe(false);
    expect(el<HTMLButtonElement>('#seal').disabled).toBe(true);
    click('#cancel-request'); await flush();
    expect(el<HTMLTextAreaElement>('#note').value).toBe(responseNote);
    expect(el<HTMLInputElement>('#share-url').value).toBe(prior);
    expect(el<HTMLButtonElement>('#seal').disabled).toBe(false);
    expect(el('#cancel-request').hidden).toBe(true);
    expect((vi.mocked(fetch).mock.calls[1][1]?.signal as AbortSignal).aborted).toBe(true);
    click('#seal');
    expect(el<HTMLInputElement>('#share-url').value).toBe(prior);
  });

  it('regenerates an offline arrangement without a provider request', () => {
    startCompose(); submit();
    expect(el('main').className).toBe('view-review');
    click('#regenerate');
    expect(el('main').className).toBe('view-review');
    expect(el<HTMLDialogElement>('#regenerate-dialog').open).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('reports an invalid custom endpoint in place without silently generating an offline replacement', () => {
    startCompose(); click('#use-ai'); enter('#provider', 'custom', 'change');
    enter('#model', 'test-model'); enter('#api-key', SENTINEL);
    enter('#endpoint', 'https://example.org/v1/chat/completions/'); click('#ai-consent'); submit();
    expect(el('main').className).toBe('view-compose');
    expect(el('#compose-error').textContent).toBe(t('en', 'errorConfig'));
    expect(fetch).not.toHaveBeenCalled();
    enter('#endpoint', 'https://example.org/v1');
    expect(el('#compose-error').hidden).toBe(true);
  });

  it('shows safe error categories without upstream response text or credentials', async () => {
    vi.mocked(fetch).mockImplementation(async () => new Response(`Upstream private details: ${SENTINEL}`, { status: 401 }));
    await aiReview();
    expect(el('.fallback-detail').dataset.errorCode).toBe('auth');
    expect(root.textContent).not.toContain(SENTINEL);
    expect(root.textContent).not.toContain('Upstream private details');
    expect(root.querySelector('.ai-reason')).toBeNull();
  });
});

describe('dialogs, announcements, and time controls', () => {
  it('filters the flower library by multilingual names and restores all cards when cleared', () => {
    mount();
    click('[data-action="library"]');
    const dialog = el<HTMLDialogElement>('#library-dialog');
    const visibleCards = () => [...dialog.querySelectorAll('article:not([hidden]) h3')].map((heading) => heading.textContent);
    const initial = visibleCards();
    expect(initial).toHaveLength(36);
    enter('#library-search', '  向日葵  ');
    expect(visibleCards()).toEqual(['Dwarf sunflower']);
    enter('#library-search', 'ＨＥＬＩＡＮＴＨＵＳ');
    expect(visibleCards()).toEqual(['Dwarf sunflower']);
    enter('#library-search', 'no-such-flower');
    expect(visibleCards()).toEqual([]);
    expect(el('#library-empty').textContent).toBe(t('en', 'libraryEmpty'));
    enter('#library-search', '   ');
    expect(visibleCards()).toEqual(initial);
    expect(el('#library-empty').textContent).toBe('');
  });

  it('keeps backdrop dismissal working after internal clicks and repeated library openings', () => {
    mount();
    for (let round = 0; round < 3; round++) {
      click('[data-action="library"]');
      const dialog = el<HTMLDialogElement>('#library-dialog');
      expect(dialog.open).toBe(true);
      click('#library-dialog h3');
      click('#library-dialog p');
      expect(dialog.open).toBe(true);
      backdrop(dialog);
      expect(dialog.open).toBe(false);
      expect(document.activeElement).toBe(el('[data-action="library"]'));
    }
    click('[data-action="library"]');
    escapeDialog(el<HTMLDialogElement>('#library-dialog'));
    expect(document.activeElement).toBe(el('[data-action="library"]'));
  });

  it('re-announces identical copy messages and clears them automatically', async () => {
    startCompose(); submit(); click('#seal'); click('#copy-link'); await flush();
    await vi.advanceTimersByTimeAsync(50);
    expect(el('#status').textContent).toBe(t('en', 'copied'));
    click('#copy-link'); await flush();
    expect(el('#status').textContent).toBe('');
    await vi.advanceTimersByTimeAsync(50);
    expect(el('#status').textContent).toBe(t('en', 'copied'));
    await vi.advanceTimersByTimeAsync(5000);
    expect(el('#status').textContent).toBe('');
  });

  it.each(['note', 'pot'])('returns to the arrangement step when the sealed %s changes', (field) => {
    startCompose(); submit(); click('#seal');
    const steps = [...root.querySelectorAll('.steps li')];
    expect(el('.steps [aria-current]')).toBe(steps[2]);
    if (field === 'note') enter('#note', 'A revised note.');
    else click('input[name="pot"][value="celadon"]');
    expect(el('#share-panel').hidden).toBe(true);
    expect([...root.querySelectorAll('.steps [aria-current]')]).toEqual([steps[1]]);
    click('#seal');
    expect(el('.steps [aria-current]')).toBe(el('.steps li:last-child'));
  });

  it.each(['navigation', 'editing'])('ignores a rejected clipboard write after %s', async (action) => {
    let rejectCopy!: (reason: Error) => void;
    vi.mocked(navigator.clipboard.writeText).mockImplementationOnce(() => new Promise<void>((_resolve, reject) => { rejectCopy = reject; }));
    startCompose(); submit(); click('#seal'); click('#copy-link');
    if (action === 'navigation') click('#edit-message');
    else enter('#note', 'A revised note.');
    rejectCopy(new Error('Clipboard denied'));
    await vi.advanceTimersByTimeAsync(50);
    expect(el('#status').textContent).toBe('');
  });

  it('selects the current link for manual copying when clipboard access is denied', async () => {
    vi.mocked(navigator.clipboard.writeText).mockRejectedValueOnce(new Error('Clipboard denied'));
    startCompose(); submit(); click('#seal');
    const field = el<HTMLInputElement>('#share-url');
    field.setSelectionRange(0, 0);
    el('#copy-link').focus();
    click('#copy-link');
    await vi.advanceTimersByTimeAsync(50);
    expect(document.activeElement).toBe(field);
    expect(field.selectionEnd).toBe(field.value.length);
    expect(el('#status').textContent).toBe(t('en', 'manualCopy'));
  });

  it('cleans announcement timers on navigation and dispose', async () => {
    startCompose(); click('#forget-key');
    click('[data-action="home"]');
    await vi.advanceTimersByTimeAsync(51);
    expect(el('#status').textContent).toBe('');
    click('[data-action="create"]'); click('#forget-key');
    app?.dispose();
    await flush();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('updates night presentation across the hour boundary on the landing view', async () => {
    vi.setSystemTime(new Date(2026, 11, 9, 18, 59, 45)); mount();
    expect(el('.garden-frame').classList.contains('is-night')).toBe(false);
    await vi.advanceTimersByTimeAsync(30000);
    expect(el('.garden-frame').classList.contains('is-night')).toBe(true);
    const garden = vi.mocked(createGarden).mock.results.at(-1)?.value;
    expect(garden?.update).toHaveBeenCalledWith(expect.objectContaining({ hour: 19 }));
  });

  it('updates recipient night presentation without replacing a growth preview or planting time', async () => {
    vi.setSystemTime(new Date(2026, 11, 9, 18, 59, 45));
    const gift = sampleGift(); openRecipient(gift);
    expect(el<HTMLInputElement>('#growth-age').value).toBe('0');
    click('[data-age="18"]');
    const originalHash = location.hash;
    await vi.advanceTimersByTimeAsync(30000);
    expect(el('.garden-frame').classList.contains('is-night')).toBe(true);
    expect(el<HTMLInputElement>('#growth-age').value).toBe('18');
    expect(location.hash).toBe(originalHash);
    click('#reset-time');
    expect(Number(el<HTMLInputElement>('#growth-age').value)).toBeLessThan(0.1);
    expect(decodeGift(location.hash).sentAt).toBe(gift.sentAt);
  });

  it('starts and stops the growth preview without losing its controls or altering the gift', async () => {
    openRecipient(); const hash = location.hash;
    click('#play-growth');
    await vi.advanceTimersByTimeAsync(1000);
    const age = Number(el<HTMLInputElement>('#growth-age').value);
    expect(age).toBeGreaterThan(0);
    click('#play-growth');
    await vi.advanceTimersByTimeAsync(1000);
    expect(Number(el<HTMLInputElement>('#growth-age').value)).toBe(age);
    expect(location.hash).toBe(hash);
    expect(el('#play-growth .btn-label').textContent).toBe(t('en', 'play'));
    expect(el('#play-growth [aria-hidden]')).toBeDefined();
  });

  it('refreshes demo words on locale changes while keeping its current growth position', () => {
    mount(); click('[data-action="demo"]'); click('[data-age="18"]');
    const created = vi.mocked(createGarden).mock.calls.at(-1)?.[1];
    enter('#locale', 'ja', 'change');
    expect(el('blockquote').textContent).toBe(t('ja', 'previewNote'));
    expect(el('.letter-signature').textContent).toContain(t('ja', 'previewSender'));
    expect(el<HTMLInputElement>('#growth-age').value).toBe('18');
    expect(vi.mocked(createGarden).mock.calls.at(-1)?.[1].seed).toBe(created?.seed);
  });
});

describe('consistent Unicode counters and export UI', () => {
  it('accepts full emoji message and display-name budgets through an actual AI request', async () => {
    startCompose(); useAI();
    const message = '🌿'.repeat(LIMITS.message);
    enter('#message', message); enter('#recipient', '🌷'.repeat(LIMITS.name)); enter('#sender', '🌼'.repeat(LIMITS.name));
    expect(el('#message').hasAttribute('maxlength')).toBe(false);
    expect(el('#recipient').hasAttribute('maxlength')).toBe(false);
    expect(el('#message-count').textContent).toBe(`${LIMITS.message} / ${LIMITS.message}`);
    click('#ai-consent'); submit(); await flush();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(el('main').className).toBe('view-review');
    const body = JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body));
    expect(JSON.stringify(body)).toContain(message);
    const note = '🌱'.repeat(LIMITS.note);
    enter('#note', note);
    expect(el('#note-count').textContent).toBe(`${LIMITS.note} / ${LIMITS.note}`);
    expect(el('#note').hasAttribute('maxlength')).toBe(false);
    click('#seal');
    expect(decodeGift(new URL(el<HTMLInputElement>('#share-url').value).hash).note).toBe(note);
  });

  it('rejects over-limit messages without sending and clears the error after correction', () => {
    startCompose(); useAI(); enter('#message', '🌿'.repeat(LIMITS.message + 1)); click('#ai-consent'); submit();
    expect(el('main').className).toBe('view-compose');
    expect(fetch).not.toHaveBeenCalled();
    expect(!el('#compose-error').hidden || !el<HTMLTextAreaElement>('#message').validity.valid).toBe(true);
    enter('#message', 'Within the limit.');
    expect(el('#compose-error').hidden).toBe(true);
    expect(codePointLength(el<HTMLTextAreaElement>('#message').value)).toBeLessThan(LIMITS.message);
  });

  it('disables export controls, forwards PNG cancellation, and restores the viewed age', async () => {
    vi.mocked(exportPoster).mockImplementation((_garden, _gift, _age, _format, options = {}) => new Promise((_resolve, reject) => {
      options.signal?.addEventListener('abort', () => reject(new DOMException('cancelled', 'AbortError')), { once: true });
    }));
    openRecipient(); click('[data-age="7"]'); click('#export-png');
    expect(el<HTMLButtonElement>('#export-png').disabled).toBe(true);
    expect(el<HTMLSelectElement>('#locale').disabled).toBe(true);
    expect(el('#cancel-export').hidden).toBe(false);
    expect(el<HTMLButtonElement>('#cancel-export').disabled).toBe(false);
    const options = vi.mocked(exportPoster).mock.calls[0][4];
    expect(options?.signal?.aborted).toBe(false);
    click('#cancel-export'); await flush();
    expect(options?.signal?.aborted).toBe(true);
    expect(el<HTMLButtonElement>('#export-png').disabled).toBe(false);
    expect(el<HTMLSelectElement>('#locale').disabled).toBe(false);
    expect(el('#cancel-export').hidden).toBe(true);
    expect(el<HTMLInputElement>('#growth-age').value).toBe('7');
    expect(downloadBlob).not.toHaveBeenCalled();
  });

  it('downloads a completed export and restores controls after a failed one', async () => {
    openRecipient(); click('#export-frames'); await flush();
    expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'slow-bloom-house-growth-frames.zip');
    expect(el('#export-status').textContent).toBe(t('en', 'exportDone'));
    expect(el<HTMLButtonElement>('#export-frames').disabled).toBe(false);
    vi.mocked(exportVideo).mockRejectedValue(new Error('encoder stopped'));
    click('#export-video'); await flush();
    expect(el('#export-status').textContent).toBe(t('en', 'exportError'));
    expect(el<HTMLButtonElement>('#export-video').disabled).toBe(false);
    expect(el('#cancel-export').hidden).toBe(true);
  });
});
