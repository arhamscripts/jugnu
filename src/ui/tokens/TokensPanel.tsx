import type { Token } from '../../compiler/shared/types';
import type { Trace } from '../../compiler/trace/types';
import { texts, useTexts } from '../language/language';
import { LongList } from '../list/LongList';

const TEXTS = texts(
  { headings: ['Likha hua', 'Asal keyword', 'Kind', 'Line', 'Column'], end: '(program ka end)' },
  { headings: ['As typed', 'Real keyword', 'Kind', 'Line', 'Column'], end: '(end of the program)' },
);

const isTraced = ({ id }: Token, trace: Trace) => trace.firstToken <= id && id <= trace.lastToken;

export function TokensPanel({ tokens }: { tokens: Token[] }) {
  const t = useTexts(TEXTS);
  return (
    <LongList rows={tokens} isTraced={isTraced}>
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
            {drawn.map(({ row: { id, lexeme, canonical, kind, span }, mark }) => (
              <tr key={id} {...mark}>
                <td>{kind === 'eof' ? t.end : <code>{lexeme}</code>}</td>
                <td>{canonical ? <code>{canonical}</code> : '–'}</td>
                <td>{kind}</td>
                <td>{span.line}</td>
                <td>{span.column}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </LongList>
  );
}
