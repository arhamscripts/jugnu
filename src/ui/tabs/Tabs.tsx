import { useId, type ReactNode } from 'react';
import { texts, useTexts } from '../language/language';
import type { PhaseStatus } from '../phases/phaseStatus';
import { TabList } from './TabList';

export interface Tab<Id extends string> {
  id: Id;
  label: string;
  status?: PhaseStatus;
  time?: string; // how long the phase took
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

/** A row of tabs, and below it the panel of the selected one. */
export function Tabs<Id extends string>({ label, tabs, selected, onSelect }: Props<Id>) {
  const statusWords = useTexts(STATUS_WORDS);
  const baseId = useId();
  const tabId = (id: Id) => `${baseId}-${id}`;
  const panelId = `${baseId}-panel`; // one panel, which shows another tab's content each time

  return (
    <section className="tabs" aria-label={label}>
      <TabList
        label={label}
        selected={selected}
        onSelect={onSelect}
        tabId={tabId}
        panelId={() => panelId}
        tabs={tabs.map(({ id, label: tabLabel, status, time }) => ({
          id,
          content: (
            <>
              {tabLabel}
              {status && (
                <span className={`status ${status}`}>
                  <span aria-hidden="true">{STATUS_ICONS[status]}</span> {statusWords[status]}
                </span>
              )}
              {time && <span className="time">{time}</span>}
            </>
          ),
        }))}
      />
      <div
        className="tab-panel"
        role="tabpanel"
        id={panelId}
        aria-labelledby={tabId(selected)}
        tabIndex={0}
      >
        {tabs.find(({ id }) => id === selected)?.content}
      </div>
    </section>
  );
}
