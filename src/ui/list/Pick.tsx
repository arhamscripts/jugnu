import type { ReactNode } from 'react';

export interface PickProps {
  tabIndex: number;
  onClick: () => void;
  onFocus: () => void;
}

/** The part of a row that the user clicks to trace it. Without `pick` it is only the content. */
export function Pick({ pick, children }: { pick: PickProps | null; children: ReactNode }) {
  if (!pick) return children;
  return (
    <button type="button" className="pick" {...pick}>
      {children}
    </button>
  );
}
