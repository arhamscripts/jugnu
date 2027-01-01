import { useMemo } from 'react';
import { allNodes } from '../../compiler/parser/childNodes';
import { formatType } from '../../compiler/semantic/formatType';
import type { Program, SemanticResult } from '../../compiler/shared/types';
import { texts, useTexts } from '../language/language';
import { LongList } from '../list/LongList';
import { Pick } from '../list/Pick';
import './meaning.css';
import { ScopeTree } from './ScopeTree';
import { isInside } from './tracedNames';

interface Props {
  source: string;
  program: Program;
  semantic: SemanticResult;
}

const TEXTS = texts(
  {
    errors: 'Is phase ko errors mile. Problems dekhein.',
    fine: 'Koi ghalti nahi mili.',
    types: 'Types',
    noTypes: 'Is program mein koi expression nahi hai.',
    headings: ['Expression', 'Type'],
    scopes: 'Scopes',
  },
  {
    errors: 'This phase found errors. See Problems.',
    fine: 'No mistakes found.',
    types: 'Types',
    noTypes: 'This program has no expressions.',
    headings: ['Expression', 'Type'],
    scopes: 'Scopes',
  },
);

export function MeaningPanel({ source, program, semantic }: Props) {
  const t = useTexts(TEXTS);
  const typed = useMemo(
    () =>
      allNodes(program).flatMap((node) => {
        const type = semantic.types.get(node.id);
        return type ? [{ node, type }] : [];
      }),
    [program, semantic],
  );
  const hasErrors = semantic.diagnostics.some(({ severity }) => severity === 'error');
  return (
    <div className="meaning">
      <p>{hasErrors ? `✕ ${t.errors}` : `✓ ${t.fine}`}</p>
      <h2>{t.types}</h2>
      {typed.length === 0 ? (
        <p className="note">{t.noTypes}</p>
      ) : (
        <div className="scroll-box">
          <LongList
            rows={typed}
            // For a whole statement, that is every expression in it.
            isTraced={({ node }, trace) => isInside(node.span, trace.span)}
            selectionOf={({ node }) => ({ kind: 'node', id: node.id })}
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
                  {drawn.map(({ row: { node, type }, mark, pick }) => (
                    <tr key={node.id} {...mark}>
                      <td>
                        <Pick pick={pick}>
                          <code>{source.slice(node.span.start, node.span.end)}</code>
                        </Pick>
                      </td>
                      <td>{formatType(type)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </LongList>
        </div>
      )}
      <h2>{t.scopes}</h2>
      <div className="scroll-box">
        <ScopeTree semantic={semantic} />
      </div>
    </div>
  );
}
