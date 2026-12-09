import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

describe('repository documentation and release gates', () => {
  it('documents the repository and shared configuration without delivery-package instructions', () => {
    const readme = read('README.md');
    expect(readme).not.toMatch(/\bthis\s+zip\b/iu);
    expect(readme).not.toMatch(/\bthis\s+distribution\b/iu);
    expect(readme).toContain('config/site.mjs');
    expect(readme).toContain('VITE_BASE');
    expect(readme).toContain('Remember key in this browser');
  });

  it('uses the same base resolver for building and browser acceptance', () => {
    expect(read('vite.config.ts')).toContain("from './config/site.mjs'");
    expect(read('scripts/browser-smoke.mjs')).toContain("from '../config/site.mjs'");
    expect(read('scripts/check-dist.mjs')).toContain("from '../config/site.mjs'");
  });

  it('makes CI browser acceptance require an existing production build', () => {
    const browserJob = read('.github/workflows/ci.yml').split('\n  browser:')[1];
    expect(browserJob).toBeDefined();
    expect(browserJob.indexOf('npm run build')).toBeLessThan(browserJob.indexOf('npm run test:browser'));
    expect(browserJob).toMatch(/SLOW_BLOOM_REQUIRE_BROWSER:\s*'1'/u);
    expect(browserJob).toMatch(/SLOW_BLOOM_USE_BUILD:\s*'1'/u);
    const scripts = (JSON.parse(read('package.json')) as { scripts: Record<string, string> }).scripts;
    expect(scripts.build).toContain('npm run check:dist');
  });

  it('configures Pages before building and passes its deployment path to Vite', () => {
    const pages = read('.github/workflows/pages.yml');
    expect(pages.indexOf('actions/configure-pages@')).toBeLessThan(pages.indexOf('npm run build'));
    expect(pages).toMatch(/id:\s*pages/u);
    expect(pages).toContain('VITE_BASE: ${{ steps.pages.outputs.base_path }}/');
  });
});
