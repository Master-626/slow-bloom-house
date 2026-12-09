import { strToU8, zipSync, type Zippable } from 'fflate';
import type { GardenHandle } from '../flora-grow';
import { t } from '../i18n';
import { LIMITS, type Gift, type Locale } from '../types';
import { flowerById } from './floriography';
import { codePointLength } from './text';

export type PosterFormat = 'portrait' | 'story' | 'square';
export interface ExportOptions {
  onProgress?: (progress: number) => void;
  signal?: AbortSignal;
}
export const POSTER_SIZES: Record<PosterFormat, readonly [number, number]> = {
  portrait: [1080, 1350], story: [1080, 1920], square: [1080, 1080],
};
const SERIF = 'Georgia, "Noto Serif CJK SC", "Noto Serif CJK TC", "Noto Serif CJK JP", "Songti SC", "Yu Mincho", serif';
const SANS = 'system-ui, "Noto Sans CJK SC", "Microsoft YaHei", "Yu Gothic", sans-serif';
const COLORS = { paper: '#eee9df', ink: '#354b3d', muted: '#687368', rule: '#ccc5b6', clay: '#ae6e52' };

function graphemes(text: string, locale?: Locale): string[] {
  if (typeof Intl.Segmenter === 'function') {
    return Array.from(new Intl.Segmenter(locale, { granularity: 'grapheme' }).segment(text), (part) => part.segment);
  }
  return Array.from(text);
}

/** Keeps explicit paragraphs, wraps CJK without spaces, and never splits an emoji grapheme. */
export function wrapText(context: Pick<CanvasRenderingContext2D, 'measureText'>, text: string, maxWidth: number, locale?: Locale): string[] {
  if (!Number.isFinite(maxWidth) || maxWidth <= 0) throw new Error('Invalid text width.');
  const lines: string[] = [];
  for (const paragraph of text.replace(/\r\n?/g, '\n').split('\n')) {
    let line: string[] = [];
    for (const character of graphemes(paragraph, locale)) {
      line.push(character);
      if (context.measureText(line.join('')).width <= maxWidth || line.length === 1) continue;
      if (/\s/u.test(character)) {
        lines.push(line.join('').trimEnd());
        line = [];
        continue;
      }
      let breakAt = -1;
      for (let index = line.length - 2; index > 0; index--) {
        if (/\s/u.test(line[index])) { breakAt = index; break; }
      }
      if (breakAt > 0) {
        lines.push(line.slice(0, breakAt).join('').trimEnd());
        line = line.slice(breakAt + 1);
      } else {
        const last = line.pop()!;
        lines.push(line.join('').trimEnd());
        line = /\s/u.test(last) ? [] : [last];
      }
    }
    if (line.length || !paragraph) lines.push(line.join('').trimEnd());
  }
  return lines;
}

export function fitNote(
  context: Pick<CanvasRenderingContext2D, 'measureText' | 'font'>,
  note: string, width: number, maxHeight: number, initialSize: number, locale: Locale,
): { lines: string[]; size: number; lineHeight: number } {
  if (!Number.isFinite(maxHeight) || maxHeight <= 0 || !Number.isFinite(initialSize) || initialSize < 1) throw new Error('Invalid note bounds.');
  // Posters reflow whitespace into prose; even a note with many manual newlines stays complete.
  const flowing = note.replace(/\s+/gu, ' ').trim();
  let size = initialSize;
  let lines: string[];
  let lineHeight: number;
  do {
    context.font = `${size}px ${SERIF}`;
    lines = wrapText(context, flowing, width, locale);
    lineHeight = size * 1.5;
    if (lines.length * lineHeight <= maxHeight) return { lines, size, lineHeight };
    size -= 1;
  } while (size >= 1);
  throw new Error('The note does not fit this poster.');
}

function checkAbort(signal?: AbortSignal): void {
  if (signal?.aborted) throw new DOMException('Export cancelled.', 'AbortError');
}

function assertGift(gift: Gift): void {
  if (codePointLength(gift.note) > LIMITS.note || codePointLength(gift.recipient) > LIMITS.name || codePointLength(gift.sender) > LIMITS.name) {
    throw new Error('Gift text exceeds the export limits.');
  }
}

