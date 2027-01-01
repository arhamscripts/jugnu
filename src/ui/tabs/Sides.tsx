import { Activity, useId, useSyncExternalStore, type ReactNode } from 'react';
import { texts, useTexts } from '../language/language';
import { TabList } from './TabList';

export type Side = 'code' | 'phases';

const TEXTS = texts(
  { label: 'Editor ya phases', code: 'Editor', phases: 'Phases' },
  { label: 'Editor or phases', code: 'Editor', phases: 'Phases' },
);

const NARROW = '(max-width: 48rem)'; // the same as in styles.css

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(NARROW);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

interface Props {
  side: Side; // what a narrow screen shows
  onSide: (side: Side) => void;
  code: ReactNode;
  phases: ReactNode;
}

/** The editor and the phases: beside each other, or as two tabs on a narrow screen. */
export function Sides(props: Props) {
  const isNarrow = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(NARROW).matches,
    () => false,
  );
  return <SidesView {...props} isNarrow={isNarrow} />;
}

export function SidesView({ isNarrow, side, onSide, code, phases }: Props & { isNarrow: boolean }) {
  const t = useTexts(TEXTS);
  const baseId = useId();
  const tabId = (id: Side) => `${baseId}-${id}`;
  const panelId = (id: Side) => `${baseId}-${id}-panel`;
  const panel = (id: Side) =>
    isNarrow ? { role: 'tabpanel', id: panelId(id), 'aria-labelledby': tabId(id) } : {};
  const isHidden = (id: Side) => isNarrow && side !== id;

  return (
    <>
      {isNarrow && (
        <TabList
          label={t.label}
          tabs={(['code', 'phases'] as const).map((id) => ({ id, content: t[id] }))}
          selected={side}
          onSelect={onSide}
          tabId={tabId}
          panelId={panelId}
        />
      )}
      {/* Only hidden, because opening the editor again would forget what can be undone. */}
      <div className="side" hidden={isHidden('code')} {...panel('code')}>
        {code}
      </div>
      {/* Activity keeps the state of the panels, and runs their effects again when they are back
          in sight. A hidden list cannot scroll to the traced row, so it has to do that then. */}
      <Activity mode={isHidden('phases') ? 'hidden' : 'visible'}>
        <div className="side" {...panel('phases')}>
          {phases}
        </div>
      </Activity>
    </>
  );
}
