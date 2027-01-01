import { describe, expect, it } from 'vitest';
import { canonicalKeywords, keywords } from '../../compiler/lexer/keywords';
import { keywordCompletions } from './completions';

describe('keyword completion', () => {
  it('offers every keyword once, in its canonical spelling', () => {
    expect(keywordCompletions.map(({ label }) => label)).toEqual(canonicalKeywords);
  });

  it.each([...keywords])('finds %s as %s', (spelling, canonical) => {
    const found = keywordCompletions.filter(({ filterText }) =>
      filterText.split(' ').includes(spelling),
    );
    expect(found.map(({ label }) => label)).toEqual([canonical]);
  });

  it('does not offer `or`, which is an ordinary name', () => {
    expect(keywordCompletions.some(({ filterText }) => /\bor\b/.test(filterText))).toBe(false);
  });
});