/** Canvas-only layout: user text is never inserted as HTML, SVG, or a URL. */
export function createPosterCanvas(
  garden: GardenHandle, gift: Gift, ageDays: number, format: PosterFormat, outputWidth?: number,
): HTMLCanvasElement {
  assertGift(gift);
  const dimensions = POSTER_SIZES[format];
  if (!dimensions) throw new Error('Unknown poster format.');
  const width = outputWidth ?? dimensions[0];
  if (!Number.isFinite(width) || width < 360 || width > 2160) throw new Error('Unsupported poster width.');
  const height = Math.round(width * dimensions[1] / dimensions[0]);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width);
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas export is unavailable.');
  const s = width / 1080;
  const margin = 78 * s;
  const innerWidth = width - margin * 2;
  ctx.fillStyle = COLORS.paper;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = COLORS.rule;
  ctx.lineWidth = 1.5 * s;
  ctx.strokeRect(25 * s, 25 * s, width - 50 * s, height - 50 * s);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COLORS.ink;
  ctx.font = `500 ${23 * s}px ${SANS}`;
  ctx.fillText(t(gift.locale, 'brand'), width / 2, 72 * s);
  ctx.fillStyle = COLORS.muted;
  ctx.font = `${16 * s}px ${SANS}`;
  ctx.fillText(t(gift.locale, 'tagline'), width / 2, 108 * s);

  const namedTitle = gift.recipient ? t(gift.locale, 'forName', { name: gift.recipient }) : '';
  ctx.font = `${25 * s}px ${SERIF}`;
  const nameLines = namedTitle ? wrapText(ctx, namedTitle, innerWidth, gift.locale) : [];
  const plantTop = (145 + nameLines.length * 35) * s;
  ctx.fillStyle = COLORS.ink;
  nameLines.forEach((line, index) => ctx.fillText(line, width / 2, (151 + index * 35) * s));

  const note = fitNote(ctx, gift.note, innerWidth - 28 * s, height * (format === 'square' ? 0.32 : 0.27), (format === 'square' ? 31 : 36) * s, gift.locale);
  const noteHeight = Math.max(note.lineHeight, note.lines.length * note.lineHeight);
  ctx.font = `${21 * s}px ${SERIF}`;
  const signature = gift.sender ? wrapText(ctx, t(gift.locale, 'fromName', { name: gift.sender }), innerWidth, gift.locale) : [];
  const signatureHeight = signature.length * 30 * s;
  const names = gift.flowers.map((id) => flowerById(id)?.names[gift.locale] ?? '').filter(Boolean).join(' · ');
  ctx.font = `${16 * s}px ${SANS}`;
  const flowerLines = wrapText(ctx, names, innerWidth, gift.locale);
  const bottomReserved = 119 * s + signatureHeight + flowerLines.length * 23 * s;
  const noteTop = height - bottomReserved - noteHeight;
  const plantHeight = Math.floor(noteTop - plantTop - 45 * s);
  if (plantHeight < 180 * s) throw new Error('Not enough space for the plant.');

  const plant = garden.capture(Math.round(innerWidth), plantHeight);
  ctx.drawImage(plant, margin, plantTop, innerWidth, plantHeight);
  ctx.strokeStyle = COLORS.clay;
  ctx.lineWidth = 1.5 * s;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 32 * s, noteTop - 20 * s);
  ctx.lineTo(width / 2 + 32 * s, noteTop - 20 * s);
  ctx.stroke();
  ctx.fillStyle = COLORS.ink;
  ctx.font = `${note.size}px ${SERIF}`;
  note.lines.forEach((line, index) => ctx.fillText(line, width / 2, noteTop + note.lineHeight * (index + 0.5)));
  let y = noteTop + noteHeight + 28 * s;
  ctx.font = `italic ${21 * s}px ${SERIF}`;
  ctx.fillStyle = COLORS.muted;
  signature.forEach((line) => { ctx.fillText(line, width / 2, y); y += 30 * s; });
  y += 20 * s;
  ctx.font = `${16 * s}px ${SANS}`;
  flowerLines.forEach((line) => { ctx.fillText(line, width / 2, y); y += 23 * s; });
  ctx.fillStyle = COLORS.clay;
  ctx.font = `500 ${17 * s}px ${SANS}`;
  const day = Math.max(0, Math.min(18, Math.floor(Number.isFinite(ageDays) ? ageDays : 0)));
  ctx.fillText(`${t(gift.locale, 'day', { day })}  /  18`, width / 2, height - 63 * s);
  return canvas;
}

function pngBlob(canvas: HTMLCanvasElement, signal?: AbortSignal): Promise<Blob> {
  checkAbort(signal);
  return new Promise((resolve, reject) => {
    const finish = (blob: Blob | null) => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      if (signal?.aborted) reject(new DOMException('Export cancelled.', 'AbortError'));
      else if (blob) resolve(blob);
      else reject(new Error('The browser could not encode this PNG.'));
    };
    const abort = () => finish(null);
    const timer = setTimeout(() => finish(null), 10_000);
    signal?.addEventListener('abort', abort, { once: true });
    try { canvas.toBlob(finish, 'image/png'); } catch { finish(null); }
  });
}

export async function exportPoster(garden: GardenHandle, gift: Gift, ageDays: number, format: PosterFormat, options: ExportOptions = {}): Promise<Blob> {
  checkAbort(options.signal);
  return pngBlob(createPosterCanvas(garden, gift, ageDays, format), options.signal);
}

function waitFrame(ms: number, signal?: AbortSignal): Promise<void> {
  checkAbort(signal);
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      reject(new DOMException('Export cancelled.', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', abort, { once: true });
  });
}

