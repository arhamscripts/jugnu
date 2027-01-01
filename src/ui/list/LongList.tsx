import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { Selection, Trace } from '../../compiler/trace/types';
import { texts, useTexts } from '../language/language';
import { useTrace } from '../trace/traceContext';
import type { PickProps } from './Pick';
import { lastPage, pageWithTraced, pickAfterKey, ROWS_PER_PAGE } from './pages';

export interface DrawnRow<Row> {
  row: Row;
  index: number; // in the whole list
  /** Spread this on the row's element. It highlights the row, and lets the list scroll to it. */
  mark: { 'aria-current'?: 'true' };
  /** Pass this to `Pick`, around the part of the row that the user clicks to trace it. */
  pick: PickProps | null;
}

interface Props<Row> {
  rows: readonly Row[];
  isTraced: (row: Row, trace: Trace) => boolean;
  /** What picking a row traces. Null for a row that cannot be traced, such as a heading. */
  selectionOf: (row: Row) => Selection | null;
  children: (drawn: DrawnRow<Row>[]) => ReactNode;
}

const TEXTS = texts(
  {
    label: 'List ke hisse',
    shown: (from: number, to: number, all: number) => `${from} se ${to} tak, kul ${all}`,
    previous: 'Pichhla hissa',
    next: 'Agla hissa',
  },
  {
    label: 'Parts of the list',
    shown: (from, to, all) => `${from} to ${to} of ${all}`,
    previous: 'Previous part',
    next: 'Next part',
  },
);

/**
 * Draws up to 500 rows at a time, because a page with hundreds of thousands freezes. When
 * something is traced, it goes to the part with the traced row and scrolls to it.
 *
 * For the keyboard, the whole list is one Tab stop. Arrow keys, Home and End move between rows.
 */
export function LongList<Row>({ rows, isTraced, selectionOf, children }: Props<Row>) {
  const t = useTexts(TEXTS);
  const { trace, select } = useTrace();
  const [view, setView] = useState<{ page: number; trace: Trace | null }>({ page: 0, trace: null });
  const [focused, setFocused] = useState<number | null>(null); // the row last reached by keyboard
  const list = useRef<HTMLDivElement>(null);

  // Changing state while rendering means that the wrong part is never on screen, not even briefly.
  if (view.trace !== trace) {
    const page = trace ? pageWithTraced(rows, (row) => isTraced(row, trace), view.page) : view.page;
    setView({ page, trace });
  }
  useEffect(() => {
    if (trace && list.current) scrollToTraced(list.current);
  }, [trace]);

  const last = lastPage(rows.length);
  const page = Math.min(view.page, last);
  const start = page * ROWS_PER_PAGE;
  const visible = rows.slice(start, start + ROWS_PER_PAGE).map((row, offset) => ({
    row,
    index: start + offset,
    isMarked: trace !== null && isTraced(row, trace),
    selection: selectionOf(row),
  }));
  // Tab goes to the row used last, or else to the traced row, or else to the first one.
  const pickable = visible.filter(({ selection }) => selection !== null);
  const tabStop =
    pickable.find(({ index }) => index === focused) ??
    pickable.find(({ isMarked }) => isMarked) ??
    pickable.at(0);
  const drawn = visible.map(({ row, index, isMarked, selection }) => ({
    row,
    index,
    mark: isMarked ? ({ 'aria-current': 'true' } as const) : {},
    pick: selection && {
      tabIndex: index === tabStop?.index ? 0 : -1,
      onClick: () => select(selection),
      onFocus: () => setFocused(index),
    },
  }));

  function goTo(newPage: number) {
    if (newPage < 0 || newPage > last) return;
    setView({ page: newPage, trace });
    list.current?.scrollIntoView({ block: 'nearest' });
  }
  // Not `disabled`: that would throw away the keyboard focus on the first and last part.
  const button = (label: string, newPage: number) => (
    <button
      type="button"
      aria-disabled={newPage < 0 || newPage > last}
      onClick={() => goTo(newPage)}
    >
      {label}
    </button>
  );

  return (
    <div ref={list} className="rows" onKeyDown={moveFocus}>
      {last > 0 && (
        <div className="parts" role="group" aria-label={t.label}>
          {button(t.previous, page - 1)}
          <span role="status">{t.shown(start + 1, start + drawn.length, rows.length)}</span>
          {button(t.next, page + 1)}
        </div>
      )}
      {children(drawn)}
    </div>
  );
}

function moveFocus(event: KeyboardEvent<HTMLElement>): void {
  const picks = [...event.currentTarget.querySelectorAll<HTMLElement>('.pick')];
  const current = picks.findIndex((pick) => pick === event.target);
  if (current === -1) return; // such as one of the buttons for the parts
  const target = pickAfterKey(event.key, current, picks.length);
  if (target === null) return;
  event.preventDefault();
  picks[target].focus();
}

/**
 * Scrolls only the panel. Scrolling the page too would move what the user just clicked. Lists
 * beside each other need a `scroll-box` each, or they would pull the panel to different places.
 */
function scrollToTraced(list: HTMLElement): void {
  const panel = list.closest('.scroll-box, .tab-panel');
  const traced = [...list.querySelectorAll('[aria-current="true"]')];
  if (!panel || traced.length === 0) return;
  const { top, bottom, left, right, height, width } = panel.getBoundingClientRect();
  const isVisible = traced.some((row) => {
    const box = row.getBoundingClientRect();
    return box.top >= top && box.bottom <= bottom;
  });
  const first = traced[0].getBoundingClientRect();
  if (!isVisible) panel.scrollTop += first.top - top - height / 3;
  // Sideways only for a graph. Rows of a list are as wide as the list, so part of them is in view.
  const isBeside = traced.every((row) => {
    const box = row.getBoundingClientRect();
    return box.right <= left || box.left >= right;
  });
  if (isBeside) panel.scrollLeft += first.left - left - width / 3;
}
