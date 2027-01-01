import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Trace } from '../../compiler/trace/types';
import { texts, useTexts } from '../language/language';
import { useTrace } from '../trace/traceContext';
import { lastPage, pageWithTraced, ROWS_PER_PAGE } from './pages';

export interface DrawnRow<Row> {
  row: Row;
  index: number; // in the whole list
  /** Spread this on the row's element. It highlights the row, and lets the list scroll to it. */
  mark: { 'aria-current'?: 'true' };
}

interface Props<Row> {
  rows: readonly Row[];
  isTraced: (row: Row, trace: Trace) => boolean;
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
 */
export function LongList<Row>({ rows, isTraced, children }: Props<Row>) {
  const t = useTexts(TEXTS);
  const { trace } = useTrace();
  const [view, setView] = useState<{ page: number; trace: Trace | null }>({ page: 0, trace: null });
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
  const drawn = rows.slice(start, start + ROWS_PER_PAGE).map((row, offset) => ({
    row,
    index: start + offset,
    mark: trace && isTraced(row, trace) ? ({ 'aria-current': 'true' } as const) : {},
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
    <div ref={list}>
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

/** Scrolls only the panel. Scrolling the page too would move what the user just clicked. */
function scrollToTraced(list: HTMLElement): void {
  const panel = list.closest('.tab-panel');
  const traced = [...list.querySelectorAll('[aria-current="true"]')];
  if (!panel || traced.length === 0) return;
  const { top, bottom, height } = panel.getBoundingClientRect();
  const isVisible = traced.some((row) => {
    const box = row.getBoundingClientRect();
    return box.top >= top && box.bottom <= bottom;
  });
  if (!isVisible) panel.scrollTop += traced[0].getBoundingClientRect().top - top - height / 3;
}
