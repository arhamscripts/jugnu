import type { Scope, SemanticResult } from '../../compiler/shared/types';
import { scopeName } from '../symbols/scopeName';

/** Shows which scope is inside which, and the names each one holds. */
export function ScopeTree({ semantic }: { semantic: SemanticResult }) {
  return (
    <ul className="tree">
      <ScopeItem scope={semantic.scopes[0]} semantic={semantic} />
    </ul>
  );
}

function ScopeItem({ scope, semantic }: { scope: Scope; semantic: SemanticResult }) {
  const names = scope.symbolIds
    .map((id) => semantic.symbols[id])
    .filter((symbol) => symbol.kind !== 'builtin')
    .map((symbol) => symbol.name);
  const inner = semantic.scopes.filter((other) => other.parentId === scope.id);
  return (
    <li>
      {scopeName(scope)}: {names.length > 0 ? <code>{names.join(', ')}</code> : 'koi naam nahi'}
      {inner.length > 0 && (
        <ul>
          {inner.map((child) => (
            <ScopeItem key={child.id} scope={child} semantic={semantic} />
          ))}
        </ul>
      )}
    </li>
  );
}
