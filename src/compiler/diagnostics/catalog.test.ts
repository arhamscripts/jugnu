import { describe, expect, it } from 'vitest';
import type { Diagnostic } from '../shared/types';
import { catalog, formatDiagnostic } from './catalog';

function diagnostic(code: string, args: Record<string, string>): Diagnostic {
  return {
    code,
    severity: 'error',
    phase: 'parser',
    span: { start: 0, end: 1, line: 3, column: 1 },
    args,
  };
}

describe('formatDiagnostic', () => {
  it('writes the same error in both languages, starting with its line', () => {
    const error = diagnostic('E201', { expected: ';', found: 'bolo' });
    expect(formatDiagnostic(error, 'en')).toBe('Line 3: Expected `;` but found `bolo`.');
    expect(formatDiagnostic(error, 'ur')).toBe(
      'Line 3: Yahan `;` hona chahiye tha, lekin `bolo` mila.',
    );
  });

  it('translates grammar terms, which are not text the user typed', () => {
    const error = diagnostic('E201', { expected: '<expression>', found: '<eof>' });
    expect(formatDiagnostic(error, 'en')).toBe(
      'Line 3: Expected a value but found the end of the program.',
    );
    expect(formatDiagnostic(error, 'ur')).toBe(
      'Line 3: Yahan koi value hona chahiye tha, lekin program ka end mila.',
    );
  });

  it('does not confuse a name the user typed with a grammar term', () => {
    const error = diagnostic('E201', { expected: ';', found: 'expression' });
    expect(formatDiagnostic(error, 'en')).toContain('found `expression`');
  });

  it('throws for a code or argument missing from the catalog, because that is a compiler bug', () => {
    expect(() => formatDiagnostic(diagnostic('E999', {}), 'en')).toThrow('E999');
    expect(() => formatDiagnostic(diagnostic('E201', { expected: ';' }), 'en')).toThrow('found');
  });
});

it('every message uses the same arguments in both languages', () => {
  const placeholders = (text: string) => Array.from(text.matchAll(/\{\w+\}/g), String).sort();
  for (const message of Object.values(catalog)) {
    expect(placeholders(message.ur)).toEqual(placeholders(message.en));
  }
});
