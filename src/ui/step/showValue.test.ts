import { describe, expect, it } from 'vitest';
import type { BaseValue } from '../../runtime/value';
import { showValue } from './showValue';

const text = (value: string): BaseValue => ({ type: 'text', value });

describe('showValue', () => {
  it('tells values of different types apart', () => {
    expect(showValue({ type: 'number', value: 5 }, 'en')).toBe('5');
    expect(showValue({ type: 'decimal', value: 5 }, 'en')).toBe('5.0');
    expect(showValue(text('5'), 'en')).toBe('"5"');
    expect(showValue(text('a\n"b"'), 'en')).toBe('"a\\n\\"b\\""');
    expect(showValue({ type: 'yesno', value: true }, 'en')).toBe('sahi');
  });

  it('shows an array with its elements', () => {
    expect(showValue({ type: 'array', items: [] }, 'en')).toBe('[]');
    expect(showValue({ type: 'array', items: [text('a'), text('b')] }, 'en')).toBe('["a", "b"]');
  });

  it('shows 200 characters of a text, and how many are hidden', () => {
    expect(showValue(text('a'.repeat(200)), 'en')).toBe(`"${'a'.repeat(200)}"`);
    const long = text('a'.repeat(1_000_000));
    expect(showValue(long, 'en')).toBe(`"${'a'.repeat(200)}"… (999800 more characters)`);
    expect(showValue(long, 'ur')).toContain('(mazeed 999800 characters)');
  });

  it('does not cut an emoji in half', () => {
    const shown = showValue(text(`${'a'.repeat(199)}😀b`), 'en');
    expect(shown).toBe(`"${'a'.repeat(199)}"… (3 more characters)`);
  });

  it('shows 100 elements of an array, and how many are hidden', () => {
    const items = (count: number) =>
      Array.from({ length: count }, (): BaseValue => ({ type: 'decimal', value: 1 }));
    const array = (count: number) => showValue({ type: 'array', items: items(count) }, 'en');
    expect(array(100)).toBe(`[${Array(100).fill('1.0').join(', ')}]`);
    expect(array(101)).toBe(`[${Array(100).fill('1.0').join(', ')}, …] (1 more values)`);
    expect(showValue({ type: 'array', items: items(101) }, 'ur')).toContain('(mazeed 1 values)');
  });

  it('never looks at the elements it hides, so a huge array does not slow a step', () => {
    const items = Array.from({ length: 1_000_000 }, (): BaseValue => ({ type: 'number', value: 7 }));
    Object.defineProperty(items, 100, {
      get: () => {
        throw new Error('read a hidden element');
      },
    });
    expect(showValue({ type: 'array', items }, 'en')).toContain('(999900 more values)');
  });
});
