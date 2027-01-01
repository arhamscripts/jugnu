import { createContext, useContext } from 'react';

/** How the user last set the panels. */
export interface PanelViews {
  ir: 'list' | 'graph';
  treeZoom: number; // in percent
  graphZoom: number;
}

export const FIRST_VIEWS: PanelViews = { ir: 'list', treeZoom: 100, graphZoom: 100 };

interface PanelViewsState {
  views: PanelViews;
  change: (change: Partial<PanelViews>) => void;
}

/** Kept outside the panels, because a panel is thrown away while another tab is open. */
export const PanelViewsContext = createContext<PanelViewsState>({
  views: FIRST_VIEWS,
  change: () => undefined,
});

export function usePanelViews(): PanelViewsState {
  return useContext(PanelViewsContext);
}
