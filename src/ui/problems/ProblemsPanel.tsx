import { formatDiagnostic } from '../../compiler/diagnostics/catalog';
import type { Diagnostic } from '../../compiler/shared/types';

/** `diagnostics` is null until the current code has been compiled. */
export function ProblemsPanel({ diagnostics }: { diagnostics: Diagnostic[] | null }) {
  if (diagnostics === null) return <p className="note">Code check karne ke liye Compile dabayein.</p>;
  if (diagnostics.length === 0) return <p>✓ Koi error nahi.</p>;
  return (
    <ul className="problems">
      {diagnostics.map((diagnostic, index) => (
        <li key={index}>
          <strong>
            <span aria-hidden="true">✕</span> Error {diagnostic.code}
          </strong>{' '}
          {formatDiagnostic(diagnostic, 'ur')}
        </li>
      ))}
    </ul>
  );
}
