import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Blob as NodeBlob } from 'node:buffer';
import { unzipSync } from 'fflate';
import { POSTER_SIZES, canRecordWebM, createPosterCanvas, exportFrames, exportPoster, exportVideo, fitNote, wrapText } from '../src/core/export';
import { flowers } from '../src/core/floriography';
import type { GardenHandle } from '../src/flora-grow';
import type { Gift } from '../src/types';

const gift: Gift = {
  v: 1, flowers: flowers.slice(0, 3).map((flower) => flower.id), pot: 'terracotta', seed: 8, sentAt: 1000,
  note: 'A little kindness grows. 一点温柔，慢慢盛开。', recipient: 'Friend', sender: 'Me',
  locale: 'en', culture: 'mixed', occasion: 'gratitude',
};
function contextMock() {
  const context = {
    font: '20px serif', fillStyle: '', strokeStyle: '', lineWidth: 1, textAlign: 'center', textBaseline: 'middle',
    fillRect: vi.fn(), strokeRect: vi.fn(), drawImage: vi.fn(), beginPath: vi.fn(), moveTo: vi.fn(), lineTo: vi.fn(), stroke: vi.fn(), fillText: vi.fn(),
    measureText: (text: string) => ({ width: Array.from(text).length * (parseFloat(context.font.replace(/^italic\s+/, '')) || 20) * 0.75 } as TextMetrics),
  };
  return context;
}
type MockContext = ReturnType<typeof contextMock>;
let context: MockContext;
let garden: GardenHandle;
const captureDescriptor = Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'captureStream');

beforeEach(() => {
  context = contextMock();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => context) as unknown as HTMLCanvasElement['getContext']);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => callback(new Blob(['png-data'], { type: 'image/png' })));
  garden = {
    canvas: document.createElement('canvas'), isFallback: false, update: vi.fn(), render: vi.fn(), dispose: vi.fn(),
    capture: vi.fn((width: number, height: number) => {
      const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height; return canvas;
    }),
  };
});
afterEach(() => {
  vi.unstubAllGlobals(); vi.useRealTimers();
  if (captureDescriptor) Object.defineProperty(HTMLCanvasElement.prototype, 'captureStream', captureDescriptor);
  else Reflect.deleteProperty(HTMLCanvasElement.prototype, 'captureStream');
});

describe('complete text layout', () => {
  const fixed = { measureText: (text: string) => ({ width: Array.from(text).length * 10 } as TextMetrics) };
  it('wraps CJK without depending on spaces', () => {
    expect(wrapText(fixed, '花开有时心意长存', 40, 'zh-Hans')).toEqual(['花开有时', '心意长存']);
  });
  it('keeps paragraphs and handles CRLF', () => {
    expect(wrapText(fixed, 'a\r\nb\n\nc', 60)).toEqual(['a', 'b', '', 'c']);
  });
  it('prefers word boundaries but wraps an overlong word', () => {
    expect(wrapText(fixed, 'one two three', 75)).toEqual(['one two', 'three']);
    expect(wrapText(fixed, 'abcdef', 25)).toEqual(['ab', 'cd', 'ef']);
  });
  it('does not split family emoji or combining characters across lines', () => {
    const oneGrapheme = '👨‍👩‍👧‍👦';
    expect(wrapText(fixed, `${oneGrapheme}ab`, 10)).toEqual([oneGrapheme, 'a', 'b']);
    expect(wrapText(fixed, 'e\u0301a', 10)).toEqual(['e\u0301', 'a']);
  });
  it('fits all 360 CJK characters without dropping text', () => {
    const text = '一'.repeat(360);
    const fitted = fitNote(context, text, 850, 300, 36, 'zh-Hans');
    expect(fitted.lines.join('')).toBe(text);
    expect(fitted.lines.length * fitted.lineHeight).toBeLessThanOrEqual(300);
    expect(fitted.size).toBeLessThan(36);
  });
  it('reflows many manual linebreaks while keeping every word visible', () => {
    const text = 'a\n'.repeat(180);
    const fitted = fitNote(context, text, 850, 300, 36, 'en');
    expect(fitted.lines.join(' ').replace(/\s/g, '')).toBe('a'.repeat(180));
  });
  it('rejects invalid dimensions', () => {
    expect(() => wrapText(fixed, 'words', 0)).toThrow();
    expect(() => wrapText(fixed, 'words', NaN)).toThrow();
    expect(() => fitNote(context, 'words', 500, -2, 24, 'en')).toThrow();
  });
});

