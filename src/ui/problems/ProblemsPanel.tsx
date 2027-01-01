import type { Diagnostic } from '../../compiler/shared/types';
import { texts, useTexts } from '../language/language';
import { Problem } from './Problem';

const TEXTS = texts(
  { notChecked: 'Code check karne ke liye Compile dabayein.', none: 'Koi error nahi.' },
  { notChecked: 'Press Compile to check the code.', none: 'No errors.' },
);

/** `diagnostics` is null until the current code has been compiled. */
export function ProblemsPanel({ diagnostics }: { diagnostics: Diagnostic[] | null }) {
  const t = useTexts(TEXTS);
  if (diagnostics === null) return <p className="note">{t.notChecked}</p>;
  if (diagnostics.length === 0) return <p>✓ {t.none}</p>;
  return (
    <ul>
      {diagnostics.map((diagnostic, index) => (
        <li key={index}>
          <Problem diagnostic={diagnostic} />
        </li>
      ))}
    </ul>
  );
}
