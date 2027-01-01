import { useMemo, useState, type KeyboardEvent } from 'react';
import type { NodeId, Program } from '../../compiler/shared/types';
import type { Trace } from '../../compiler/trace/types';
import { texts, useTexts } from '../language/language';
import { LongList, type DrawnRow } from '../list/LongList';
import { useTrace } from '../trace/traceContext';
import { usePanelViews } from '../view/panelViews';
import { ZoomBox } from '../zoom/ZoomBox';
import './tree.css';
import { nodeDetail, openedTo, treeRows, type TreeRow } from './treeRows';

const TEXTS = texts({ label: 'Code ka darakht' }, { label: 'Syntax tree' });

interface View {
  program: Program;
  trace: Trace | null;
  closed: ReadonlySet<NodeId>;
}

/**
 * The syntax tree. Every node can be closed, and tracing something opens the nodes around it.
 * It follows the usual keyboard pattern for trees: right opens, left closes or goes to the
 * parent. LongList adds up, down, Home and End.
 */
export function TreePanel({ program }: { program: Program }) {
  const t = useTexts(TEXTS);
  const { trace } = useTrace();
  const { views, change } = usePanelViews();
  const [view, setView] = useState<View>({ program, trace: null, closed: new Set() });

  if (view.program !== program || view.trace !== trace) {
    // Node ids mean something else in another program, so nothing stays closed there.
    const closed: ReadonlySet<NodeId> = view.program === program ? view.closed : new Set();
    setView({ program, trace, closed: trace ? openedTo(program, closed, trace.node) : closed });
  }
  const rows = useMemo(() => treeRows(program, view.closed), [program, view.closed]);

  function setOpen(id: NodeId, isOpen: boolean) {
    const closed = new Set(view.closed);
    if (isOpen) closed.delete(id);
    else closed.add(id);
    setView({ ...view, closed });
  }

  return (
    <ZoomBox label={t.label} zoom={views.treeZoom} onZoom={(treeZoom) => change({ treeZoom })}>
      <LongList
        rows={rows}
        isTraced={({ node }, { node: traced }) => node.id === traced}
        selectionOf={({ node }) => ({ kind: 'node', id: node.id })}
      >
        {(drawn) => (
          <ul className="syntax-tree" role="tree" aria-label={t.label}>
            {drawn.map((item) => (
              <TreeItem key={item.row.node.id} item={item} setOpen={setOpen} />
            ))}
          </ul>
        )}
      </LongList>
    </ZoomBox>
  );
}

interface ItemProps {
  item: DrawnRow<TreeRow>;
  setOpen: (id: NodeId, isOpen: boolean) => void;
}

function TreeItem({ item: { row, mark, pick }, setOpen }: ItemProps) {
  const { node, level, isOpen } = row;
  const detail = nodeDetail(node);

  function handleKey(event: KeyboardEvent<HTMLElement>) {
    switch (event.key) {
      case 'ArrowRight':
        if (isOpen === false) setOpen(node.id, true);
        else if (isOpen) focusChild(event.currentTarget);
        break;
      case 'ArrowLeft':
        if (isOpen) setOpen(node.id, false);
        else focusParent(event.currentTarget, level);
        break;
      case 'Enter':
      case ' ':
        pick?.onClick();
        break;
      default:
        return; // LongList handles the other keys
    }
    event.preventDefault();
  }

  return (
    // The item itself takes the focus and not a button in it, as screen readers expect of a tree.
    <li
      role="treeitem"
      className="pick"
      style={{ paddingInlineStart: `${level * 1.25}rem` }}
      aria-level={level}
      aria-expanded={isOpen ?? undefined}
      onKeyDown={handleKey}
      {...mark}
      {...pick}
    >
      {isOpen !== null && (
        <span
          className="toggle"
          aria-hidden="true"
          onClick={(event) => {
            event.stopPropagation(); // opening a node is not the same as tracing it
            setOpen(node.id, !isOpen);
          }}
        />
      )}
      {node.kind} {detail !== null && <code>{detail}</code>}
    </li>
  );
}

/** An open node's first child is always the next row, unless that is in the next part. */
function focusChild(item: HTMLElement): void {
  if (item.nextElementSibling instanceof HTMLElement) item.nextElementSibling.focus();
}

function focusParent(item: HTMLElement, level: number): void {
  let previous = item.previousElementSibling;
  while (previous && Number(previous.getAttribute('aria-level')) >= level) {
    previous = previous.previousElementSibling;
  }
  if (previous instanceof HTMLElement) previous.focus();
}
