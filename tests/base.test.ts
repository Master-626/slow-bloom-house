import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_BASE, resolveBase } from '../config/site.mjs';
import { checkDist } from '../scripts/check-dist.mjs';

const temporaryDirectories: string[] = [];
const CSP = "default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'";

beforeEach(() => { vi.stubEnv('VITE_BASE', undefined); });
afterEach(async () => {
  vi.unstubAllEnvs();
  await Promise.all(temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })));
});

describe('shared deployment base resolver', () => {
  it('uses the single default only when VITE_BASE is absent', () => {
    expect(resolveBase()).toBe(DEFAULT_BASE);
    expect(DEFAULT_BASE).toBe('/slow-bloom-house/');
    vi.stubEnv('VITE_BASE', '/a-renamed-repository');
    expect(resolveBase()).toBe('/a-renamed-repository/');
    expect(resolveBase('/explicit/')).toBe('/explicit/');
  });

  it.each([
    ['', '/'], ['/', '/'], ['//', '/'], ['////', '/'], [' / ', '/'],
    ['/fork-name', '/fork-name/'], ['/fork-name/', '/fork-name/'], ['fork-name', '/fork-name/'],
    ['/nested//fork-name///', '/nested/fork-name/'], ['/a_repo.v2', '/a_repo.v2/'],
  ])('normalizes %j into %s', (value, expected) => {
    expect(resolveBase(value)).toBe(expected);
    expect(resolveBase(resolveBase(value))).toBe(expected);
  });

  it.each([
    'https://example.org/garden/', 'http://example.org', '//example.org/garden', 'javascript:alert(1)',
    '/garden?x=1', '/garden#fragment', '/garden\\path', '/../private', '/garden/../private',
    '/garden/./private', '/garden/%2e%2e/private', '/garden%2fother/', '/garden path/', '/garden\u0000/',
  ])('rejects an unsafe or ambiguous deployment base %j', (value) => {
    expect(() => resolveBase(value)).toThrow();
  });
});

async function fixture(base: string, patch: { script?: string; csp?: string; inline?: string } = {}): Promise<string> {
  const directory = await mkdtemp(join(tmpdir(), 'slow-bloom-dist-'));
  temporaryDirectories.push(directory);
  await mkdir(join(directory, 'assets'));
  await Promise.all([
    writeFile(join(directory, 'assets', 'app.js'), 'export {};'),
    writeFile(join(directory, 'assets', 'app.css'), 'body { color: #123; }'),
    writeFile(join(directory, 'favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>'),
    writeFile(join(directory, 'index.html'), `<!doctype html><html><head>
      <meta http-equiv="Content-Security-Policy" content="${patch.csp ?? CSP}">
      <link rel="stylesheet" href="${base}assets/app.css"><link rel="icon" href="${base}favicon.svg">
      </head><body><script type="module" src="${patch.script ?? `${base}assets/app.js`}">${patch.inline ?? ''}</script></body></html>`),
  ]);
  return directory;
}

describe('emitted production document checks', () => {
  it.each([DEFAULT_BASE, '/fork-name/', '/'])('accepts existing local assets under %s', async (base) => {
    const directory = await fixture(base);
    const result = await checkDist(directory, base);
    expect(result.base).toBe(base);
    expect(result.assets).toHaveLength(3);
    expect(result.assets.every((asset) => asset.startsWith(base))).toBe(true);
    expect(result.csp).toBe(CSP);
  });

  it('fails on a build made for another base or with a missing emitted chunk', async () => {
    const directory = await fixture('/fork-name/');
    await expect(checkDist(directory, '/other-repository/')).rejects.toThrow('configured base');
    await rm(join(directory, 'assets', 'app.js'));
    await expect(checkDist(directory, '/fork-name/')).rejects.toThrow('asset is missing');
  });

  it('fails if security policy is missing or permits inline scripts', async () => {
    const missing = await fixture('/', { csp: '' });
    await expect(checkDist(missing, '/')).rejects.toThrow('Content-Security-Policy');
    const unsafe = await fixture('/', { csp: CSP.replace("script-src 'self'", "script-src 'self' 'unsafe-inline'") });
    await expect(checkDist(unsafe, '/')).rejects.toThrow('same origin');
  });

  it('rejects remote, protocol-relative, inline, and traversal script references', async () => {
    for (const script of ['https://example.org/app.js', '//example.org/app.js', '/fork-name/../app.js', '/fork-name/%2e%2e/app.js']) {
      const directory = await fixture('/fork-name/', { script });
      await expect(checkDist(directory, '/fork-name/')).rejects.toThrow();
    }
    const inline = await fixture('/', { inline: 'alert(1)' });
    await expect(checkDist(inline, '/')).rejects.toThrow('inline script');
  });
});
