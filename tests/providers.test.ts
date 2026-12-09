import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flowers, isFlowerAllowed } from '../src/core/floriography';
import {
  PROVIDERS, REQUEST_TIMEOUT_MS, forgetKey, generateArrangement, loadSettings, previewRequest,
  ProviderError, saveSettings, validateArrangement, validateCustomBaseUrl, type ProviderId, type ProviderSettings,
} from '../src/providers';
import type { ComposeInput } from '../src/types';

const input: ComposeInput = {
  message: 'Thank you for being here. 谢谢你。ありがとう。', recipient: 'Private recipient', sender: 'Private sender',
  culture: 'mixed', occasion: 'gratitude', locale: 'en',
};
const safeIds = () => flowers.filter((flower) => isFlowerAllowed(flower, input.culture, input.occasion)).slice(0, 3).map((flower) => flower.id);
const output = () => ({ flowers: safeIds(), note: 'Thank you for the small, steady kindnesses.', reasons: ['Warm gratitude.', 'Lasting care.', 'Quiet encouragement.'] });
const settings = (provider: ProviderId): ProviderSettings => {
  const meta = PROVIDERS.find((item) => item.id === provider)!;
  return { provider, key: 'test-only', model: meta.defaultModel || 'local-model', baseUrl: meta.baseUrl || 'https://example.org/v1' };
};
function responseFor(provider: ProviderId, text = JSON.stringify(output())): Response {
  const value = provider === 'anthropic' ? { content: [{ type: 'text', text }] }
    : provider === 'gemini' ? { candidates: [{ content: { parts: [{ text }] } }] }
      : { choices: [{ message: { content: text } }] };
  return new Response(JSON.stringify(value), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.useRealTimers());

describe('provider preferences and key deletion', () => {
  it('starts without any stored key', () => {
    expect(loadSettings().key).toBe('');
    expect(loadSettings().provider).toBe('openai');
  });
  it('stores only explicitly saved provider settings and deletes the complete stored entry', () => {
    const preferences = settings('gemini');
    expect(saveSettings(preferences)).toBe(true);
    expect(loadSettings()).toEqual(preferences);
    expect(localStorage.length).toBe(1);
    const writes = vi.spyOn(Storage.prototype, 'setItem');
    expect(forgetKey()).toBe(true);
    expect(loadSettings().key).toBe('');
    expect(localStorage.length).toBe(0);
    expect(writes).not.toHaveBeenCalled();
  });
  it('forgetting an absent key neither removes nor writes anything', () => {
    const writes = vi.spyOn(Storage.prototype, 'setItem');
    const removals = vi.spyOn(Storage.prototype, 'removeItem');
    expect(forgetKey()).toBe(true);
    expect(writes).not.toHaveBeenCalled();
    expect(removals).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
  });
  it('does not crash when storage is unavailable', () => {
    const denied = {
      getItem: () => { throw new DOMException('Unavailable', 'SecurityError'); },
      setItem: () => { throw new DOMException('Unavailable', 'SecurityError'); },
      removeItem: () => { throw new DOMException('Unavailable', 'SecurityError'); },
    } as unknown as Storage;
    expect(loadSettings(denied).key).toBe('');
    expect(saveSettings(settings('openai'), denied)).toBe(false);
    expect(forgetKey(denied)).toBe(false);
  });
  it('deletes an old key without attempting a write even when storage is full', () => {
    saveSettings(settings('openai'));
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Full', 'QuotaExceededError'); });
    expect(forgetKey()).toBe(true);
    expect(loadSettings().key).toBe('');
    expect(localStorage.length).toBe(0);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
  it('ignores malformed preferences and never lets stored settings override a named provider host', () => {
    saveSettings(settings('openai'));
    const key = localStorage.key(0)!;
    localStorage.setItem(key, '{broken');
    expect(loadSettings().key).toBe('');
    localStorage.setItem(key, JSON.stringify({ ...settings('openai'), baseUrl: 'https://example.org/steal' }));
    expect(loadSettings().baseUrl).toBe('https://api.openai.com/v1');
  });
  it('clips stored key and model limits by code point without splitting supplementary characters', () => {
    const preferences = { ...settings('openai'), key: '🌷'.repeat(4097), model: '🌱'.repeat(161) };
    expect(saveSettings(preferences)).toBe(true);
    expect(loadSettings().key).toBe('🌷'.repeat(4096));
    expect(loadSettings().model).toBe('🌱'.repeat(160));
  });
  it('preserves maximum-length Unicode custom bases in explicit preferences', () => {
    const prefix = 'https://example.org/';
    const baseUrl = prefix + '花'.repeat(2048 - prefix.length);
    expect(saveSettings({ ...settings('custom'), baseUrl })).toBe(true);
    expect(loadSettings().baseUrl).toBe(baseUrl);
  });
});

describe('request preview and endpoint validation', () => {
  it('previews the exact personal data and eligible local flower meanings, without separate names or credentials', () => {
    const preview = previewRequest(input);
    expect(preview).toContain(input.message);
    expect(preview).toContain('"culture": "mixed"');
    expect(preview).toContain('"occasion": "gratitude"');
    expect(preview).toContain('eligibleFlowers');
    expect(preview).not.toContain(input.recipient);
    expect(preview).not.toContain(input.sender);
    expect(preview).not.toContain('test-only');
    const eligible = JSON.parse(preview.split('\n\n')[1]) as { eligibleFlowers: { id: string }[] };
    for (const selected of eligible.eligibleFlowers) {
      expect(isFlowerAllowed(flowers.find((flower) => flower.id === selected.id)!, input.culture, input.occasion)).toBe(true);
    }
  });
  it('normalizes outer letter whitespace identically in the preview and sent prompt', async () => {
    const draft = { ...input, message: ` \n${input.message}\n\t ` };
    const preview = previewRequest(draft);
    expect(preview).toBe(previewRequest(input));
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(responseFor('openai'));
    const result = await generateArrangement(draft, settings('openai'), 1, { fetcher });
    expect(result.fallback).toBe(false);
    const body = JSON.parse(fetcher.mock.calls[0][1]?.body as string) as { messages: { content: string }[] };
    expect(body.messages[0].content).toBe(preview);
    expect(draft.message).toBe(` \n${input.message}\n\t `);
  });
  it.each([
    'javascript:alert(1)', 'ftp://example.org', 'http://example.org/v1',
    'https://user:password@example.org/v1', 'https://example.org/v1?key=hidden',
    'https://example.org/v1#hidden', 'https://example.org/v1/chat/completions',
    'https://example.org/v1/chat/completions/', 'https://example.org/v1/chat/completions///',
    'https://example.org/v1//chat///completions///', 'https://example.org/v1/%63hat/completions/',
    'https://example.org/v1/chat%2Fcompletions', 'https://example.org/v1/chat/completions%2f',
    'https://example.org/v1/chat%252Fcompletions', 'https://example.org/v1/chat%5Ccompletions',
    'https://example.org/v1/%00', 'https://example.org/v1/%zz', 'http://[::1]:8080/v1',
  ])('rejects an unsafe or mistaken custom base: %s', (url) => {
    expect(() => validateCustomBaseUrl(url)).toThrow();
  });
  it.each(['http://localhost:11434/v1', 'http://127.0.0.1:8080/v1', 'https://[::1]:8080/v1', 'https://example.org/v1', 'https://example.org/v%31'])('accepts deliberate HTTPS or supported loopback bases: %s', (url) => {
    expect(validateCustomBaseUrl(`${url}///`)).toBe(url);
  });
  it('returns a safe validation error without echoing a credential-bearing URL', () => {
    try {
      validateCustomBaseUrl('https://username:test-only@example.org');
      expect.unreachable('Credentials must not be accepted in a base URL.');
    } catch (error) {
      expect(error).toBeInstanceOf(ProviderError);
      expect(error).toMatchObject({ code: 'invalid_config' });
      expect(String(error)).not.toContain('test-only');
      expect(String(error)).not.toContain('example.org');
    }
  });
});

describe('direct browser adapters', () => {
  const endpoints: Record<ProviderId, string> = {
    openai: 'https://api.openai.com/v1/chat/completions',
    anthropic: 'https://api.anthropic.com/v1/messages',
    gemini: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent',
    deepseek: 'https://api.deepseek.com/chat/completions',
    custom: 'https://example.org/v1/chat/completions',
  };
  it.each(PROVIDERS.map((provider) => provider.id))('validates a %s response and sends credentials only in headers', async (provider) => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(responseFor(provider));
    const result = await generateArrangement(input, settings(provider), 7, { fetcher });
    expect(result.fallback).toBe(false);
    expect(result.arrangement).toEqual({ ...output(), source: 'ai' });
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe(endpoints[provider]);
    expect(url).not.toContain('test-only');
    expect(init?.body).not.toContain('test-only');
    expect(init).toMatchObject({ method: 'POST', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store' });
    const headers = init?.headers as Record<string, string>;
    const body = JSON.parse(init?.body as string) as Record<string, unknown>;
    if (provider === 'gemini') {
      expect(headers['x-goog-api-key']).toBe('test-only');
      expect(body.contents).toEqual([{ role: 'user', parts: [{ text: previewRequest(input) }] }]);
    } else {
      expect(body.messages).toEqual([{ role: 'user', content: previewRequest(input) }]);
      if (provider === 'anthropic') {
        expect(headers['x-api-key']).toBe('test-only');
        expect(headers['anthropic-dangerous-direct-browser-access']).toBe('true');
        expect(headers['anthropic-version']).toBe('2023-06-01');
      } else expect(headers.Authorization).toBe('Bearer test-only');
    }
    if (provider === 'openai') {
      expect(body.store).toBe(false);
      expect(body.model).toBe('gpt-6-luna');
      expect(body.reasoning_effort).toBe('none');
    }
    if (provider === 'deepseek') expect(body.thinking).toEqual({ type: 'disabled' });
    expect(localStorage.length).toBe(0);
  });
  it('pins named provider hosts even if a caller tampers with baseUrl', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(responseFor('openai'));
    await generateArrangement(input, { ...settings('openai'), baseUrl: 'https://example.org/collect' }, 1, { fetcher });
    expect(fetcher.mock.calls[0][0]).toBe(endpoints.openai);
  });
  it('does not assume reasoning parameter support for a different user-selected model', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(responseFor('openai'));
    await generateArrangement(input, { ...settings('openai'), model: 'a-user-selected-model' }, 1, { fetcher });
    const body = JSON.parse(fetcher.mock.calls[0][1]?.body as string) as Record<string, unknown>;
    expect(body).not.toHaveProperty('reasoning_effort');
  });
  it('does not send the default DeepSeek thinking option to a user-selected model', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(responseFor('deepseek'));
    await generateArrangement(input, { ...settings('deepseek'), model: 'a-user-selected-model' }, 1, { fetcher });
    const body = JSON.parse(fetcher.mock.calls[0][1]?.body as string) as Record<string, unknown>;
    expect(body).not.toHaveProperty('thinking');
  });
  it('sends a maximum-length 1800-emoji letter unchanged', async () => {
    const letter = '🌷'.repeat(1800);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(responseFor('openai'));
    const result = await generateArrangement({ ...input, message: letter }, settings('openai'), 1, { fetcher });
    expect(result.fallback).toBe(false);
    expect(fetcher.mock.calls[0][1]?.body).toContain(letter);
  });
  it('validates key and model length in code points before making a request', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(responseFor('openai'));
    const preferences = { ...settings('openai'), key: '🌷'.repeat(4096), model: '🌱'.repeat(160) };
    expect((await generateArrangement(input, preferences, 1, { fetcher })).fallback).toBe(false);
    expect(fetcher).toHaveBeenCalledOnce();
    expect((await generateArrangement(input, { ...preferences, key: preferences.key + '🌷' }, 1, { fetcher })).errorCode).toBe('invalid_config');
    expect((await generateArrangement(input, { ...preferences, model: preferences.model + '🌱' }, 1, { fetcher })).errorCode).toBe('invalid_config');
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it('does not send anything with an invalid custom URL or empty key', async () => {
    const fetcher = vi.fn<typeof fetch>();
    expect((await generateArrangement(input, { ...settings('custom'), baseUrl: 'http://example.org' }, 1, { fetcher })).errorCode).toBe('invalid_config');
    expect((await generateArrangement(input, { ...settings('openai'), key: '' }, 1, { fetcher })).errorCode).toBe('invalid_config');
    expect((await generateArrangement({ ...input, message: '🌷'.repeat(1801) }, settings('openai'), 1, { fetcher })).errorCode).toBe('invalid_config');
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('never includes API errors or echoed credentials in fallback messages', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('test-only credential rejected', { status: 401 }));
    const result = await generateArrangement(input, settings('openai'), 3, { fetcher });
    expect(result.fallback).toBe(true);
    expect(result.errorCode).toBe('auth');
    expect(result.arrangement.source).toBe('offline');
    expect(result.arrangement.flowers.length).toBeGreaterThanOrEqual(3);
    expect(JSON.stringify(result)).not.toContain('test-only');
  });
  it('returns offline output on a network or CORS failure', async () => {
    const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Network failure'));
    expect((await generateArrangement(input, settings('anthropic'), 1, { fetcher })).errorCode).toBe('cors_or_network');
  });
  it('ignores Gemini thinking text when extracting JSON', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ candidates: [{ content: {
      parts: [{ text: 'Internal analysis', thought: true }, { text: JSON.stringify(output()) }],
    } }] })));
    expect((await generateArrangement(input, settings('gemini'), 1, { fetcher })).fallback).toBe(false);
  });
  it('rejects oversized provider bodies', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response('x'.repeat(70_000)));
    expect((await generateArrangement(input, settings('openai'), 1, { fetcher })).errorCode).toBe('invalid_output');
  });
});

