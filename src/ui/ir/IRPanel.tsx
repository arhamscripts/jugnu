import { formatBlocks } from '../../compiler/ir/format';
import type { IRProgram, SymbolInfo } from '../../compiler/shared/types';

export function IRPanel({ ir, symbols }: { ir: IRProgram; symbols: SymbolInfo[] }) {
  return ir.functions.map((fn, index) => (
    <section key={index}>
      <h2>{fn.name}</h2>
      {formatBlocks(fn, symbols).map(({ label, lines }, block) => (
        <div key={block} className="block">
          {label !== null && <strong>{label}</strong>}
          <ol>
            {lines.map((line, lineIndex) => (
              <li key={lineIndex}>
                <code>{line}</code>
              </li>
            ))}
          </ol>
        </div>
      ))}
    </section>
  ));
}
