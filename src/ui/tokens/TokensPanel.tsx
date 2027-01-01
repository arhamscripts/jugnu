import type { Token } from '../../compiler/shared/types';

export function TokensPanel({ tokens }: { tokens: Token[] }) {
  return (
    <table>
      <thead>
        <tr>
          <th scope="col">Likha hua</th>
          <th scope="col">Asal keyword</th>
          <th scope="col">Kind</th>
          <th scope="col">Line</th>
          <th scope="col">Column</th>
        </tr>
      </thead>
      <tbody>
        {tokens.map(({ id, lexeme, canonical, kind, span }) => (
          <tr key={id}>
            <td>{kind === 'eof' ? '(program ka end)' : <code>{lexeme}</code>}</td>
            <td>{canonical ? <code>{canonical}</code> : '–'}</td>
            <td>{kind}</td>
            <td>{span.line}</td>
            <td>{span.column}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
