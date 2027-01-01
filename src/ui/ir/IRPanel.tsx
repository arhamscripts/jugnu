import { formatFunction } from '../../compiler/ir/format';
import type { IRProgram, SymbolInfo } from '../../compiler/shared/types';

export function IRPanel({ ir, symbols }: { ir: IRProgram; symbols: SymbolInfo[] }) {
  return ir.functions.map((fn) => (
    <section key={fn.name}>
      <h2>{fn.name}</h2>
      <ol className="listing">
        {formatFunction(fn, symbols).map((line, index) => (
          <li key={index}>
            <code>{line}</code>
          </li>
        ))}
      </ol>
    </section>
  ));
}
