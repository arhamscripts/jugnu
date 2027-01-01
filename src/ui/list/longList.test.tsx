import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { textOf } from '../../../tests/support/markup';
import { KEPT_LINE } from '../../../tests/support/sampleTraces';
import type { Trace } from '../../compiler/trace/types';
import { TraceContext } from '../trace/traceContext';
import { LongList } from './LongList';
import { lastPage, pageWithTraced, pickAfterKey } from './pages';
import { Pick } from './Pick';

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
      selectionOf={(id) => (id === 0 ? null : { kind: 'token', id })}
    >
      {(drawn) => (
        <ol>
          {drawn.map(({ row, index, mark, pick }) => (
            <li key={row} {...mark}>
              <Pick pick={pick}>{`row${index}`}</Pick>
            </li>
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
    expect(html).not.toContain('class="parts"');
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
    const marked = Array.from(html.matchAll(/<li aria-current="true">.*?(row\d+)/g), ([, row]) => row);
    expect(marked).toEqual(['row200123', 'row200124', 'row200125']);
  });

  it('marks nothing without a trace', () => {
    expect(renderToStaticMarkup(list(1200))).not.toContain('aria-current');
  });

  const tabStops = (html: string) =>
    Array.from(html.matchAll(/class="pick" tabindex="0">(row\d+)/gi), ([, row]) => row);

  it('is one Tab stop: the first row that can be picked, or else the traced row', () => {
    expect(tabStops(renderToStaticMarkup(list(1200)))).toEqual(['row1']); // row 0 is a heading
    const html = renderToStaticMarkup(traced({ ...KEPT_LINE, firstToken: 700, lastToken: 702 }, 1200));
    expect(tabStops(html)).toEqual(['row700']);
  });
});

it('pickAfterKey moves with the arrows, Home and End, and stops at both ends', () => {
  const after = (key: string) => [0, 1, 2].map((current) => pickAfterKey(key, current, 3));
  expect(after('ArrowDown')).toEqual([1, 2, 2]);
  expect(after('ArrowUp')).toEqual([0, 0, 1]);
  expect(after('Home')).toEqual([0, 0, 0]);
  expect(after('End')).toEqual([2, 2, 2]);
  expect(after('Enter')).toEqual([null, null, null]); // left to the button
});
