import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer, preview } from 'vite';
import { inflateSync, strFromU8, unzipSync } from 'fflate';
import { resolveBase } from '../config/site.mjs';

// Optional browser acceptance. Missing browser assets are never confused with application failures.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const siteBase = resolveBase();
const artifacts = resolve(process.env.SLOW_BLOOM_ARTIFACT_DIR || resolve(root, 'artifacts/browser-smoke'));
const requireBrowser = process.env.SLOW_BLOOM_REQUIRE_BROWSER === '1';
const useBuild = process.env.SLOW_BLOOM_USE_BUILD === '1';
const report = { checks: [], consoleWarnings: [], expectedSecurityEvents: [], startedAt: new Date().toISOString() };
const failures = [];
const externalRequests = [];
const cspProbePages = new WeakSet();
let server;
let browser;
let baseUrl;

function check(name, detail) {
  report.checks.push({ name, result: 'passed', detail });
  console.log(`PASS ${name}${detail ? ` — ${detail}` : ''}`);
}

function unavailable(reason) {
  const message = `Browser acceptance unavailable: ${reason}`;
  if (requireBrowser) throw new Error(message);
  console.log(`SKIP ${message}. Install Playwright/Chromium or configure the documented environment variables.`);
}

function pngDimensions(bytes) {
  assert.deepEqual(Buffer.from(bytes.subarray(0, 8)), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), 'PNG signature');
  assert.equal(Buffer.from(bytes.subarray(12, 16)).toString('ascii'), 'IHDR', 'PNG header');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return [view.getUint32(16), view.getUint32(20)];
}

async function observe(context) {
  await context.route('**/*', async (route) => {
    const url = route.request().url();
    if (/^https?:/u.test(url) && !url.startsWith(new URL(baseUrl).origin + '/')) {
      externalRequests.push(url);
      await route.abort();
    } else await route.continue();
  });
  context.on('page', (page) => {
    page.on('pageerror', (error) => failures.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'warning' || message.type() === 'error') {
        const text = message.text();
        if (cspProbePages.has(page) && /(?:Executing inline script violates|Refused to execute inline script)/iu.test(text)) {
          report.expectedSecurityEvents.push('The intentional inline-script probe was blocked by CSP.');
          return;
        }
        // Chromium can report expected software-renderer warnings. Keep them visible in the report.
        report.consoleWarnings.push(text);
        if (message.type() === 'error' && !/WebGLRenderer: Error creating WebGL context|Failed to create WebGL2RenderingContext|Failed to create a WebGL2 context/iu.test(text)) failures.push(text);
      }
    });
    page.setDefaultTimeout(20_000);
  });
}

async function download(page, selector, timeout = 60_000, prefix = '') {
  const pending = page.waitForEvent('download', { timeout });
  await page.locator(selector).click();
  const item = await pending;
  const path = resolve(artifacts, prefix + item.suggestedFilename());
  await item.saveAs(path);
  assert.equal(await item.failure(), null, 'download succeeds');
  const bytes = await readFile(path);
  assert.ok(bytes.length > 1000, 'download contains actual media');
  await page.waitForFunction(() => !document.querySelector('#export-png')?.disabled);
  return { bytes, name: item.suggestedFilename(), path };
}

function decodedGift(url) {
  const fragment = new URL(url).hash;
  assert.ok(fragment.startsWith('#bloom1.'));
  const fields = ['v', 'flowers', 'pot', 'seed', 'sentAt', 'note', 'locale', 'culture', 'occasion', 'recipient', 'sender'];
  const bytes = Buffer.from(fragment.slice('#bloom1.'.length), 'base64url');
  const tuple = JSON.parse(strFromU8(inflateSync(bytes)));
  assert.ok(Array.isArray(tuple) && tuple.length === fields.length, 'versioned compact gift fields');
  return Object.fromEntries(fields.map((field, index) => [field, tuple[index]]));
}

async function noOverflow(page) {
  const measurements = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth }));
  assert.ok(measurements.scroll <= measurements.width + 1, `horizontal overflow: ${measurements.scroll}px > ${measurements.width}px`);
}

