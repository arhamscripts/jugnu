import {
  formatBytecode,
  type BytecodeFunction,
  type BytecodeInstr,
  type BytecodeProgram,
} from '../../compiler/codegen/vm/bytecode';
import type { WatLine } from '../../compiler/codegen/wasm/formatModule';
import type { Selection, Trace } from '../../compiler/trace/types';
import { texts, useTexts } from '../language/language';
import { LongList, type DrawnRow } from '../list/LongList';
import { Pick } from '../list/Pick';
import { VM_ONLY } from '../vmOnly';
import './code.css';

interface Props {
  bytecode: BytecodeProgram;
  wat: WatLine[] | null; // null if the program is too big for WebAssembly
}

interface BytecodeRow {
  fn: BytecodeFunction;
  position: number; // where jumps find it
  instr: BytecodeInstr;
}

const TEXTS = texts(
  { bytecode: 'VM ka bytecode', wat: 'WebAssembly (WAT)', slots: 'Slots mein:' },
  { bytecode: 'VM bytecode', wat: 'WebAssembly (WAT)', slots: 'In the slots:' },
);

export function CodePanel({ bytecode, wat }: Props) {
  const t = useTexts(TEXTS);
  const vmOnly = useTexts(VM_ONLY);
  return (
    <div className="side-by-side">
      <section aria-label={t.bytecode}>
        <h2>{t.bytecode}</h2>
        <div className="scroll-box">
          <BytecodeList program={bytecode} />
        </div>
      </section>
      <section aria-label={t.wat}>
        <h2>{t.wat}</h2>
        {wat ? (
          <div className="scroll-box">
            <WatList lines={wat} />
          </div>
        ) : (
          <p>{vmOnly}</p>
        )}
      </section>
    </div>
  );
}

function BytecodeList({ program }: { program: BytecodeProgram }) {
  const t = useTexts(TEXTS);
  const rows = program.functions.flatMap((fn) =>
    fn.code.map((instr, position): BytecodeRow => ({ fn, position, instr })),
  );
  return (
    <LongList
      rows={rows}
      isTraced={({ instr }, trace) => trace.instrIds.has(instr.id)}
      selectionOf={({ instr }) => ({ kind: 'instr', id: instr.id })}
    >
      {(drawn) =>
        // The heading comes with each group and is not a row, so it is also there when a part of
        // a long list starts in the middle of a function.
        byFunction(drawn).map(({ fn, drawnRows }) => (
          <section key={program.functions.indexOf(fn)} className="bytecode">
            <h3>{fn.name}</h3>
            <ol start={drawnRows[0].row.position}>
              {drawnRows.map(({ row: { position, instr }, mark, pick }) => (
                <li key={position} {...mark}>
                  <Pick pick={pick}>
                    <code>{formatBytecode(instr)}</code>
                  </Pick>
                </li>
              ))}
            </ol>
            {fn.slotNames.length > 0 && drawnRows.at(-1)?.row.position === fn.code.length - 1 && (
              <p>
                {t.slots} {fn.slotNames.map((name, slot) => `${slot} = ${name}`).join(', ')}
              </p>
            )}
          </section>
        ))
      }
    </LongList>
  );
}

interface Group {
  fn: BytecodeFunction;
  drawnRows: DrawnRow<BytecodeRow>[];
}

function byFunction(drawn: DrawnRow<BytecodeRow>[]): Group[] {
  const groups: Group[] = [];
  for (const drawnRow of drawn) {
    const { fn } = drawnRow.row;
    const group = groups.at(-1);
    if (group?.fn === fn) group.drawnRows.push(drawnRow);
    else groups.push({ fn, drawnRows: [drawnRow] });
  }
  return groups;
}

const isTracedLine = ({ id }: WatLine, trace: Trace) => id !== null && trace.instrIds.has(id);
// Declarations and helper functions come from no instruction, so there is nothing to trace.
const selectionOfLine = ({ id }: WatLine): Selection | null =>
  id === null ? null : { kind: 'instr', id };

function WatList({ lines }: { lines: WatLine[] }) {
  return (
    <LongList rows={lines} isTraced={isTracedLine} selectionOf={selectionOfLine}>
      {(drawn) => (
        <ul className="wat">
          {drawn.map(({ row: { text }, index, mark, pick }) => (
            <li key={index} {...mark}>
              <Pick pick={pick}>
                <code>{text}</code>
              </Pick>
            </li>
          ))}
        </ul>
      )}
    </LongList>
  );
}
