import { describe, expect, it } from 'vitest';
import { TextBudget } from './textBudget';

describe('TextBudget', () => {
  it('joins up to the limit for one text', () => {
    const budget = new TextBudget({ textLength: 4, textUnits: 1000 });
    expect(budget.join('ab', 'cd')).toBe('abcd');
    expect(budget.join('ab', 'cde')).toBeNull();
  });

  it('counts UTF-16 units, so an emoji is two', () => {
    const budget = new TextBudget({ textLength: 2, textUnits: 1000 });
    expect(budget.join('🔥', '')).toBe('🔥');
    expect(budget.join('🔥', 'a')).toBeNull();
  });

  it('adds up every text, with 16 extra for each', () => {
    const budget = new TextBudget({ textLength: 100, textUnits: 40 });
    expect(budget.join('a', 'b')).toBe('ab'); // 18
    expect(budget.convert({ type: 'number', value: 123456 })).toBe('123456'); // 22
    expect(budget.join('', '')).toBeNull();
  });

  it('a refused text uses nothing', () => {
    const budget = new TextBudget({ textLength: 3, textUnits: 19 });
    expect(budget.join('ab', 'cd')).toBeNull();
    expect(budget.join('ab', 'c')).toBe('abc');
  });
});
