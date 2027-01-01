import type { Scope, Span, SymbolId, SymbolInfo } from '../shared/types';

type Declaration = Pick<SymbolInfo, 'name' | 'kind' | 'type' | 'paramTypes' | 'declaredAt'>;

/**
 * Every declared name and the scope it belongs to. Closing a scope only changes which names are
 * visible. Nothing is thrown away, because later phases and the symbol panel need all of it.
 */
export class SymbolTable {
  readonly symbols: SymbolInfo[] = [];
  readonly scopes: Scope[] = [];
  private current: Scope;

  constructor() {
    this.current = this.addScope('global', null);
  }

  openScope(kind: Scope['kind']): void {
    this.current = this.addScope(kind, this.current.id);
  }

  closeScope(): void {
    if (this.current.parentId === null) throw new Error('Compiler bug: closed the global scope');
    this.current = this.scopes[this.current.parentId];
  }

  /** Adds a name to the current scope. Returns null if this scope already has it. */
  declare(declaration: Declaration): SymbolInfo | null {
    if (this.find(declaration.name, this.current)) return null;
    const symbol: SymbolInfo = {
      ...declaration,
      id: this.symbols.length,
      scopeId: this.current.id,
      references: [],
    };
    this.symbols.push(symbol);
    this.current.symbolIds.push(symbol.id);
    return symbol;
  }

  /** Finds a name, searching outwards, so an inner name hides an outer one. */
  lookup(name: string): SymbolInfo | undefined {
    for (const scope of this.openScopes()) {
      const symbol = this.find(name, scope);
      if (symbol) return symbol;
    }
    return undefined;
  }

  /** Every symbol that can be seen from here, nearest scope first. */
  visible(): SymbolInfo[] {
    return this.openScopes().flatMap((scope) => scope.symbolIds.map((id) => this.symbols[id]));
  }

  addReference(id: SymbolId, span: Span): void {
    this.symbols[id].references.push(span);
  }

  private find(name: string, scope: Scope): SymbolInfo | undefined {
    return scope.symbolIds.map((id) => this.symbols[id]).find((symbol) => symbol.name === name);
  }

  /** The current scope and everything around it, innermost first. */
  private openScopes(): Scope[] {
    const open: Scope[] = [];
    for (let id: number | null = this.current.id; id !== null; id = this.scopes[id].parentId) {
      open.push(this.scopes[id]);
    }
    return open;
  }

  private addScope(kind: Scope['kind'], parentId: number | null): Scope {
    const scope: Scope = { id: this.scopes.length, parentId, kind, symbolIds: [] };
    this.scopes.push(scope);
    return scope;
  }
}
