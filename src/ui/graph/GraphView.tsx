import { useState } from 'react';
import type { IRFunction, IRProgram, SymbolInfo } from '../../compiler/shared/types';
import type { Trace } from '../../compiler/trace/types';
import { texts, useTexts } from '../language/language';
import { ROWS_PER_PAGE } from '../list/pages';
import { useTrace } from '../trace/traceContext';
import { usePanelViews } from '../view/panelViews';
import { ZoomBox } from '../zoom/ZoomBox';
import { FlowGraph } from './FlowGraph';

const TEXTS = texts(
  {
    fn: 'Function',
    graph: 'Control flow graph',
    tooBig: (rows: number) =>
      `Ye function graph ke liye bohat bara hai: ${rows} lines, jab ke hadd ${ROWS_PER_PAGE} hai. List mein dekhein.`,
  },
  {
    fn: 'Function',
    graph: 'Control flow graph',
    tooBig: (rows) =>
      `This function is too big for a graph: ${rows} lines, and the limit is ${ROWS_PER_PAGE}. See the list.`,
  },
);

interface Props {
  ir: IRProgram;
  symbols: readonly SymbolInfo[];
}

/** The control flow graph of one function at a time. Tracing something shows its function. */
export function GraphView({ ir, symbols }: Props) {
  const t = useTexts(TEXTS);
  const { trace } = useTrace();
  const { views, change } = usePanelViews();
  const [view, setView] = useState<{ ir: IRProgram; trace: Trace | null; index: number }>({
    ir,
    trace: null,
    index: 0,
  });

  if (view.ir !== ir || view.trace !== trace) {
    const index = view.ir === ir ? view.index : 0;
    setView({ ir, trace, index: trace ? functionWithTraced(ir, trace, index) : index });
  }
  // The index can be too high for the moment before the new view is used.
  const fn = ir.functions.at(view.index) ?? ir.functions[0];
  const size = rowCount(fn);

  return (
    <>
      <label className="choice">
        {t.fn}
        <select
          value={view.index}
          onChange={(event) => setView({ ...view, index: Number(event.target.value) })}
        >
          {ir.functions.map(({ name }, index) => (
            <option key={index} value={index}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {size > ROWS_PER_PAGE ? (
        <p className="note">{t.tooBig(size)}</p>
      ) : (
        <ZoomBox
          label={t.graph}
          zoom={views.graphZoom}
          onZoom={(graphZoom) => change({ graphZoom })}
        >
          <FlowGraph fn={fn} symbols={symbols} />
        </ZoomBox>
      )}
    </>
  );
}

function rowCount({ blocks }: IRFunction): number {
  return blocks.reduce((sum, { instrs }) => sum + instrs.length + 1, 0);
}

/** Stays at the function that is shown if the traced item is also in there. */
function functionWithTraced(ir: IRProgram, { instrIds }: Trace, shown: number): number {
  const has = ({ blocks }: IRFunction) =>
    blocks.some(({ instrs, terminator }) =>
      [...instrs, terminator].some(({ id }) => instrIds.has(id)),
    );
  if (has(ir.functions[shown])) return shown;
  const found = ir.functions.findIndex(has);
  return found === -1 ? shown : found;
}
