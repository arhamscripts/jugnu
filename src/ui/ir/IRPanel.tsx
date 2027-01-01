import { formatFunction } from '../../compiler/ir/format';
import type { IRProgram } from '../../compiler/shared/types';

export function IRPanel({ ir }: { ir: IRProgram }) {
  return ir.functions.map((fn) => (
    <section key={fn.name}>
      <h2>{fn.name}</h2>
      <ol className="listing">
        {formatFunction(fn).map((line, index) => (
          <li key={index}>
            <code>{line}</code>
          </li>
        ))}
      </ol>
    </section>
  ));
}
