import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveBase } from '../config/site.mjs';

function attributes(tag) {
  const result = new Map();
  for (const match of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/gu)) {
    result.set(match[1].toLowerCase(), match[2] ?? match[3]);
  }
  return result;
}

/**
 * Inspect the emitted entry document rather than a source-config approximation.
 * @param {string} directory Production output directory.
 * @param {string} [configuredBase] Base expected by the host serving this build.
 * @returns {Promise<{ base: string, assets: string[], csp: string }>}
 */
export async function checkDist(directory, configuredBase = resolveBase()) {
  const base = resolveBase(configuredBase);
  const dist = resolve(directory);
  const html = await readFile(resolve(dist, 'index.html'), 'utf8');
  const assets = [];
  let csp = '';
  for (const match of html.matchAll(/<meta\b[^>]*>/giu)) {
    const attrs = attributes(match[0]);
    if (attrs.get('http-equiv')?.toLowerCase() === 'content-security-policy') csp = attrs.get('content') ?? '';
  }
  assert.ok(csp, 'Production index.html must retain its Content-Security-Policy.');
  const policies = new Map(csp.split(';').map((directive) => {
    const [name, ...values] = directive.trim().split(/\s+/u);
    return [name, values];
  }));
  assert.deepEqual(policies.get('script-src'), ["'self'"], 'Production scripts must be restricted to the same origin.');
  assert.deepEqual(policies.get('object-src'), ["'none'"], 'Embedded plugins must remain disabled.');
  assert.deepEqual(policies.get('base-uri'), ["'none'"], 'The document cannot change its base URL.');
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/giu)) {
    const attrs = attributes(match[1]);
    const source = attrs.get('src');
    assert.ok(source, 'Production index.html cannot contain inline scripts.');
    assert.equal(match[2].trim(), '', 'External script tags cannot contain inline script bodies.');
    assets.push(source);
  }
  assert.ok(assets.length, 'Production index.html needs a script entry.');
  for (const match of html.matchAll(/<link\b[^>]*>/giu)) {
    const attrs = attributes(match[0]);
    if (!['stylesheet', 'modulepreload', 'preload', 'icon'].includes(attrs.get('rel')?.toLowerCase())) continue;
    const href = attrs.get('href');
    assert.ok(href, 'A production asset link is missing its href.');
    assets.push(href);
  }
  for (const asset of assets) {
    assert.ok(asset.startsWith(base) && !asset.startsWith('//'), `Asset must use the configured base ${base}: ${asset}`);
    const url = new URL(asset, 'https://build.invalid');
    assert.equal(url.origin, 'https://build.invalid', `External asset in production index.html: ${asset}`);
    assert.ok(url.pathname.startsWith(base), `Asset escapes its configured base: ${asset}`);
    const relative = decodeURIComponent(url.pathname.slice(base.length));
    assert.ok(relative && !relative.split('/').some((part) => part === '.' || part === '..'), `Unsafe asset path: ${asset}`);
    const target = resolve(dist, relative);
    assert.ok(target.startsWith(`${dist}${sep}`), `Asset escapes the output directory: ${asset}`);
    const details = await stat(target).catch(() => null);
    assert.ok(details?.isFile(), `Production asset is missing: ${asset}`);
  }
  return { base, assets: [...new Set(assets)], csp };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  try {
    const result = await checkDist(resolve(root, 'dist'));
    console.log(`PASS production assets: ${result.assets.length} local files at ${result.base}; CSP retained.`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
