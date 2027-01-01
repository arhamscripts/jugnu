import { describe, expect, it } from 'vitest';
import { formatDiagnostic } from '../../compiler/diagnostics/catalog';
import { compile } from '../../compiler/index';
import type { Diagnostic } from '../../compiler/shared/types';
import { toMarkers } from './markers';

const markersFor = (source: string, language: 'ur' | 'en' = 'ur') =>
  toMarkers(compile(source).diagnostics, source, language);

describe('toMarkers', () => {
  it('underlines an error, with its code and its message in the language of the page', () => {
    const source = 'bolo(1);\nbolo(2 + );';
    const [diagnostic] = compile(source).diagnostics;
    expect(markersFor(source)).toEqual([
      {
        severity: 8,
        source: 'Jugnu',
        code: 'E201',
        message: formatDiagnostic(diagnostic, 'ur'),
        startLineNumber: 2,
        startColumn: 10,
        endLineNumber: 2,
        endColumn: 11,
      },
    ]);
    expect(markersFor(source, 'en')[0].message).toBe(formatDiagnostic(diagnostic, 'en'));
  });

  it('tells a warning apart from an error', () => {
    expect(markersFor('rakho x = 1;')).toMatchObject([{ severity: 4, code: 'W401' }]);
  });

  it('underlines the last character when the error is at the end of the program', () => {
    const source = 'agar (sahi) {\r\n  bolo(1);\r\n\r\n';
    expect(compile(source).diagnostics[0].span).toMatchObject({
      start: source.length,
      end: source.length,
    });
    expect(markersFor(source)[0]).toMatchObject({
      startLineNumber: 2,
      startColumn: 10, // the `;`
      endLineNumber: 2,
      endColumn: 11,
    });
  });

  it('does not fail when there is nothing at all to underline', () => {
    const atStart: Diagnostic = {
      ...compile('bolo(2 + );').diagnostics[0],
      span: { start: 0, end: 0, line: 1, column: 1 },
    };
    expect(toMarkers([atStart], '', 'ur')).toMatchObject([{ startColumn: 1, endColumn: 1 }]);
    expect(toMarkers([], '', 'ur')).toEqual([]);
  });
});
