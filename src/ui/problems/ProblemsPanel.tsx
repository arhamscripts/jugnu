import type { Diagnostic } from '../../compiler/shared/types';
import { Problem } from './Problem';

/** `diagnostics` is null until the current code has been compiled. */
export function ProblemsPanel({ diagnostics }: { diagnostics: Diagnostic[] | null }) {
  if (diagnostics === null) return <p className="note">Code check karne ke liye Compile dabayein.</p>;
  if (diagnostics.length === 0) return <p>✓ Koi error nahi.</p>;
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
