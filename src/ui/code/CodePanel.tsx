import { formatBytecode, type BytecodeProgram } from '../../compiler/codegen/vm/bytecode';
import type { WatLine } from '../../compiler/codegen/wasm/formatModule';

interface Props {
  bytecode: BytecodeProgram;
  wat: WatLine[];
}

export function CodePanel({ bytecode, wat }: Props) {
  return (
    <div className="side-by-side">
      <section>
        <h2>VM bytecode</h2>
        {bytecode.functions.map(({ name, code, slotNames }) => (
          <section key={name}>
            <h3>{name}</h3>
            <ol start={0}>
              {code.map((instr, index) => (
                <li key={index}>
                  <code>{formatBytecode(instr)}</code>
                </li>
              ))}
            </ol>
            {slotNames.length > 0 && (
              <p>Slots: {slotNames.map((slotName, slot) => `${slot} = ${slotName}`).join(', ')}</p>
            )}
          </section>
        ))}
      </section>
      <section>
        <h2>WebAssembly (WAT)</h2>
        <pre>
          <code>{wat.map(({ text }) => text).join('\n')}</code>
        </pre>
      </section>
    </div>
  );
}
