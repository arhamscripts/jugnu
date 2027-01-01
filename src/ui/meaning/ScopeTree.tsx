import { useMemo } from 'react';
import type { Scope, SemanticResult } from '../../compiler/shared/types';
import { texts, useTexts } from '../language/language';
import { LongList } from '../list/LongList';
import { scopeName } from '../symbols/scopeName';
import { useTrace } from '../trace/traceContext';
import { tracedNames } from './tracedNames';

const TEXTS = texts({ empty: 'koi naam nahi' }, { empty: 'no names' });

/**
 * Shows which scope is inside which, and the names each one holds. It marks the scopes of the
 * traced names. To trace a name, the user picks it in Symbols.
 */
export function ScopeTree({ semantic }: { semantic: SemanticResult }) {
  const t = useTexts(TEXTS);
  const { trace } = useTrace();
  const rows = useMemo(() => scopeRows(semantic.scopes), [semantic]);
  const traced = useMemo(() => tracedNames(semantic, trace), [semantic, trace]);
  return (
    <LongList
      rows={rows}
      isTraced={({ scope }) => scope.symbolIds.some((id) => traced.has(id))}
      selectionOf={() => null}
    >
      {(drawn) => (
        <ul className="scope-tree">
          {drawn.map(({ row: { scope, level }, mark }) => {
            const names = scope.symbolIds
              .map((id) => semantic.symbols[id])
              .filter(({ kind }) => kind !== 'builtin')
              .map(({ name }) => name);
            return (
              <li key={scope.id} style={{ paddingInlineStart: `${level * 1.25}rem` }} {...mark}>
                {scopeName(scope)}:{' '}
                {names.length > 0 ? <code>{names.join(', ')}</code> : t.empty}
              </li>
            );
          })}
        </ul>
      )}
    </LongList>
  );
}

/** Every scope with its depth, each one right before the scopes inside it. */
function scopeRows(scopes: readonly Scope[]): { scope: Scope; level: number }[] {
  const inner = new Map<number | null, Scope[]>();
  for (const scope of scopes) {
    const siblings = inner.get(scope.parentId);
    if (siblings) siblings.push(scope);
    else inner.set(scope.parentId, [scope]);
  }
  const rowsIn = (parentId: number | null, level: number): { scope: Scope; level: number }[] =>
    (inner.get(parentId) ?? []).flatMap((scope) => [
      { scope, level },
      ...rowsIn(scope.id, level + 1),
    ]);
  return rowsIn(null, 0);
}
