import { describe, expect, it } from 'vitest';
import { editDistance, suggest } from './suggest';

it.each([
  ['count', 'count', 0],
  ['cuont', 'count', 1],
  ['cont', 'count', 1],
  ['counts', 'count', 1],
  ['coupt', 'count', 1],
  ['', 'abc', 3],
])('editDistance(%j, %j) is %i', (a, b, distance) => {
  expect(editDistance(a, b)).toBe(distance);
});

describe('suggest', () => {
  it('finds a visible name or a keyword', () => {
    expect(suggest('cuont', ['total', 'count'])).toBe('count');
    expect(suggest('rakhoo', [])).toBe('rakho');
  });

  it('allows two mistakes only in names longer than four letters', () => {
    expect(suggest('averege', ['average'])).toBe('average');
    expect(suggest('avrage1', ['average'])).toBe('average');
    expect(suggest('abcd', ['abxy'])).toBeUndefined();
  });

  it('does not guess for one or two letters', () => {
    expect(suggest('xy', ['x'])).toBeUndefined();
  });

  it('turns an English keyword into the Jugnu one, whatever its length', () => {
    expect(suggest('if', ['i'])).toBe('agar');
    expect(suggest('print', ['point'])).toBe('bolo');
  });

  it('prefers the closest name, then the first one listed', () => {
    expect(suggest('totel', ['hotel', 'total'])).toBe('hotel');
    expect(suggest('counter', ['count', 'counted'])).toBe('counted');
  });
});
