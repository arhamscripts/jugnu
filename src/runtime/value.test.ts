import { expect, it } from 'vitest';
import { formatValue, makeValue, type BaseValue } from './value';

it.each<[BaseValue, string]>([
  [{ type: 'number', value: -7 }, '-7'],
  [{ type: 'decimal', value: 4 }, '4.0'],
  [{ type: 'decimal', value: -4 }, '-4.0'],
  [{ type: 'decimal', value: 84.5 }, '84.5'],
  [{ type: 'decimal', value: 1e21 }, '1e+21'],
  [{ type: 'decimal', value: Infinity }, 'Infinity'],
  [{ type: 'decimal', value: NaN }, 'NaN'],
  [{ type: 'text', value: 'a b' }, 'a b'],
  [{ type: 'yesno', value: true }, 'sahi'],
  [{ type: 'yesno', value: false }, 'galat'],
])('formatValue(%j) is %s', (value, text) => {
  expect(formatValue(value)).toBe(text);
});

it('makeValue throws when the type and value do not match', () => {
  expect(makeValue('decimal', 4)).toEqual({ type: 'decimal', value: 4 });
  expect(() => makeValue('text', 4)).toThrow('number is not a text');
});
