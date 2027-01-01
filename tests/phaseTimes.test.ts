import { expect, it } from 'vitest';
import { compile } from '../src/compiler/index';

/** A clock that shows 1 ms more every time anyone looks at it. */
function clock() {
  let time = 0;
  return () => (time += 1);
}

it('measures every phase that runs', () => {
  expect(compile('bolo(1);', { now: clock() }).times).toEqual({
    tokens: 1, tree: 1, meaning: 1, ir: 1, optimize: 1, code: 1,
  });
  expect(compile('bolo(1);', { now: clock(), optimize: false }).times).not.toHaveProperty('optimize');
});

it('measures only the phases before an error', () => {
  expect(Object.keys(compile('bolo(;', { now: clock() }).times)).toEqual(['tokens', 'tree']);
  expect(Object.keys(compile('bolo(y);', { now: clock() }).times)).toEqual(['tokens', 'tree', 'meaning']);
});

it('measures nothing without a clock', () => {
  expect(compile('bolo(1);').times).toEqual({});
});
