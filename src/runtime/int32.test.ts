import { expect, it } from 'vitest';
import { addInt32 } from './int32';

it.each([
  [2, 3, 5],
  [2147483647, 1, -2147483648],
  [-2147483648, -1, 2147483647],
])('addInt32(%i, %i) is %i', (left, right, result) => {
  expect(addInt32(left, right)).toBe(result);
});
