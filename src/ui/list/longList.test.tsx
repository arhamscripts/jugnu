import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { textOf } from '../../../tests/support/markup';
import { KEPT_LINE } from '../../../tests/support/sampleTraces';
import type { Trace } from '../../compiler/trace/types';
import { TraceContext } from '../trace/traceContext';
import { LongList } from './LongList';
import { lastPage, pageWithTraced } from './pages';

const numbers = (count: number) => Array.from({ length: count }, (_, i) => i);

describe('pageWithTraced', () => {
  const rows = numbers(1200);

  it('goes to the part with the first traced row, also backwards', () => {
    expect(pageWithTraced(rows, (row) => row === 499, 1)).toBe(0);
    expect(pageWithTraced(rows, (row) => row === 500, 0)).toBe(1);
    expect(pageWithTraced(rows, (row) => row >= 1199, 0)).toBe(2);
    expect(pageWithTraced(rows, (row) => row >= 600, 0)).toBe(1);
  });

  it('stays where a traced row is already drawn, even if an earlier part has one too', () => {
    expect(pageWithTraced(rows, (row) => row > 10, 2)).toBe(2);
  });

  it('stays if this list has nothing that is traced', () => {
    expect(pageWithTraced(rows, () => false, 1)).toBe(1);
  });

  it('has one part for an empty or exactly full list', () => {
    expect([0, 1, 500, 501, 1000, 1001].map(lastPage)).toEqual([0, 0, 0, 1, 1, 2]);
  });
});

describe('LongList', () => {
  /** A list of token numbers, which traces like the Tokens panel. */
  const list = (count: number) => (
    <LongList
      rows={numbers(count)}
      isTraced={(id, trace) => trace.firstToken <= id && id <= trace.lastToken}
    >
      {(drawn) => (
        <ol>
          {drawn.map(({ row, index, mark }) => (
            <li key={row} {...mark}>{`row${index}`}</li>
          ))}
        </ol>
      )}
    </LongList>
  );
  const traced = (trace: Trace, count: number) => (
    <TraceContext value={{ trace, select: () => undefined }}>{list(count)}</TraceContext>
  );
  const rowCount = (html: string) => html.match(/<li/g)?.length;

  it('draws a short list as it is', () => {
    const html = renderToStaticMarkup(list(500));
    expect(rowCount(html)).toBe(500);
    expect(html).not.toContain('button');
  });

  it('draws 500 rows of a very long list, and says which', () => {
    const html = renderToStaticMarkup(list(462_011));
    expect(rowCount(html)).toBe(500);
    expect(textOf(list(462_011))).toContain('1 se 500 tak, kul 462011');
  });

  it('jumps to a traced row that is not drawn yet, and marks every traced row', () => {
    const html = renderToStaticMarkup(
      traced({ ...KEPT_LINE, firstToken: 200_123, lastToken: 200_125 }, 462_011),
    );
    expect(rowCount(html)).toBe(500);
    expect(html).toContain('200001 se 200500 tak');
    expect(html.match(/<li aria-current="true">row\d+/g)).toEqual([
      '<li aria-current="true">row200123',
      '<li aria-current="true">row200124',
      '<li aria-current="true">row200125',
    ]);
  });

  it('marks nothing without a trace', () => {
    expect(renderToStaticMarkup(list(1200))).not.toContain('aria-current');
  });
});
