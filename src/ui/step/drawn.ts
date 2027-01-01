import type { Span } from '../../compiler/shared/types';

const MAX_LINE = 200;

/** The part of a long list that is drawn around one of its items. */
export function windowAround(index: number, count: number, size: number) {
  const start = Math.floor(index / size) * size;
  return { start, end: Math.min(start + size, count) };
}

/** The last items, newest first, and how many older ones are left out. */
export function newestFirst<Item>(items: readonly Item[], max: number) {
  return { shown: items.slice(-max).reverse(), hidden: Math.max(0, items.length - max) };
}

/** The end of a text, and how many characters before it are left out. */
export function endOf(text: string, max: number) {
  return { shown: text.slice(-max), hidden: Math.max(0, text.length - max) };
}

/** The line of code that a position is on. A very long line starts at the position instead. */
export function lineAt(source: string, { start }: Span): string {
  const lineStart = start === 0 ? 0 : source.lastIndexOf('\n', start - 1) + 1;
  const newline = source.indexOf('\n', start);
  const lineEnd = newline === -1 ? source.length : newline;
  if (lineEnd - lineStart <= MAX_LINE) return source.slice(lineStart, lineEnd).trim();
  const part = source.slice(start, Math.min(lineEnd, start + MAX_LINE));
  return `${start > lineStart ? '…' : ''}${part}${start + MAX_LINE < lineEnd ? '…' : ''}`;
}
