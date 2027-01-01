import { useMemo } from 'react';
import { formatType } from '../../compiler/semantic/formatType';
import type { SemanticResult, SymbolInfo } from '../../compiler/shared/types';
import type { Selection } from '../../compiler/trace/types';
import { texts, useTexts } from '../language/language';
import { LongList } from '../list/LongList';
import { Pick } from '../list/Pick';
import { tracedNames } from '../meaning/tracedNames';
import { useTrace } from '../trace/traceContext';
import { scopeName } from './scopeName';

interface Props {
  semantic: SemanticResult | null;
  missing: string; // what to say when semantic analysis has not run
}

// Built-ins accept several types, which a SymbolInfo cannot express (SPEC section 7.2).
const builtinTypes: ReadonlyMap<string, string> = new Map([
  ['kitne', '(T[]) → number'],
  ['bharo', '(number, T) → T[]'],
]);

const TEXTS = texts(
  {
    headings: ['Naam', 'Kind', 'Type', 'Scope', 'Line', 'Istemal'],
    uses: (count: number) => `${count} dafa`,
  },
  {
    headings: ['Name', 'Kind', 'Type', 'Scope', 'Line', 'Used'],
    uses: (count) => (count === 1 ? '1 time' : `${count} times`),
  },
);

export function SymbolsPanel({ semantic, missing }: Props) {
  return semantic ? <SymbolTable semantic={semantic} /> : <p className="note">{missing}</p>;
}

function SymbolTable({ semantic }: { semantic: SemanticResult }) {
  const t = useTexts(TEXTS);
  const { trace } = useTrace();
  const traced = useMemo(() => tracedNames(semantic, trace), [semantic, trace]);
  const { symbols, scopes } = semantic;
  // The user's own names come first. Sorting keeps the order within each group.
  const rows = useMemo(
    () => [...symbols].sort((a, b) => Number(isBuiltin(a)) - Number(isBuiltin(b))),
    [symbols],
  );
  return (
    <LongList rows={rows} isTraced={({ id }) => traced.has(id)} selectionOf={selectionOf}>
      {(drawn) => (
        <table>
          <thead>
            <tr>
              {t.headings.map((heading) => (
                <th key={heading} scope="col">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {drawn.map(({ row: symbol, mark, pick }) => (
              <tr key={symbol.id} {...mark}>
                <td>
                  <Pick pick={pick}>
                    <code>{symbol.name}</code>
                  </Pick>
                </td>
                <td>{symbol.kind}</td>
                <td>
                  <code>{symbolType(symbol)}</code>
                </td>
                <td>{scopeName(scopes[symbol.scopeId])}</td>
                <td>{symbol.declaredAt?.line ?? '–'}</td>
                <td>{t.uses(symbol.references.length)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </LongList>
  );
}

/** Where a name is declared. A built-in is declared nowhere, so its first use stands in. */
function selectionOf({ declaredAt, references }: SymbolInfo): Selection | null {
  const span = declaredAt ?? references.at(0);
  return span ? { kind: 'source', offset: span.start } : null;
}

const isBuiltin = ({ kind }: SymbolInfo) => kind === 'builtin';

function symbolType({ name, kind, type, paramTypes }: SymbolInfo): string {
  if (kind === 'builtin') return builtinTypes.get(name) ?? '';
  const result = formatType(type);
  return paramTypes ? `(${paramTypes.map(formatType).join(', ')}) → ${result}` : result;
}
