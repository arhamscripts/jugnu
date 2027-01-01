import type { KeyboardEvent, ReactNode } from 'react';

interface Props<Id extends string> {
  label: string;
  tabs: readonly { id: Id; content: ReactNode }[];
  selected: Id;
  onSelect: (id: Id) => void;
  tabId: (id: Id) => string;
  panelId: (id: Id) => string;
}

/** The row of tabs. It follows the usual keyboard pattern: arrows move, Home and End jump. */
export function TabList<Id extends string>(props: Props<Id>) {
  const { label, tabs, selected, onSelect, tabId, panelId } = props;
  const selectedIndex = tabs.findIndex(({ id }) => id === selected);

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
    <div className="tab-list" role="tablist" aria-label={label} onKeyDown={handleKey}>
      {tabs.map(({ id, content }) => (
        <button
          key={id}
          type="button"
          role="tab"
          id={tabId(id)}
          aria-selected={id === selected}
          aria-controls={panelId(id)}
          tabIndex={id === selected ? 0 : -1}
          onClick={() => onSelect(id)}
        >
          {content}
        </button>
      ))}
    </div>
  );
}