export async function exportFrames(garden: GardenHandle, gift: Gift, options: ExportOptions = {}): Promise<Blob> {
  checkAbort(options.signal);
  const files: Zippable = {};
  for (let day = 0; day <= 18; day++) {
    checkAbort(options.signal);
    garden.update({ ageDays: day });
    const frame = createPosterCanvas(garden, gift, day, 'portrait', 720);
    const blob = await pngBlob(frame, options.signal);
    files[`slow-bloom-day-${String(day).padStart(2, '0')}.png`] = new Uint8Array(await blob.arrayBuffer());
    options.onProgress?.(Math.round((day + 1) / 19 * 100));
    await waitFrame(0, options.signal);
  }
  files['README.txt'] = new Uint8Array(strToU8([
    'Slow Bloom House — growth study',
    '19 original PNG frames, one for each day from 0 to 18. Each frame is 720 × 900 pixels.',
    'Import them in filename order into your preferred video editor; display each for about 0.25 seconds.',
    'This is a preview. Exporting does not change the real planting timestamp.',
    'The frames include the note and any sender/recipient display names. Share them intentionally.',
    'Made locally in your browser. Only the approved note and display names are included; no API key or separate full-letter field.',
  ].join('\n')));
  checkAbort(options.signal);
  return new Blob([new Uint8Array(zipSync(files, { level: 0 }))], { type: 'application/zip' });
}

function webmType(): string | null {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function'
    || typeof HTMLCanvasElement.prototype.captureStream !== 'function') return null;
  return ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((type) => MediaRecorder.isTypeSupported(type)) ?? null;
}

export function canRecordWebM(): boolean {
  return webmType() !== null;
}

/** Records only the export canvas; no microphone, camera, display capture, or permissions are involved. */
export async function exportVideo(garden: GardenHandle, gift: Gift, options: ExportOptions = {}): Promise<Blob> {
  checkAbort(options.signal);
  const mimeType = webmType();
  if (!mimeType) throw new Error('WebM recording is unavailable. Download the PNG frame ZIP instead.');
  if (document.visibilityState === 'hidden') throw new Error('Keep this tab visible while recording.');
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 900;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas export is unavailable.');
  const controller = new AbortController();
  const abort = () => controller.abort();
  const hide = () => { if (document.visibilityState === 'hidden') controller.abort(); };
  options.signal?.addEventListener('abort', abort, { once: true });
  document.addEventListener('visibilitychange', hide);
  const timeout = setTimeout(abort, 20_000);
  let stream: MediaStream | undefined;
  let recorder: MediaRecorder | undefined;
  let stopTimer: ReturnType<typeof setTimeout> | undefined;
  let rejectRecording: ((reason: Error) => void) | undefined;
  const recordingAbort = () => rejectRecording?.(new DOMException('Export cancelled.', 'AbortError'));
  controller.signal.addEventListener('abort', recordingAbort, { once: true });
  try {
    garden.update({ ageDays: 0 });
    ctx.drawImage(createPosterCanvas(garden, gift, 0, 'portrait', 720), 0, 0);
    stream = canvas.captureStream(12);
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2_500_000 });
    const chunks: Blob[] = [];
    const completed = new Promise<Blob>((resolve, reject) => {
      rejectRecording = reject;
      recorder!.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      recorder!.onerror = () => {
        controller.abort();
        reject(new Error('The browser video encoder failed.'));
      };
      recorder!.onstop = () => {
        clearTimeout(stopTimer);
        const blob = new Blob(chunks, { type: mimeType });
        if (blob.size) resolve(blob);
        else reject(new Error('The video encoder produced no frames.'));
      };
    });
    // Attach a rejection handler immediately, including errors emitted while the frame loop runs.
    void completed.catch(() => {});
    recorder.start(250);
    for (let day = 0; day <= 18; day++) {
      checkAbort(controller.signal);
      garden.update({ ageDays: day });
      ctx.drawImage(createPosterCanvas(garden, gift, day, 'portrait', 720), 0, 0);
      options.onProgress?.(Math.round((day + 1) / 19 * 100));
      await waitFrame(day === 18 ? 700 : 250, controller.signal);
    }
    stopTimer = setTimeout(() => rejectRecording?.(new Error('The video encoder did not finish.')), 5000);
    recorder.stop();
    return await completed;
  } finally {
    clearTimeout(timeout);
    clearTimeout(stopTimer);
    options.signal?.removeEventListener('abort', abort);
    document.removeEventListener('visibilitychange', hide);
    controller.abort();
    controller.signal.removeEventListener('abort', recordingAbort);
    if (recorder) {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      recorder.onerror = null;
      if (recorder.state !== 'inactive') {
        try { recorder.stop(); } catch { /* An already-stopped platform encoder needs no extra cleanup. */ }
      }
    }
    stream?.getTracks().forEach((track) => track.stop());
  }
}
