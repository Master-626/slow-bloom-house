/** The sole default for build, preview, deployment checks, and browser acceptance. */
export const DEFAULT_BASE = '/slow-bloom-house/';

/**
 * Resolve a root-relative site path, including GitHub Pages' empty root base.
 * @param {string | undefined} [value] VITE_BASE, or an explicit test/deployment value.
 * @returns {string} A normalized path with one leading and trailing slash.
 */
export function resolveBase(value = process.env.VITE_BASE) {
  if (value === undefined) return DEFAULT_BASE;
  if (typeof value !== 'string') throw new TypeError('VITE_BASE must be a path string.');
  const path = value.trim();
  if (!path || /^\/+$/u.test(path)) return '/';
  if (/^[a-z][a-z\d+.-]*:/iu.test(path) || path.startsWith('//') || /[?#\\%\s]/u.test(path)) {
    throw new Error('VITE_BASE must be a local path without a URL, query, fragment, encoding, or backslash.');
  }
  const segments = path.split('/').filter(Boolean);
  if (segments.some((segment) => segment === '.' || segment === '..' || !/^[a-z\d._~-]+$/iu.test(segment))) {
    throw new Error('VITE_BASE contains an unsupported or traversal path segment.');
  }
  return `/${segments.join('/')}/`;
}
