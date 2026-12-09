import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
const document = new DOMParser().parseFromString(html, 'text/html');
const policy = document.querySelector<HTMLMetaElement>('meta[http-equiv="Content-Security-Policy"]');
const directives = new Map((policy?.content ?? '').split(';').map((entry) => {
  const [name, ...values] = entry.trim().split(/\s+/);
  return [name, values];
}));

describe('static entry-point security policy', () => {
  it('puts an enforcing CSP before all executable resources', () => {
    expect(policy).not.toBeNull();
    expect(html.indexOf('Content-Security-Policy')).toBeLessThan(html.indexOf('<script'));
    expect(directives.get('default-src')).toEqual(["'self'"]);
    expect(directives.get('script-src')).toEqual(["'self'"]);
    expect(directives.get('script-src-attr')).toEqual(["'none'"]);
    expect([...document.scripts].every((script) => script.hasAttribute('src') && !script.textContent?.trim())).toBe(true);
  });

  it('blocks objects, embedded frames, and injected base URLs', () => {
    for (const name of ['object-src', 'frame-src', 'base-uri']) expect(directives.get(name)).toEqual(["'none'"]);
    expect(directives.get('form-action')).toEqual(["'self'"]);
  });

  it('allows HTTPS providers and explicit local HTTP/HMR without allowing arbitrary HTTP', () => {
    const connect = directives.get('connect-src')!;
    expect(connect).toEqual(expect.arrayContaining(["'self'", 'https:', 'http://localhost:*', 'http://127.0.0.1:*', 'ws://localhost:*', 'ws://127.0.0.1:*']));
    expect(connect).not.toContain('*');
    expect(connect).not.toContain('http:');
    expect(connect).not.toContain('ws:');
    expect(connect.every((source) => !source.includes('[::1]'))).toBe(true);
  });

  it('retains local poster/media URLs and a no-referrer policy', () => {
    expect(directives.get('img-src')).toEqual(expect.arrayContaining(["'self'", 'data:', 'blob:']));
    expect(directives.get('media-src')).toEqual(expect.arrayContaining(["'self'", 'blob:']));
    expect(document.querySelector<HTMLMetaElement>('meta[name="referrer"]')?.content).toBe('no-referrer');
  });
});
