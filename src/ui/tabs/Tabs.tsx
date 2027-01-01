import { useId, type KeyboardEvent, type ReactNode } from 'react';
import { texts, useTexts } from '../language/language';
import type { PhaseStatus } from '../phases/phaseStatus';

export interface Tab<Id extends string> {
  id: Id;
  label: string;
  status?: PhaseStatus;
  content: ReactNode;
}

interface Props<Id extends string> {
  label: string;
  tabs: Tab<Id>[];
  selected: Id;
  onSelect: (id: Id) => void;
}

// A symbol and a word, so the status never depends on colour alone.
const STATUS_ICONS: Record<PhaseStatus, string> = { waiting: '○', done: '✓', error: '✕' };
const STATUS_WORDS = texts<Record<PhaseStatus, string>>(
  { waiting: 'intezar', done: 'ho gaya', error: 'error' },
  { waiting: 'waiting', done: 'done', error: 'error' },
);

/** Tabs that follow the usual keyboard pattern: arrows move, Home and End jump. */
export function Tabs<Id extends string>({ label, tabs, selected, onSelect }: Props<Id>) {
  const statusWords = useTexts(STATUS_WORDS);
  const baseId = useId();
  const selectedIndex = tabs.findIndex((tab) => tab.id === selected);

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    const targets: Partial<Record<string, number>> = {
      ArrowRight: (selectedIndex + 1) % tabs.length,
      ArrowLeft: (selectedIndex - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    const target = targets[event.key];
    if (target === undefined) return;
    event.preventDefault();
    onSelect(tabs[target].id);
    const button = event.currentTarget.children[target];
    if (button instanceof HTMLElement) button.focus();
  }

  return (
    <section className="tabs" aria-label={label}>
      <div className="tab-list" role="tablist" aria-label={label} onKeyDown={handleKey}>
        {tabs.map(({ id, label: tabLabel, status }) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`${baseId}-${id}`}
            aria-selected={id === selected}
            aria-controls={`${baseId}-panel`}
            tabIndex={id === selected ? 0 : -1}
            onClick={() => onSelect(id)}
          >
            {tabLabel}
            {status && (
              <span className={`status ${status}`}>
                <span aria-hidden="true">{STATUS_ICONS[status]}</span> {statusWords[status]}
              </span>
            )}
          </button>
        ))}
      </div>
      <div
        className="tab-panel"
        role="tabpanel"
        id={`${baseId}-panel`}
        aria-labelledby={`${baseId}-${selected}`}
        tabIndex={0}
      >
        {tabs[selectedIndex].content}
      </div>
    </section>
  );
}
