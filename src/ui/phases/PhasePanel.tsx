import type { ReactNode } from 'react';

interface Props {
  about: string;
  missing: string | null; // why there is nothing to show, or null when there is
  children: ReactNode;
}

/** The frame every phase panel shares: a short explanation, then the phase's result. */
export function PhasePanel({ about, missing, children }: Props) {
  return (
    <>
      <details className="about" open>
        <summary>Ye phase kya karta hai?</summary>
        <p>{about}</p>
      </details>
      {missing === null ? children : <p className="note">{missing}</p>}
    </>
  );
}
