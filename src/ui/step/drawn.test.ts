import { expect, it } from 'vitest';
import { endOf, lineAt, newestFirst, windowAround } from './drawn';

const at = (start: number) => ({ start, end: start + 1, line: 1, column: 1 });

it('windowAround always has the item in it, and at most as many as asked', () => {
  expect(windowAround(3, 10, 500)).toEqual({ start: 0, end: 10 });
  expect(windowAround(499, 50_000, 500)).toEqual({ start: 0, end: 500 });
  expect(windowAround(500, 50_000, 500)).toEqual({ start: 500, end: 1000 });
  expect(windowAround(1001, 1002, 500)).toEqual({ start: 1000, end: 1002 });
});

it('newestFirst and endOf keep the end, and say how much is left out', () => {
  expect(newestFirst([1, 2, 3], 2)).toEqual({ shown: [3, 2], hidden: 1 });
  expect(newestFirst([1, 2], 2)).toEqual({ shown: [2, 1], hidden: 0 });
  expect(endOf('abc', 2)).toEqual({ shown: 'bc', hidden: 1 });
  expect(endOf('', 2)).toEqual({ shown: '', hidden: 0 });
});

it('lineAt finds the line around a position', () => {
  const source = '\nbolo(1);\n  bolo(2);';
  expect([0, 1, 5, 12].map((start) => lineAt(source, at(start)))).toEqual([
    '', 'bolo(1);', 'bolo(1);', 'bolo(2);',
  ]);
});

it('lineAt cuts a very long line, starting at the position', () => {
  const source = `bolo(1); ${'bolo(2); '.repeat(1000)}`;
  expect(lineAt(source, at(0))).toBe(`${source.slice(0, 200)}…`);
  expect(lineAt(source, at(9))).toBe(`…${source.slice(9, 209)}…`);
});
