import { useMemo, useState, type ReactNode } from 'react';
import { FIRST_VIEWS, PanelViewsContext, type PanelViews } from './panelViews';

export function PanelViewsProvider({ children }: { children: ReactNode }) {
  const [views, setViews] = useState(FIRST_VIEWS);
  const state = useMemo(
    () => ({
      views,
      change: (change: Partial<PanelViews>) => setViews((old) => ({ ...old, ...change })),
    }),
    [views],
  );
  return <PanelViewsContext value={state}>{children}</PanelViewsContext>;
}
