import type { OptimizeResult } from '../../compiler/optimizer/optimize';
import type { IRProgram, SymbolInfo } from '../../compiler/shared/types';
import { IRPanel } from '../ir/IRPanel';

interface Props {
  before: IRProgram;
  result: OptimizeResult;
  symbols: SymbolInfo[];
}

export function OptimizePanel({ before, result, symbols }: Props) {
  return (
    <>
      <div className="side-by-side">
        <section>
          <h2>Pehle ({result.countBefore} instructions)</h2>
          <IRPanel ir={before} symbols={symbols} />
        </section>
        <section>
          <h2>Baad mein ({result.countAfter} instructions)</h2>
          <IRPanel ir={result.ir} symbols={symbols} />
        </section>
      </div>
      <h2>Tabdeeliyan</h2>
      {result.steps.length === 0 ? (
        <p className="note">Kuch badalne ki zaroorat nahi thi.</p>
      ) : (
        <ul>
          {result.steps.map(({ round, functionName, pass, before: old, after }, index) => (
            <li key={index}>
              Round {round}, {functionName}, {pass}: <code>{old}</code> → {after === null ? 'hata diya' : <code>{after}</code>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
