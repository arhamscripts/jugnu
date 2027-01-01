import { formatBytecode, type BytecodeProgram } from '../../compiler/codegen/vm/bytecode';

export function CodePanel({ bytecode }: { bytecode: BytecodeProgram }) {
  return (
    <>
      {bytecode.functions.map(({ name, code, slotNames }) => (
        <section key={name}>
          <h2>{name}</h2>
          <ol className="listing" start={0}>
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
      <p className="note">WebAssembly M3 mein aayega.</p>
    </>
  );
}
