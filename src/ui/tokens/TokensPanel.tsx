import type { Token } from '../../compiler/shared/types';
import type { Trace } from '../../compiler/trace/types';
import { texts, useTexts } from '../language/language';
import { LongList } from '../list/LongList';
import { Pick } from '../list/Pick';

const TEXTS = texts(
  { headings: ['Likha hua', 'Asal keyword', 'Kind', 'Line', 'Column'], end: '(program ka end)' },
  { headings: ['As typed', 'Real keyword', 'Kind', 'Line', 'Column'], end: '(end of the program)' },
);

const isTraced = ({ id }: Token, trace: Trace) => trace.firstToken <= id && id <= trace.lastToken;

export function TokensPanel({ tokens }: { tokens: Token[] }) {
  const t = useTexts(TEXTS);
  return (
    <LongList
      rows={tokens}
      isTraced={isTraced}
      // The end of the program is not part of any item, so there is nothing to trace.
      selectionOf={({ id, kind }) => (kind === 'eof' ? null : { kind: 'token', id })}
    >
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
            {drawn.map(({ row: { id, lexeme, canonical, kind, span }, mark, pick }) => (
              <tr key={id} {...mark}>
                <td>
                  <Pick pick={pick}>{kind === 'eof' ? t.end : <code>{lexeme}</code>}</Pick>
                </td>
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
