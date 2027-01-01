import type { OptimizeResult } from '../../compiler/optimizer/optimize';
import type { IRProgram } from '../../compiler/shared/types';
import { IRPanel } from '../ir/IRPanel';

export function OptimizePanel({ before, result }: { before: IRProgram; result: OptimizeResult }) {
  return (
    <>
      <div className="side-by-side">
        <section>
          <h2>Pehle ({result.countBefore} instructions)</h2>
          <IRPanel ir={before} />
        </section>
        <section>
          <h2>Baad mein ({result.countAfter} instructions)</h2>
          <IRPanel ir={result.ir} />
        </section>
      </div>
      <h2>Tabdeeliyan</h2>
      {result.steps.length === 0 ? (
        <p className="note">Kuch badalne ki zaroorat nahi thi.</p>
      ) : (
        <ul>
          {result.steps.map(({ pass, before: old, after }, index) => (
            <li key={index}>
              {pass}: <code>{old}</code> → {after === null ? 'hata diya' : <code>{after}</code>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
