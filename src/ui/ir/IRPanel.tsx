import { useMemo } from 'react';
import { formatInstr } from '../../compiler/ir/format';
import type { Instr, IRProgram, SymbolInfo, Terminator } from '../../compiler/shared/types';
import { GraphView } from '../graph/GraphView';
import { texts, useTexts } from '../language/language';
import { LongList } from '../list/LongList';
import { Pick } from '../list/Pick';
import { usePanelViews, type PanelViews } from '../view/panelViews';
import './ir.css';

type Row =
  | { kind: 'function'; name: string }
  | { kind: 'label'; block: number }
  | { kind: 'instr'; instr: Instr | Terminator };

const TEXTS = texts<{ show: string; views: Record<PanelViews['ir'], string> }>(
  { show: 'Kaise dekhna hai?', views: { list: 'List', graph: 'Control flow graph' } },
  { show: 'Show as', views: { list: 'List', graph: 'Control flow graph' } },
);

interface Props {
  ir: IRProgram;
  symbols: SymbolInfo[];
}

/** The IR in two ways: every line in order, or the blocks of a function and the jumps between. */
export function IRPanel({ ir, symbols }: Props) {
  const t = useTexts(TEXTS);
  const { views, change } = usePanelViews();
  return (
    <>
      <fieldset className="ir-view">
        <legend>{t.show}</legend>
        {(['list', 'graph'] as const).map((view) => (
          <label key={view}>
            <input
              type="radio"
              name="ir-view"
              checked={views.ir === view}
              onChange={() => change({ ir: view })}
            />
            {t.views[view]}
          </label>
        ))}
      </fieldset>
      {views.ir === 'list' ? (
        <IRList ir={ir} symbols={symbols} />
      ) : (
        <GraphView ir={ir} symbols={symbols} />
      )}
    </>
  );
}

/** The IR as one flat list. Function names and block labels are rows in between. */
export function IRList({ ir, symbols }: Props) {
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
