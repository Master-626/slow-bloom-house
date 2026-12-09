/** User-visible limits count Unicode code points, not UTF-16 storage units. */
export function codePointLength(value: string): number {
  return Array.from(value).length;
}

/** Clip without splitting a supplementary-plane character; preserve whitespace. */
export function clipText(value: string, maximum: number): string {
  return Array.from(value).slice(0, maximum).join('');
}
