import type { editor, MarkerSeverity } from 'monaco-editor/editor';
import { formatDiagnostic, type Language } from '../../compiler/diagnostics/catalog';
import type { Diagnostic } from '../../compiler/shared/types';
import { linesOf } from './lines';

// Monaco's own numbers, written out because importing them would load Monaco with the page.
const SEVERITY: Record<Diagnostic['severity'], MarkerSeverity> = { error: 8, warning: 4 };

/** The underlines for errors and warnings, each with the text that appears when pointing at it. */
export function toMarkers(
  diagnostics: readonly Diagnostic[],
  source: string,
  language: Language,
): editor.IMarkerData[] {
  const { placeOf } = linesOf(source);
  return diagnostics.map((diagnostic) => {
    const { start, end } = visibleSpan(diagnostic.span, source);
    const [from, to] = [placeOf(start), placeOf(end)];
    return {
      severity: SEVERITY[diagnostic.severity],
      source: 'Jugnu',
      code: diagnostic.code,
      message: formatDiagnostic(diagnostic, language),
      startLineNumber: from.lineNumber,
      startColumn: from.column,
      endLineNumber: to.lineNumber,
      endColumn: to.column,
    };
  });
}

/**
 * A missing `}` is reported at the end of the program, where there is no character to underline.
 * So underline the last one before it, which is also where something has to be added.
 */
function visibleSpan({ start, end }: { start: number; end: number }, source: string) {
  if (end > start) return { start, end };
  const before = source.slice(0, start).trimEnd().length;
  return { start: Math.max(before - 1, 0), end: before };
}
