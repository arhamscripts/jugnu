import { formatType } from '../../compiler/semantic/formatType';
import type { SemanticResult, SymbolInfo } from '../../compiler/shared/types';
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

export function SymbolsPanel({ semantic, missing }: Props) {
  if (!semantic) return <p className="note">{missing}</p>;
  const { symbols, scopes } = semantic;
  // The user's own names come first. Sorting keeps the order within each group.
  const rows = [...symbols].sort((a, b) => Number(isBuiltin(a)) - Number(isBuiltin(b)));
  return (
    <table>
      <thead>
        <tr>
          <th scope="col">Naam</th>
          <th scope="col">Kind</th>
          <th scope="col">Type</th>
          <th scope="col">Scope</th>
          <th scope="col">Line</th>
          <th scope="col">Istemal</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((symbol) => (
          <tr key={symbol.id}>
            <td>
              <code>{symbol.name}</code>
            </td>
            <td>{symbol.kind}</td>
            <td>
              <code>{symbolType(symbol)}</code>
            </td>
            <td>{scopeName(scopes[symbol.scopeId])}</td>
            <td>{symbol.declaredAt?.line ?? '–'}</td>
            <td>{symbol.references.length} dafa</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const isBuiltin = ({ kind }: SymbolInfo) => kind === 'builtin';

function symbolType({ name, kind, type, paramTypes }: SymbolInfo): string {
  if (kind === 'builtin') return builtinTypes.get(name) ?? '';
  const result = formatType(type);
  return paramTypes ? `(${paramTypes.map(formatType).join(', ')}) → ${result}` : result;
}
