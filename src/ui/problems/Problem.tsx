import { formatDiagnostic } from '../../compiler/diagnostics/catalog';
import type { Diagnostic } from '../../compiler/shared/types';
import { useLanguage } from '../language/language';

/** One error or warning. A symbol and a word carry the meaning as well as the colour. */
export function Problem({ diagnostic }: { diagnostic: Diagnostic }) {
  const language = useLanguage();
  const { severity, code } = diagnostic;
  const isError = severity === 'error';
  return (
    <>
      <strong className={severity}>
        <span aria-hidden="true">{isError ? '✕' : '⚠'}</span> {isError ? 'Error' : 'Warning'} {code}
      </strong>{' '}
      {formatDiagnostic(diagnostic, language)}
    </>
  );
}
