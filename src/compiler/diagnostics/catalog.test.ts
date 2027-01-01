import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Diagnostic } from '../shared/types';
import { browserStackFull, catalog, formatDiagnostic, removalReasons } from './catalog';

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
  const messages = [...Object.values(catalog), browserStackFull, ...Object.values(removalReasons)];
  for (const message of messages) {
    expect(placeholders(message.ur)).toEqual(placeholders(message.en));
  }
});

it('has every code in SPEC section 6, and no others', () => {
  const spec = readFileSync(new URL('../../../SPEC.md', import.meta.url), 'utf8');
  const codes = Array.from(spec.matchAll(/^\| ([EW]\d{3}) \|/gm), (match) => match[1]);
  expect(Object.keys(catalog).sort()).toEqual(codes.sort());
});

it('adds the suggestion exactly as SPEC section 6 shows it', () => {
  const error = { ...diagnostic('E301', { name: 'cuont' }), suggestion: 'count' };
  error.span.line = 5;
  expect(formatDiagnostic(error, 'ur')).toBe(
    'Line 5: `cuont` naam ka koi variable nahi mila. Kya aap `count` likhna chahte thay?',
  );
  expect(formatDiagnostic(error, 'en')).toBe(
    'Line 5: `cuont` is not declared. Did you mean `count`?',
  );
});

it('says which print limit was reached', () => {
  const error = diagnostic('E508', { limit: '10000', unit: '<lines>' });
  expect(formatDiagnostic(error, 'en')).toContain('more than `10000` lines');
  expect(formatDiagnostic(error, 'ur')).toContain('`10000` lines se zyada');
});

it('E505 has another sentence if the stack of the browser was full before our limit', () => {
  const early = diagnostic('E505', { depth: '512' });
  expect(formatDiagnostic(early, 'en')).toMatch(/browser.* `512` nested calls.* VM/);
  expect(formatDiagnostic(early, 'ur')).toMatch(/Browser.* `512` calls.* VM par/);
  const usual = diagnostic('E505', { limit: '1000' });
  expect(formatDiagnostic(usual, 'en')).toContain('more than `1000` deep');
  expect(formatDiagnostic(usual, 'ur')).toContain('`1000` se zyada');
});
