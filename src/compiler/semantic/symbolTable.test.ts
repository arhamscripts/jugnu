import { describe, expect, it } from 'vitest';
import { SymbolTable } from './symbolTable';
import { NUMBER, TEXT } from './typeRules';

const variable = (name: string, type = NUMBER) =>
  ({ name, kind: 'variable', type, declaredAt: null }) as const;

describe('SymbolTable', () => {
  it('lets an inner scope hide an outer name, until the scope closes', () => {
    const table = new SymbolTable();
    table.declare(variable('x'));
    table.openScope('block');
    table.declare(variable('x', TEXT));
    expect(table.lookup('x')?.type).toEqual(TEXT);
    table.closeScope();
    expect(table.lookup('x')?.type).toEqual(NUMBER);
  });

  it('refuses the same name twice in one scope', () => {
    const table = new SymbolTable();
    expect(table.declare(variable('x'))).not.toBeNull();
    expect(table.declare(variable('x'))).toBeNull();
    expect(table.symbols).toHaveLength(1);
  });

  it('keeps closed scopes, but does not search them', () => {
    const table = new SymbolTable();
    table.openScope('block');
    table.declare(variable('x'));
    table.closeScope();
    expect(table.lookup('x')).toBeUndefined();
    expect(table.scopes).toEqual([
      { id: 0, parentId: null, kind: 'global', symbolIds: [] },
      { id: 1, parentId: 0, kind: 'block', symbolIds: [0] },
    ]);
  });

  it('lists visible names from the nearest scope outwards', () => {
    const table = new SymbolTable();
    table.declare(variable('outer'));
    table.openScope('block');
    table.declare(variable('inner'));
    expect(table.visible().map((symbol) => symbol.name)).toEqual(['inner', 'outer']);
  });

  it('throws if the global scope is closed, because that is a compiler bug', () => {
    expect(() => new SymbolTable().closeScope()).toThrow('global scope');
  });
});
