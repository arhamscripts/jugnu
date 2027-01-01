import { describe, expect, it } from 'vitest';
import {
  addInt32, divInt32, modInt32, mulInt32, negInt32, subInt32, truncateToInt32,
} from './int32';

describe('32-bit arithmetic', () => {
  it.each([
    ['add', addInt32(2, 3), 5],
    ['add wraps up', addInt32(2147483647, 1), -2147483648],
    ['add wraps down', addInt32(-2147483648, -1), 2147483647],
    ['subtract wraps', subInt32(-2147483648, 1), 2147483647],
    ['multiply keeps the exact low bits', mulInt32(2147483647, 2147483647), 1],
    ['multiply wraps', mulInt32(65536, 65536), 0],
    ['divide truncates toward zero', divInt32(-7, 2), -3],
    ['the one division that overflows', divInt32(-2147483648, -1), -2147483648],
    ['remainder follows the left sign', modInt32(-7, 2), -1],
    ['remainder is never negative zero', modInt32(-4, 2), 0],
    ['negate wraps', negInt32(-2147483648), -2147483648],
    ['negating zero gives plain zero', negInt32(0), 0],
  ])('%s', (_case, actual, expected) => {
    expect(actual).toBe(expected);
  });
});

it.each([
  [2.9, 2],
  [-2.9, -2],
  [-0.5, 0],
  [2147483647.9, 2147483647],
  [2147483648, null],
  [-2147483648.9, -2147483648],
  [-2147483649, null],
  [NaN, null],
  [Infinity, null],
])('truncateToInt32(%d) is %s', (value, expected) => {
  expect(truncateToInt32(value)).toBe(expected);
});
