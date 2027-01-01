import { allNodes } from '../../compiler/parser/childNodes';
import { formatType } from '../../compiler/semantic/formatType';
import type { Program, SemanticResult } from '../../compiler/shared/types';

interface Props {
  source: string;
  program: Program;
  semantic: SemanticResult;
}

export function MeaningPanel({ source, program, semantic }: Props) {
  const typed = allNodes(program).flatMap((node) => {
    const type = semantic.types.get(node.id);
    return type ? [{ node, type }] : [];
  });
  return (
    <>
      <p>✓ Koi ghalti nahi mili.</p>
      <h2>Types</h2>
      {typed.length === 0 ? (
        <p className="note">Is program mein koi expression nahi hai.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th scope="col">Expression</th>
              <th scope="col">Type</th>
            </tr>
          </thead>
          <tbody>
            {typed.map(({ node, type }) => (
              <tr key={node.id}>
                <td>
                  <code>{source.slice(node.span.start, node.span.end)}</code>
                </td>
                <td>{formatType(type)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <h2>Scopes</h2>
      <ul>
        {semantic.scopes.map(({ id, kind, symbolIds }) => (
          <li key={id}>
            {kind}: {symbolIds.length} naam
          </li>
        ))}
      </ul>
    </>
  );
}