describe('bounded generation and response checks', () => {
  it.each([
    [401, 'auth'], [403, 'auth'], [404, 'model_not_found'], [429, 'rate_limit'],
    [400, 'provider_error'], [500, 'provider_error'],
  ] as const)('classifies HTTP %s without reading or exposing an upstream error body', async (status, code) => {
    const response = new Response('test-only and private upstream details', { status });
    const read = vi.spyOn(response, 'text');
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response);
    const result = await generateArrangement(input, settings('openai'), 2, { fetcher });
    expect(result).toMatchObject({ fallback: true, errorCode: code, arrangement: { source: 'offline' } });
    expect(read).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toContain('test-only');
    expect(JSON.stringify(result)).not.toContain('private upstream details');
  });
  it('classifies both malformed response envelopes and generated content as invalid output', async () => {
    for (const response of [new Response('not JSON'), new Response('{}'), responseFor('openai', 'not JSON')]) {
      const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response);
      expect((await generateArrangement(input, settings('openai'), 2, { fetcher })).errorCode).toBe('invalid_output');
    }
  });
  it('classifies a body connection failure without exposing the thrown message', async () => {
    const response = new Response(new ReadableStream({
      start(controller) { controller.error(new Error('test-only echoed by transport')); },
    }));
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response);
    const result = await generateArrangement(input, settings('openai'), 2, { fetcher });
    expect(result.errorCode).toBe('cors_or_network');
    expect(JSON.stringify(result)).not.toContain('test-only');
  });
  it('measures fallback non-streaming body limits as UTF-8 bytes', async () => {
    const response = { ok: true, body: null, text: async () => '🌷'.repeat(20_000) } as Response;
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response);
    expect((await generateArrangement(input, settings('openai'), 2, { fetcher })).errorCode).toBe('invalid_output');
  });
  it('times out even when a fetch implementation ignores abort', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn<typeof fetch>().mockImplementation(() => new Promise(() => {}));
    const promise = generateArrangement(input, settings('openai'), 1, { fetcher });
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    expect((await promise).errorCode).toBe('timeout');
    expect((fetcher.mock.calls[0][1]?.signal as AbortSignal).aborted).toBe(true);
  });
  it('preserves timeout classification when abort promptly rejects the fetch', async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn<typeof fetch>().mockImplementation((_url, options) => new Promise((_resolve, reject) => {
      options?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    }));
    const promise = generateArrangement(input, settings('openai'), 1, { fetcher });
    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    expect((await promise).errorCode).toBe('timeout');
  });
  it('cancellation aborts the request and does not turn into an unexpected offline result', async () => {
    const controller = new AbortController();
    const fetcher = vi.fn<typeof fetch>().mockImplementation(() => new Promise(() => {}));
    const promise = generateArrangement(input, settings('openai'), 1, { fetcher, signal: controller.signal });
    controller.abort();
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    expect((fetcher.mock.calls[0][1]?.signal as AbortSignal).aborted).toBe(true);
  });
  it('does not begin a pre-cancelled request', async () => {
    const controller = new AbortController();
    controller.abort();
    const fetcher = vi.fn<typeof fetch>();
    await expect(generateArrangement(input, settings('openai'), 1, { fetcher, signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('accepts fenced valid JSON without treating text as markup', () => {
    const value = { ...output(), note: '<b>Kindness</b> is remembered.' };
    expect(validateArrangement(`\`\`\`json\n${JSON.stringify(value)}\n\`\`\``, input).note).toBe(value.note);
  });
  it('accepts 360-emoji notes and 160-emoji reasons without truncation', () => {
    const value = { ...output(), note: '🌷'.repeat(360), reasons: Array.from({ length: 3 }, () => '🌿'.repeat(160)) };
    expect(validateArrangement(JSON.stringify(value), input)).toEqual({ ...value, source: 'ai' });
    expect(() => validateArrangement(JSON.stringify({ ...value, note: value.note + '🌷' }), input)).toThrow(ProviderError);
    expect(() => validateArrangement(JSON.stringify({ ...value, reasons: [...value.reasons.slice(0, 2), '🌿'.repeat(161)] }), input)).toThrow(ProviderError);
  });
  it('rejects unsafe, duplicate, unknown, short, and overlong selections', () => {
    const ids = safeIds();
    const cautioned = flowers.find((flower) => !isFlowerAllowed(flower, input.culture, input.occasion));
    expect(cautioned).toBeDefined();
    const variants = [[ids[0], ids[0], ids[2]], ['unknown-flower', ids[1], ids[2]], [ids[0]], [...ids, ...ids], [cautioned!.id, ids[1], ids[2]]];
    for (const selection of variants) expect(() => validateArrangement(JSON.stringify({ ...output(), flowers: selection }), input)).toThrow();
  });
  it.each([
    { note: '' }, { note: 'x'.repeat(361) }, { note: 5 }, { reasons: [] }, { reasons: ['valid', 'valid', 'x'.repeat(161)] },
  ])('rejects malformed or too-long generated content %j', (patch) => {
    expect(() => validateArrangement(JSON.stringify({ ...output(), ...patch }), input)).toThrow();
  });
  it('invalid generated JSON triggers useful deterministic offline fallback', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => responseFor('openai', 'not json'));
    const first = await generateArrangement(input, settings('openai'), 31, { fetcher });
    const second = await generateArrangement(input, settings('openai'), 31, { fetcher });
    expect(first.fallback).toBe(true);
    expect(first.errorCode).toBe('invalid_output');
    expect(first.arrangement).toEqual(second.arrangement);
  });
});
