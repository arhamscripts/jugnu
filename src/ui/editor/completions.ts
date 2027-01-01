import { canonicalKeywords, keywords } from '../../compiler/lexer/keywords';

export interface KeywordCompletion {
  label: string; // the canonical spelling, which is also what gets inserted
  otherSpellings: string;
  filterText: string; // what Monaco compares with the letters typed so far
}

/** Every keyword once. Typing another accepted spelling finds it too. */
export const keywordCompletions: readonly KeywordCompletion[] = canonicalKeywords.map(
  (canonical) => {
    const others = [...keywords.keys()].filter(
      (spelling) => spelling !== canonical && keywords.get(spelling) === canonical,
    );
    return {
      label: canonical,
      otherSpellings: others.join(', '),
      filterText: [canonical, ...others].join(' '),
    };
  },
);
