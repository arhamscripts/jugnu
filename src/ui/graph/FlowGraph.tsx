import { useMemo } from 'react';
import { formatInstr } from '../../compiler/ir/format';
import type { Instr, IRFunction, SymbolInfo, Terminator } from '../../compiler/shared/types';
import { texts, useTexts } from '../language/language';
import { LongList } from '../list/LongList';
import { Pick } from '../list/Pick';
import './graph.css';
import { layoutGraph, type Edge, type EdgeKind } from './layout';

const TEXTS = texts<Record<Exclude<EdgeKind, 'always'>, string>>(
  { true: 'sahi', false: 'galat' },
  { true: 'true', false: 'false' },
);

// The layout must know every size before anything is drawn. graph.css uses the same numbers.
const CHARACTER = 8; // a little more than any common monospace font needs at 13px
const LINE = 22;
const PADDING = 10;
const LONGEST_LINE = 44; // in characters; a longer line is cut and shown whole on hover

interface Row {
  block: number;
  instr: Instr | Terminator;
}

interface Props {
  fn: IRFunction;
  symbols: readonly SymbolInfo[];
}

/** One function as boxes of instructions that always run together, and the jumps between them. */
export function FlowGraph({ fn, symbols }: Props) {
  const t = useTexts(TEXTS);
  const { rows, lines, layout } = useMemo(() => {
    const allRows = fn.blocks.flatMap(({ id, instrs, terminator }): Row[] =>
      [...instrs, terminator].map((instr) => ({ block: id, instr })),
    );
    const text = new Map(allRows.map(({ instr }) => [instr, formatInstr(instr, symbols)]));
    const lengths = new Map(
      fn.blocks.map(({ id, instrs, terminator }) => [
        id,
        [...instrs, terminator].map((instr) => text.get(instr)?.length ?? 0),
      ]),
    );
    return {
      rows: allRows,
      lines: text,
      layout: layoutGraph(fn, (id) => {
        const block = lengths.get(id) ?? [];
        return {
          width: Math.min(Math.max(8, ...block), LONGEST_LINE) * CHARACTER + 2 * PADDING,
          height: (block.length + 1) * LINE + PADDING, // one more line for the name
        };
      }),
    };
  }, [fn, symbols]);

  return (
    <LongList
      rows={rows}
      isTraced={({ instr }, { instrIds }) => instrIds.has(instr.id)}
      selectionOf={({ instr }) => ({ kind: 'instr', id: instr.id })}
    >
      {(drawn) => (
        <div className="flow-graph" style={{ width: layout.width, height: layout.height }}>
          {/* Hidden from screen readers: the last line of every box says where it jumps to. */}
          <svg width={layout.width} height={layout.height} aria-hidden="true">
            {layout.edges.map((edge, index) => (
              <EdgeLine key={index} edge={edge} label={edge.kind === 'always' ? null : t[edge.kind]} />
            ))}
          </svg>
          {layout.boxes.map(({ id, x, y, width, height }) => (
            <section key={id} style={{ left: x, top: y, width, height }} aria-label={`B${id}`}>
              <strong>B{id}</strong>
              <ul>
                {drawn
                  .filter(({ row }) => row.block === id)
                  .map(({ row: { instr }, index, mark, pick }) => (
                    <li key={index} title={lines.get(instr)} {...mark}>
                      <Pick pick={pick}>
                        <code>{lines.get(instr)}</code>
                      </Pick>
                    </li>
                  ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </LongList>
  );
}

function EdgeLine({ edge: { points, kind, isBack }, label }: { edge: Edge; label: string | null }) {
  const [start, bend] = points;
  const end = points[points.length - 1];
  const turn = points[2] ?? end;
  const goesRight = isBack || turn.x > start.x || (turn.x === start.x && kind === 'false');
  return (
    <g className={isBack ? 'back' : undefined}>
      <polyline points={points.map(({ x, y }) => `${x},${y}`).join(' ')} />
      <path d={`M${end.x} ${end.y}l-5 -9h10z`} />
      {label !== null && (
        <text
          x={bend.x + (goesRight ? 7 : -7)}
          y={start.y + 13}
          textAnchor={goesRight ? 'start' : 'end'}
        >
          {label}
        </text>
      )}
    </g>
  );
}
