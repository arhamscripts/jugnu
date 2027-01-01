import { formatRemoval } from '../../compiler/diagnostics/catalog';
import type { OptimizeResult } from '../../compiler/optimizer/optimize';
import type { IRProgram, OptimizationStep, SymbolInfo } from '../../compiler/shared/types';
import { IRPanel } from '../ir/IRPanel';
import { texts, useLanguage, useTexts } from '../language/language';
import { LongList } from '../list/LongList';
import { Pick } from '../list/Pick';
import { useTrace } from '../trace/traceContext';
import './optimize.css';

interface Props {
  before: IRProgram;
  result: OptimizeResult;
  symbols: SymbolInfo[];
}

const TEXTS = texts(
  {
    before: (count: number) => `Pehle (${count} instructions)`,
    after: (count: number) => `Baad mein (${count} instructions)`,
    changes: 'Tabdeeliyan',
    none: 'Kuch badalne ki zaroorat nahi thi.',
    removed: 'hata diya',
  },
  {
    before: (count) => `Before (${count} instructions)`,
    after: (count) => `After (${count} instructions)`,
    changes: 'Changes',
    none: 'There was nothing to improve.',
    removed: 'removed',
  },
);

export function OptimizePanel({ before, result, symbols }: Props) {
  const t = useTexts(TEXTS);
  return (
    <>
      <div className="side-by-side">
        <section>
          <h2>{t.before(result.countBefore)}</h2>
          <div className="scroll-box">
            <IRPanel ir={before} symbols={symbols} />
          </div>
        </section>
        <section>
          <h2>{t.after(result.countAfter)}</h2>
          <div className="scroll-box">
            <IRPanel ir={result.ir} symbols={symbols} />
          </div>
        </section>
      </div>
      <h2>{t.changes}</h2>
      {result.steps.length === 0 ? (
        <p className="note">{t.none}</p>
      ) : (
        <div className="scroll-box">
          <Changes steps={result.steps} />
        </div>
      )}
    </>
  );
}

/** Every change in order. A traced change that removed something also says why. */
function Changes({ steps }: { steps: OptimizationStep[] }) {
  const t = useTexts(TEXTS);
  const language = useLanguage();
  const { trace } = useTrace();
  return (
    <LongList
      rows={steps}
      isTraced={({ instrIds }, traced) => instrIds.some((id) => traced.instrIds.has(id))}
      selectionOf={({ instrIds }) => ({ kind: 'instr', id: instrIds[0] })}
    >
      {(drawn) => (
        <ul className="changes">
          {drawn.map(({ row: step, index, mark, pick }) => {
            const removal =
              step.after === null &&
              trace?.removed.find(({ instrId }) => step.instrIds.includes(instrId));
            return (
              <li key={index} {...mark}>
                <Pick pick={pick}>
                  Round {step.round}, {step.functionName}, {step.pass}: <code>{step.before}</code> →{' '}
                  {step.after === null ? t.removed : <code>{step.after}</code>}
                </Pick>
                {removal && <p className="reason">{formatRemoval(removal, language)}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </LongList>
  );
}