async function accessibleMobileControls(page) {
  const result = await page.evaluate(() => ({
    smallTargets: Array.from(document.querySelectorAll('button')).filter((element) => element.getClientRects().length && !element.disabled)
      .filter((element) => element.getBoundingClientRect().width < 43.99 || element.getBoundingClientRect().height < 43.99)
      .map((element) => element.id || element.dataset.action || element.textContent),
    smallFields: Array.from(document.querySelectorAll('input:not([type="checkbox"],[type="radio"]),select,textarea'))
      .filter((element) => element.getClientRects().length && parseFloat(getComputedStyle(element).fontSize) < 16)
      .map((element) => element.id),
  }));
  assert.deepEqual(result.smallTargets, [], 'visible buttons have at least 44×44px targets');
  assert.deepEqual(result.smallFields, [], 'mobile fields stay at least 16px to avoid iOS focus zoom');
}

function relativeLuminance(color) {
  const channels = color.match(/[\d.]+/gu).slice(0, 3).map(Number).map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

async function readableOverlays(page, night) {
  assert.equal(await page.locator('.garden-frame').evaluate((frame) => frame.classList.contains('is-night')), night);
  const labels = await page.locator('.garden-topline, .garden-bottomline').evaluateAll((elements) => elements
    .filter((element) => element.getClientRects().length)
    .map((element) => { const style = getComputedStyle(element); return { ink: style.color, background: style.backgroundColor, size: parseFloat(style.fontSize) }; }));
  const ratios = labels.map(({ ink, background, size }) => {
    const rgba = background.match(/[\d.]+/gu).map(Number);
    assert.ok(rgba.length === 3 || rgba[3] === 1, 'label backing must be opaque');
    const values = [relativeLuminance(ink), relativeLuminance(background)].sort((one, two) => one - two);
    const ratio = (values[1] + 0.05) / (values[0] + 0.05);
    assert.ok(ratio >= 4.5, `label contrast ${ratio.toFixed(2)}:1`);
    assert.ok(size >= 11);
    return ratio;
  });
  assert.ok(ratios.length > 0);
  return Math.min(...ratios).toFixed(2);
}

async function run() {
  let playwright;
  try {
    playwright = await import(process.env.SLOW_BLOOM_PLAYWRIGHT_MODULE || 'playwright');
  } catch (error) {
    if (error.code !== 'ERR_MODULE_NOT_FOUND' && error.code !== 'MODULE_NOT_FOUND') throw error;
    unavailable('Playwright is not installed');
    return;
  }
  let args = ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  if (process.env.SLOW_BLOOM_CHROMIUM_ARGS) {
    args = JSON.parse(process.env.SLOW_BLOOM_CHROMIUM_ARGS);
    assert.ok(Array.isArray(args) && args.every((argument) => typeof argument === 'string'), 'SLOW_BLOOM_CHROMIUM_ARGS must be a JSON string array');
  }
  try {
    browser = await playwright.chromium.launch({ headless: true, args, ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH } : {}) });
  } catch (error) {
    unavailable(String(error.message).split('\n')[0]);
    return;
  }

  // Browser and server deliberately share one process lifetime; no background server is required.
  if (useBuild) server = await preview({ root, preview: { host: '127.0.0.1', port: 0 }, clearScreen: false });
  else {
    server = await createServer({ root, server: { host: '127.0.0.1', port: 0, hmr: false, watch: null }, clearScreen: false });
    await server.listen();
  }
  const address = server.httpServer.address();
  assert.ok(address && typeof address !== 'string');
  baseUrl = `http://127.0.0.1:${address.port}${siteBase}`;
  report.mode = useBuild ? 'production preview' : 'development';
  report.browser = browser.version();
  await mkdir(artifacts, { recursive: true });
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en-US', acceptDownloads: true });
  await observe(desktop);
  await desktop.addInitScript(() => { Date.prototype.getHours = () => 17; });
  const page = await desktop.newPage();
  await page.goto(baseUrl);
  await page.locator('.view-home #garden canvas').waitFor();
  const canvasStatus = await page.locator('#garden canvas').evaluate((canvas) => ({ width: canvas.width, height: canvas.height, webgl: Boolean(canvas.getContext('webgl2')), pixels: canvas.toDataURL().length }));
  assert.ok(canvasStatus.width > 200 && canvasStatus.height > 200);
  assert.ok(canvasStatus.webgl, 'desktop acceptance requires a real WebGL2 scene');
  assert.ok(canvasStatus.pixels > 10_000, 'canvas contains detailed rendered pixels');
  await noOverflow(page);
  await accessibleMobileControls(page);
  await page.screenshot({ path: resolve(artifacts, 'desktop-landing.png'), fullPage: true });
  check('desktop landing renders original WebGL scene', `${canvasStatus.width}×${canvasStatus.height}`);

  await page.locator('[data-action="demo"]').click();
  await page.locator('.demo-banner').waitFor();
  assert.equal(new URL(page.url()).hash, '', 'demo does not impersonate a sent link');
  await page.locator('[data-age="18"]').click();
  assert.equal(await page.locator('#growth-age').inputValue(), '18');
  await page.locator('[data-action="home"]').click();
  await page.locator('.view-home').waitFor();
  check('one-tap demo and growth controls');

  const privateMessage = `Only this original composition contains ${randomUUID()}. Thank you for your patience and kindness. 谢谢你的陪伴。`;
  const credentialMarker = `browser-test-${randomUUID()}`;
  await page.evaluate((marker) => localStorage.setItem('slow-bloom-house:provider-settings:v1', JSON.stringify({ provider: 'openai', key: marker, model: 'unused-offline-test', baseUrl: 'https://api.openai.com/v1' })), credentialMarker);
  await page.reload();
  await page.locator('[data-action="create"]').click();
  await page.locator('#message').fill(privateMessage);
  await page.locator('#recipient').fill('小花 / Aster');
  await page.locator('#sender').fill('A friend');
  await page.locator('#culture').selectOption('mixed');
  await page.locator('#occasion').selectOption('gratitude');
  await accessibleMobileControls(page);
  assert.equal(await page.locator('#use-ai').isChecked(), false, 'offline remains default even with a saved key');
  assert.equal(await page.locator('#api-key').getAttribute('value'), null, 'key never becomes an HTML attribute');
  assert.equal(await page.locator('#api-key').inputValue(), '', 'inactive AI does not fill the key field');
  assert.equal(await page.locator('#remember-key').isChecked(), false, 'key persistence is opt-in');
  await page.locator('.ai-settings > summary').click();
  await page.locator('#use-ai').check();
  assert.equal(await page.locator('#api-key').inputValue(), credentialMarker);
  assert.equal(await page.locator('#api-key').getAttribute('value'), null);
  assert.equal(await page.locator('#compose-form').evaluate((form, marker) => form.outerHTML.includes(marker), credentialMarker), false);
  await page.locator('#use-ai').uncheck();
  assert.equal(await page.locator('#api-key').inputValue(), '');
  check('saved key stays out of HTML attributes and inactive fields; remembering is opt-in');
  await page.locator('#arrange-button').click();
  await page.locator('#note').waitFor();
  assert.ok((await page.locator('.flower-notes li').count()) >= 3);
  assert.ok((await page.locator('.flower-notes li').count()) <= 5);
  const note = 'May the little things keep growing. 谢谢你。花開を待つ時間も、贈りもの。 🌱';
  await page.locator('#note').fill(note);
  await page.locator('input[name="pot"][value="celadon"]').check();
  await page.locator('#seal').click();
  const shareUrl = await page.locator('#share-url').inputValue();
  await accessibleMobileControls(page);
  assert.equal(new URL(shareUrl).pathname, siteBase);
  const gift = decodedGift(shareUrl);
  assert.equal(gift.note, note);
  assert.equal(gift.recipient, '小花 / Aster');
  assert.equal(gift.pot, 'celadon');
  assert.equal(gift.locale, 'en');
  assert.equal(gift.sender, 'A friend');
  assert.deepEqual(Object.keys(gift).sort(), ['v', 'flowers', 'pot', 'seed', 'sentAt', 'note', 'locale', 'culture', 'occasion', 'recipient', 'sender'].sort());
  assert.ok(!JSON.stringify(gift).includes(credentialMarker));
  assert.ok(!JSON.stringify(gift).includes(privateMessage));
  assert.ok(!('message' in gift) && !('key' in gift));
  assert.ok(Math.abs(Date.now() - gift.sentAt) < 60_000);
  await page.locator('#seal').click();
  assert.equal(await page.locator('#share-url').inputValue(), shareUrl, 'resealing without changes preserves sent time');
  check('offline compose → review → seal and Unicode fragment round trip', `${gift.flowers.length} flowers; no key/full-letter field`);

  await page.locator('#copy-link').click();
  await page.waitForFunction(() => !!document.querySelector('#status')?.textContent);
  const firstStatus = await page.locator('#status').textContent();
  await page.evaluate(() => {
    window.__slowBloomStatusEvents = [];
    const status = document.querySelector('#status');
    window.__slowBloomStatusObserver = new MutationObserver(() => window.__slowBloomStatusEvents.push(status.textContent));
    window.__slowBloomStatusObserver.observe(status, { childList: true, characterData: true, subtree: true });
  });
  await page.locator('#copy-link').click();
  await page.waitForFunction((message) => window.__slowBloomStatusEvents.includes('') && window.__slowBloomStatusEvents.includes(message), firstStatus);
  await page.waitForFunction(() => document.querySelector('#status')?.textContent === '', undefined, { timeout: 7000 });
  await page.evaluate(() => window.__slowBloomStatusObserver.disconnect());
  check('repeated live-region status is replayed and dismisses after five seconds');
  await desktop.close();

  const recipientContext = await browser.newContext({ viewport: { width: 1365, height: 1000 }, locale: 'ja-JP', acceptDownloads: true });
  await observe(recipientContext);
  const recipient = await recipientContext.newPage();
  await recipient.goto(shareUrl);
  await recipient.locator('.view-receive').waitFor();
  assert.equal(await recipient.locator('html').getAttribute('lang'), 'en', 'link locale pins the initial UI');
  assert.equal(await recipient.locator('.received-note blockquote').textContent(), note);
  assert.equal(await recipient.evaluate(() => localStorage.length), 0, 'fresh recipient needs no stored key');
  assert.equal(await recipient.locator('#api-key').count(), 0);
  const initialHash = new URL(recipient.url()).hash;
  const sproutPixels = await recipient.locator('#garden canvas').evaluate((canvas) => canvas.toDataURL());
  await recipient.locator('#growth-age').fill('18');
  await recipient.locator('#growth-age').dispatchEvent('input');
  assert.equal(await recipient.locator('#growth-age').inputValue(), '18');
  assert.match(await recipient.locator('#preview-state').textContent(), /preview/iu);
  assert.equal(new URL(recipient.url()).hash, initialHash);
  const grownPixels = await recipient.locator('#garden canvas').evaluate((canvas) => canvas.toDataURL());
  assert.notEqual(sproutPixels, grownPixels, 'growth updates actual drawing');
  assert.equal(decodedGift(recipient.url()).sentAt, gift.sentAt);
  await recipient.screenshot({ path: resolve(artifacts, 'recipient-full-bloom.png'), fullPage: true });
  await recipient.locator('#reset-time').click();
  assert.ok(Number(await recipient.locator('#growth-age').inputValue()) < 0.1);
  assert.equal(new URL(recipient.url()).hash, initialHash);
  check('key-free fresh recipient, locale pinning, preview, and immutable real clock');

  await recipient.locator('[data-age="18"]').click();
  for (const [format, dimensions] of [['portrait', [1080, 1350]], ['story', [1080, 1920]], ['square', [1080, 1080]]]) {
    await recipient.locator('#poster-format').selectOption(format);
    const saved = await download(recipient, '#export-png');
    assert.deepEqual(pngDimensions(saved.bytes), dimensions);
    assert.equal(await recipient.locator('#growth-age').inputValue(), '18');
    check(`PNG ${format} download`, `${dimensions.join('×')}, ${saved.bytes.length} bytes`);
  }

  await recipient.locator('[data-age="7"]').click();
  const frames = await download(recipient, '#export-frames');
  const archive = unzipSync(frames.bytes);
  const frameNames = Object.keys(archive).filter((name) => name.endsWith('.png')).sort();
  assert.equal(frameNames.length, 19);
  assert.equal(frameNames[0], 'slow-bloom-day-00.png');
  assert.equal(frameNames.at(-1), 'slow-bloom-day-18.png');
  for (const name of frameNames) assert.deepEqual(pngDimensions(archive[name]), [720, 900]);
  assert.notDeepEqual(archive[frameNames[0]], archive[frameNames[18]], 'growth frame content changes');
  assert.ok(archive['README.txt']);
  assert.equal(await recipient.locator('#growth-age').inputValue(), '7', 'frame export restores preview age');
  assert.equal(new URL(recipient.url()).hash, initialHash);
  check('19-frame ZIP download and original preview restoration', `${frames.bytes.length} bytes`);

  if (await recipient.locator('#export-video').isEnabled()) {
    await recipient.bringToFront();
    const film = await download(recipient, '#export-video');
    assert.deepEqual(Array.from(film.bytes.subarray(0, 4)), [0x1a, 0x45, 0xdf, 0xa3], 'WebM EBML signature');
    assert.match(film.bytes.subarray(0, 256).toString('latin1'), /webm/u);
    assert.equal(await recipient.locator('#growth-age').inputValue(), '7');
    assert.equal(new URL(recipient.url()).hash, initialHash);
    check('real browser WebM timelapse download', `${film.bytes.length} bytes`);
  } else {
    report.checks.push({ name: 'WebM timelapse', result: 'not-supported', detail: 'This browser exposes the frame ZIP fallback.' });
    console.log('INFO WebM encoder unavailable; frame ZIP passed.');
  }
  await recipientContext.close();

  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'zh-TW', reducedMotion: 'reduce', acceptDownloads: true });
  await observe(mobileContext);
  const mobile = await mobileContext.newPage();
  await mobile.goto(baseUrl);
  await mobile.locator('.view-home #garden canvas').waitFor();
  assert.equal(await mobile.locator('html').getAttribute('lang'), 'zh-Hant');
  assert.equal(await mobile.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), true);
  await noOverflow(mobile);
  const stillBefore = await mobile.locator('#garden canvas').evaluate((canvas) => canvas.toDataURL());
  await mobile.waitForTimeout(150);
  const stillAfter = await mobile.locator('#garden canvas').evaluate((canvas) => canvas.toDataURL());
  assert.equal(stillAfter, stillBefore, 'reduced motion stops ambient scene animation');
  for (const locale of ['zh-Hans', 'ja', 'en', 'zh-Hant']) {
    await mobile.locator('#locale').selectOption(locale);
    assert.equal(await mobile.locator('html').getAttribute('lang'), locale);
    assert.ok((await mobile.locator('h1').textContent()).trim().length > 0);
    await noOverflow(mobile);
    await accessibleMobileControls(mobile);
  }
  await mobile.screenshot({ path: resolve(artifacts, 'mobile-traditional-chinese.png'), fullPage: true });
  await mobile.locator('[data-action="library"]').click();
  assert.equal(await mobile.locator('#library-dialog').evaluate((dialog) => dialog.open), true);
  assert.ok((await mobile.locator('.library-grid article').count()) >= 30);
  await mobile.locator('.library-intro').click();
  assert.equal(await mobile.locator('#library-dialog').evaluate((dialog) => dialog.open), true);
  await mobile.mouse.click(2, 2);
  await mobile.waitForFunction(() => !document.querySelector('#library-dialog').open);
  assert.equal(await mobile.evaluate(() => document.activeElement?.dataset.action), 'library');
  await mobile.locator('[data-action="library"]').click();
  await mobile.locator('.library-intro').click();
  await mobile.keyboard.press('Escape');
  assert.equal(await mobile.locator('#library-dialog').evaluate((dialog) => dialog.open), false);
  await mobile.waitForFunction(() => document.activeElement?.dataset.action === 'library');
  check('dialog backdrop remains active after interior clicks and returns focus after repeated opens');
  await mobile.locator('[data-action="create"]').click();
  await noOverflow(mobile);
  await mobile.locator('#message').fill('謝謝你一直陪伴我。');
  await mobile.locator('#arrange-button').click();
  await mobile.locator('#note').waitFor();
  await noOverflow(mobile);
  await mobile.locator('#seal').click();
  await accessibleMobileControls(mobile);
  check('390px mobile, browser locale detection, four languages, reduced motion, and flower library');

  const invalid = await mobileContext.newPage();
  await invalid.goto(baseUrl + '#bloom1.not_a_valid_gift');
  await invalid.locator('.view-invalid').waitFor();
  assert.equal(await invalid.locator('#garden canvas').count(), 0);
  await invalid.locator('.view-invalid [data-action="home"]').click();
  await invalid.locator('.view-home').waitFor();
  assert.equal(new URL(invalid.url()).hash, '');
  check('malformed link gracefully recovers to home');
  await mobileContext.close();

  const nightContext = await browser.newContext({ viewport: { width: 320, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'en-US', timezoneId: 'UTC', reducedMotion: 'reduce' });
  await observe(nightContext);
  const night = await nightContext.newPage();
  await night.clock.install({ time: new Date('2026-12-09T18:59:50Z') });
  await night.goto(baseUrl);
  await night.locator('#garden canvas').waitFor();
  const dayContrast = await readableOverlays(night, false);
  await night.clock.fastForward(30_000);
  const nightContrast = await readableOverlays(night, true);
  for (const locale of ['en', 'zh-Hans', 'zh-Hant', 'ja']) {
    await night.locator('#locale').selectOption(locale);
    await noOverflow(night);
    await accessibleMobileControls(night);
    await readableOverlays(night, true);
  }
  await night.locator('#locale').selectOption('en');
  const beforeRotation = await night.locator('#garden canvas').evaluate((canvas) => canvas.toDataURL());
  await night.locator('#garden').focus();
  await night.keyboard.press('ArrowRight');
  const afterRotation = await night.locator('#garden canvas').evaluate((canvas) => canvas.toDataURL());
  assert.notEqual(afterRotation, beforeRotation, 'keyboard rotation changes actual scene pixels');
  await night.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); });
  await night.screenshot({ path: resolve(artifacts, 'mobile-night-320.png'), fullPage: true });
  await night.clock.fastForward(11 * 60 * 60 * 1000);
  await readableOverlays(night, false);
  check('320px targets, iOS field sizes, keyboard rotation, and live day/night AA overlays', `day ${dayContrast}:1; night ${nightContrast}:1`);
  await nightContext.close();

  const cspContext = await browser.newContext();
  await observe(cspContext);
  const security = await cspContext.newPage();
  cspProbePages.add(security);
  await security.goto(baseUrl);
  await security.locator('.view-home').waitFor();
  const policyResult = await security.evaluate(() => new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ blocked: false, executed: !!window.__slowBloomCspProbe }), 1000);
    document.addEventListener('securitypolicyviolation', (event) => {
      if (!event.effectiveDirective.startsWith('script-src')) return;
      clearTimeout(timer);
      resolve({ blocked: true, executed: !!window.__slowBloomCspProbe, directive: event.effectiveDirective });
    }, { once: true });
    const script = document.createElement('script');
    script.textContent = 'window.__slowBloomCspProbe = true;';
    document.head.append(script);
    script.remove();
  }));
  assert.equal(policyResult.blocked, true);
  assert.equal(policyResult.executed, false);
  check('production CSP blocks an intentional inline-script execution probe', policyResult.directive);
  await cspContext.close();

  const fallbackContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await observe(fallbackContext);
  await fallbackContext.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') return null;
      return original.call(this, type, ...args);
    };
  });
  const fallback = await fallbackContext.newPage();
  await fallback.goto(shareUrl);
  await fallback.locator('.view-receive #garden canvas').waitFor();
  assert.equal(await fallback.locator('#renderer-fallback').isVisible(), true);
  await fallback.locator('[data-age="18"]').click();
  const fallbackBefore = await fallback.locator('#garden canvas').evaluate((canvas) => canvas.toDataURL());
  await fallback.locator('#garden').focus();
  await fallback.keyboard.press('ArrowLeft');
  assert.notEqual(await fallback.locator('#garden canvas').evaluate((canvas) => canvas.toDataURL()), fallbackBefore, 'fallback supports keyboard view changes too');
  const fallbackPoster = await download(fallback, '#export-png', 60_000, 'fallback-');
  assert.deepEqual(pngDimensions(fallbackPoster.bytes), [1080, 1350]);
  check('WebGL-unavailable illustration still grows and exports');

  assert.deepEqual(externalRequests, [], 'offline path must make no remote content requests');
  assert.deepEqual(failures, [], 'no runtime page errors or unexpected console errors');
  check('offline network boundary and no unexpected browser runtime errors');
  report.finishedAt = new Date().toISOString();
  await writeFile(resolve(artifacts, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(`Browser acceptance complete: ${report.checks.filter((item) => item.result === 'passed').length} checks passed. Artifacts: ${artifacts}`);
}

try {
  await run();
} catch (error) {
  console.error(error.stack || error.message || error);
  if (failures.length) console.error('Browser runtime errors:', failures);
  if (externalRequests.length) console.error('Unexpected external requests:', externalRequests);
  report.failedAt = new Date().toISOString();
  report.error = String(error.message || error);
  await mkdir(artifacts, { recursive: true });
  await writeFile(resolve(artifacts, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  process.exitCode = 1;
} finally {
  await browser?.close();
  if (server && 'close' in server) await server.close();
  else if (server) await new Promise((resolve, reject) => server.httpServer.close((error) => error ? reject(error) : resolve()));
}