describe('poster composition', () => {
  it.each(Object.entries(POSTER_SIZES))('produces %s dimensions with a real garden capture and readable text', (format, size) => {
    const canvas = createPosterCanvas(garden, gift, 7, format as keyof typeof POSTER_SIZES);
    expect([canvas.width, canvas.height]).toEqual(size);
    expect(garden.capture).toHaveBeenCalledOnce();
    expect(context.drawImage).toHaveBeenCalledOnce();
    const drawn = context.fillText.mock.calls.map((call) => call[0] as string).join(' ');
    expect(drawn).toContain('A little kindness grows.');
    expect(drawn).toContain('Friend');
    expect(drawn).toContain('Day 7');
    expect(drawn).not.toContain(String(gift.sentAt));
  });
  it('renders the full maximum CJK note on a square without clipped text or plant', () => {
    const content = '春'.repeat(360);
    const canvas = createPosterCanvas(garden, { ...gift, locale: 'zh-Hans', note: content, recipient: '友'.repeat(40), sender: '友'.repeat(40) }, 18, 'square');
    const text = context.fillText.mock.calls.map((call) => String(call[0])).join('');
    expect(text.match(/春/g)?.length).toBe(360);
    for (const [, , y] of context.fillText.mock.calls) {
      expect(y).toBeGreaterThanOrEqual(25);
      expect(y).toBeLessThan(canvas.height - 25);
    }
    expect(vi.mocked(garden.capture).mock.calls[0][1]).toBeGreaterThan(180);
  });
  it('exports maximum-length non-BMP notes and names accepted by the share-link validator', () => {
    const content = '🌷'.repeat(360);
    const canvas = createPosterCanvas(garden, { ...gift, note: content, recipient: '🌿'.repeat(40), sender: '🌱'.repeat(40) }, 18, 'square');
    const text = context.fillText.mock.calls.map((call) => String(call[0])).join('');
    expect(Array.from(text).filter((character) => character === '🌷')).toHaveLength(360);
    expect(Array.from(text).filter((character) => character === '🌿')).toHaveLength(40);
    expect(Array.from(text).filter((character) => character === '🌱')).toHaveLength(40);
    expect(canvas.width).toBe(1080);
    expect(() => createPosterCanvas(garden, { ...gift, note: '🌷'.repeat(361) }, 18, 'square')).toThrow();
    expect(() => createPosterCanvas(garden, { ...gift, recipient: '🌿'.repeat(41) }, 18, 'square')).toThrow();
  });
  it('draws strings literally instead of interpreting HTML', () => {
    createPosterCanvas(garden, { ...gift, note: '<img src=x onerror=alert(1)> hello' }, 0, 'portrait');
    expect(context.fillText.mock.calls.map((call) => call[0]).join(' ')).toContain('<img');
    expect(document.querySelector('img')).toBeNull();
  });
  it('rejects oversized untrusted text and unsupported output sizes', () => {
    expect(() => createPosterCanvas(garden, { ...gift, note: 'x'.repeat(361) }, 0, 'square')).toThrow();
    expect(() => createPosterCanvas(garden, gift, 0, 'square', 10_000)).toThrow();
    expect(() => createPosterCanvas(garden, gift, 0, 'square', NaN)).toThrow();
  });
  it('encodes a PNG and handles a browser encoder failure', async () => {
    expect((await exportPoster(garden, gift, 0, 'portrait')).type).toBe('image/png');
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation((callback) => callback(null));
    await expect(exportPoster(garden, gift, 0, 'portrait')).rejects.toThrow('encode');
  });

  it('does not capture a poster when cancellation was already requested', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(exportPoster(garden, gift, 0, 'portrait', { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
    expect(garden.capture).not.toHaveBeenCalled();
  });

  it('cancels a pending PNG encode and ignores its late callback', async () => {
    vi.useFakeTimers();
    let encoded: BlobCallback | undefined;
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation((callback) => { encoded = callback; });
    const controller = new AbortController();
    const pending = exportPoster(garden, gift, 0, 'portrait', { signal: controller.signal });
    const rejected = expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    controller.abort();
    await rejected;
    expect(vi.getTimerCount()).toBe(0);
    encoded?.(new Blob(['late-image']));
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('export portability and cancellation', () => {
  function stubVideo() {
    const stopTrack = vi.fn();
    const stream = { getTracks: () => [{ stop: stopTrack }] } as unknown as MediaStream;
    Object.defineProperty(HTMLCanvasElement.prototype, 'captureStream', { configurable: true, value: () => stream });
    class Recorder {
      static isTypeSupported(type: string) { return type === 'video/webm;codecs=vp8'; }
      state = 'inactive';
      ondataavailable: ((event: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;
      start() { this.state = 'recording'; }
      stop() {
        this.state = 'inactive';
        queueMicrotask(() => {
          this.ondataavailable?.({ data: new Blob(['encoded-frame']) });
          this.onstop?.();
        });
      }
    }
    vi.stubGlobal('MediaRecorder', Recorder);
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    return { stopTrack, visibility };
  }
  it('finishes a native-canvas video and releases its tracks', async () => {
    vi.useFakeTimers();
    const { stopTrack } = stubVideo();
    const progress = vi.fn();
    const promise = exportVideo(garden, gift, { onProgress: progress });
    await vi.advanceTimersByTimeAsync(5300);
    const video = await promise;
    expect(video.type).toBe('video/webm;codecs=vp8');
    expect(video.size).toBeGreaterThan(0);
    expect(stopTrack).toHaveBeenCalledOnce();
    expect(progress).toHaveBeenLastCalledWith(100);
  });
  it('stops recording and releases tracks when its tab becomes hidden', async () => {
    const { stopTrack, visibility } = stubVideo();
    const promise = exportVideo(garden, gift);
    visibility.mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    expect(stopTrack).toHaveBeenCalledOnce();
  });
  it('releases tracks even when the browser refuses to start an encoder', async () => {
    const { stopTrack } = stubVideo();
    vi.stubGlobal('MediaRecorder', class {
      static isTypeSupported() { return true; }
      constructor() { throw new Error('Encoder unavailable.'); }
    });
    await expect(exportVideo(garden, gift)).rejects.toThrow('Encoder unavailable');
    expect(stopTrack).toHaveBeenCalledOnce();
  });
  it('packages all 19 ordered PNG frames and instructions without changing the real planting time', async () => {
    vi.stubGlobal('Blob', NodeBlob);
    const progress = vi.fn();
    const originalTime = gift.sentAt;
    const archive = await exportFrames(garden, gift, { onProgress: progress });
    expect(archive.type).toBe('application/zip');
    const files = unzipSync(new Uint8Array(await archive.arrayBuffer()));
    expect(Object.keys(files).filter((name) => name.endsWith('.png'))).toEqual(
      Array.from({ length: 19 }, (_, day) => `slow-bloom-day-${String(day).padStart(2, '0')}.png`),
    );
    expect(files['README.txt']).toBeDefined();
    expect(vi.mocked(garden.update).mock.calls.map(([options]) => options.ageDays)).toEqual(Array.from({ length: 19 }, (_, day) => day));
    expect(progress).toHaveBeenLastCalledWith(100);
    expect(gift.sentAt).toBe(originalTime);
  });
  it('cancels a running frame sequence before allocating the remaining frames', async () => {
    vi.stubGlobal('Blob', NodeBlob);
    const controller = new AbortController();
    await expect(exportFrames(garden, gift, {
      signal: controller.signal, onProgress: () => controller.abort(),
    })).rejects.toMatchObject({ name: 'AbortError' });
    expect(garden.update).toHaveBeenCalledTimes(1);
  });
  it('offers the frame fallback when MediaRecorder is unavailable', async () => {
    vi.stubGlobal('MediaRecorder', undefined);
    expect(canRecordWebM()).toBe(false);
    await expect(exportVideo(garden, gift)).rejects.toThrow('PNG frame ZIP');
  });
  it('does not begin either animation export after cancellation', async () => {
    const controller = new AbortController(); controller.abort();
    await expect(exportFrames(garden, gift, { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
    await expect(exportVideo(garden, gift, { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
    expect(garden.update).not.toHaveBeenCalled();
  });
  it('only accepts supported WebM codecs with canvas capture', () => {
    vi.stubGlobal('MediaRecorder', { isTypeSupported: (type: string) => type === 'video/mp4' });
    Object.defineProperty(HTMLCanvasElement.prototype, 'captureStream', { configurable: true, value: vi.fn() });
    expect(canRecordWebM()).toBe(false);
    vi.stubGlobal('MediaRecorder', { isTypeSupported: (type: string) => type === 'video/webm;codecs=vp8' });
    expect(canRecordWebM()).toBe(true);
    Reflect.deleteProperty(HTMLCanvasElement.prototype, 'captureStream');
  });
});
