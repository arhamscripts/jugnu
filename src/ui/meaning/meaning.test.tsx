import { describe, expect, it } from 'vitest';
import { textOf } from '../../../tests/support/markup';
import { compile } from '../../compiler/index';
import { SymbolsPanel } from '../symbols/SymbolsPanel';
import { MeaningPanel } from './MeaningPanel';
import { ScopeTree } from './ScopeTree';

const good = compile('bol(2 + 3);');
if (!good.semantic) throw new Error('The sample program should compile');
const { semantic } = good;

describe('Meaning', () => {
  it('Meaning shows the type of each expression', () => {
    const panel = (
      <MeaningPanel source={good.source} program={good.parsed.program} semantic={semantic} />
    );
    expect(textOf(panel)).toContain('2 + 3 number 2 number 3 number');
  });
});

describe('a program with functions and scopes', () => {
  const { semantic: names } = compile(
    'scene f(a: number, b: text[]) {\n  agar (a > 0) { rakho c = a; bolo(c, b[0]); }\n}\nf(1, ["x"]);',
  );
  if (!names) throw new Error('The program should compile');

  it('Symbols shows each name, with the signature of functions and built-ins', () => {
    const text = textOf(<SymbolsPanel semantic={names} missing="" />);
    expect(text).toContain('f function (number, text[]) → khali global 1 1 dafa');
    expect(text).toContain('c variable number block 2 2 1 dafa');
    expect(text).toContain('bharo builtin (number, T) → T[] global – 0 dafa');
    expect(text.indexOf('c variable')).toBeLessThan(text.indexOf('kitne builtin'));
  });

  it('Symbols explains why it is empty', () => {
    expect(textOf(<SymbolsPanel semantic={null} missing="kyun" />)).toBe('kyun');
  });

  it('Meaning shows which scope is inside which', () => {
    expect(textOf(<ScopeTree semantic={names} />)).toBe('global: f function 1: a, b block 2: c');
  });
});
