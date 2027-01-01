import type { ReactNode } from 'react';
import { texts, useTexts } from '../language/language';

const QUESTION = texts('Ye phase kya karta hai?', 'What does this phase do?');

interface Props {
  about: string;
  missing: string | null; // why there is nothing to show, or null when there is
  children: ReactNode;
}

/** The frame every phase panel shares: a short explanation, then the phase's result. */
export function PhasePanel({ about, missing, children }: Props) {
  const question = useTexts(QUESTION);
  return (
    <>
      <details className="about" open>
        <summary>{question}</summary>
        <p>{about}</p>
      </details>
      {missing === null ? children : <p className="note">{missing}</p>}
    </>
  );
}
