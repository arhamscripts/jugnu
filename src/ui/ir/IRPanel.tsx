import { useMemo } from 'react';
import { formatInstr } from '../../compiler/ir/format';
import type { Instr, IRProgram, SymbolInfo, Terminator } from '../../compiler/shared/types';
import { LongList } from '../list/LongList';
import { Pick } from '../list/Pick';
import './ir.css';

type Row =
  | { kind: 'function'; name: string }
  | { kind: 'label'; block: number }
  | { kind: 'instr'; instr: Instr | Terminator };

/** The IR as one flat list. Function names and block labels are rows in between. */
export function IRPanel({ ir, symbols }: { ir: IRProgram; symbols: SymbolInfo[] }) {
  const rows = useMemo(() => irRows(ir), [ir]);
  return (
    <LongList
      rows={rows}
      isTraced={(row, { instrIds }) => row.kind === 'instr' && instrIds.has(row.instr.id)}
      selectionOf={(row) => (row.kind === 'instr' ? { kind: 'instr', id: row.instr.id } : null)}
    >
      {(drawn) => (
        <ul className="ir">
          {drawn.map(({ row, index, mark, pick }) => (
            <li key={index} className={row.kind} {...mark}>
              <Pick pick={pick}>
                <RowText row={row} symbols={symbols} />
              </Pick>
            </li>
          ))}
        </ul>
      )}
    </LongList>
  );
}

function RowText({ row, symbols }: { row: Row; symbols: SymbolInfo[] }) {
  switch (row.kind) {
    case 'function':
      return <strong>{row.name}</strong>;
    case 'label':
      return <strong>B{row.block}:</strong>;
    case 'instr':
      return <code>{formatInstr(row.instr, symbols)}</code>;
  }
}

function irRows(ir: IRProgram): Row[] {
  return ir.functions.flatMap(({ name, blocks }): Row[] => [
    { kind: 'function', name },
    ...blocks.flatMap(({ id, instrs, terminator }): Row[] => [
      // A function with one block needs no label, because nothing jumps to it.
      ...(blocks.length > 1 ? [{ kind: 'label', block: id } as const] : []),
      ...[...instrs, terminator].map((instr) => ({ kind: 'instr', instr }) as const),
    ]),
  ]);
}
