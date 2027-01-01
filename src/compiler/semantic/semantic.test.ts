import { describe, expect, it } from 'vitest';
import { lex } from '../lexer/lexer';
import { childNodes } from '../parser/childNodes';
import { parse } from '../parser/parser';
import type { Program } from '../shared/types';
import { analyze } from './analyze';

const parseSource = (source: string) => parse(lex(source).tokens).program;
const numberType = { kind: 'base', name: 'number' };

describe('analyze', () => {
  it('gives every expression in bolo(2 + 3); the type number', () => {
    const program = parseSource('bolo(2 + 3);');
    const print = childNodes(program)[0];
    const sum = childNodes(print)[0];
    const { types, diagnostics } = analyze(program);

    expect(diagnostics).toEqual([]);
    for (const expr of [sum, ...childNodes(sum)]) {
      expect(types.get(expr.id)).toEqual(numberType);
    }
    // Statements do not have a value, so they do not have a type.
    expect(types.size).toBe(3);
    expect(types.has(print.id)).toBe(false);
  });

  it('starts with one global scope and no symbols', () => {
    const { scopes, symbols, bindings } = analyze(parseSource('bolo(1);'));
    expect(scopes).toEqual([{ id: 0, parentId: null, kind: 'global', symbolIds: [] }]);
    expect(symbols).toEqual([]);
    expect(bindings.size).toBe(0);
  });

  it('accepts an empty program', () => {
    expect(analyze(parseSource('')).types.size).toBe(0);
  });

  it('throws for a node that is not built yet, instead of letting it pass unchecked', () => {
    const program = parseSource('');
    const base = { id: 99, span: program.span, firstToken: 0, lastToken: 0 };
    const withBreak: Program = { ...program, items: [{ ...base, kind: 'Break' }] };
    expect(() => analyze(withBreak)).toThrow('Break is not supported yet');
  });
});
