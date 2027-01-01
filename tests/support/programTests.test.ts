import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildProgramTests, loadProgramTests, readErrorCodes } from './programTests';

const errorCodes = new Set(['E301', 'E303', 'E501', 'E502']);

function build(files: Record<string, string>) {
  return buildProgramTests(new Map(Object.entries(files)), errorCodes);
}

describe('buildProgramTests', () => {
  it('reads a program that runs successfully', () => {
    expect(build({ 'add.jugnu': 'bolo(5);\n', 'add.out': '5\n' })).toEqual([
      { name: 'add', source: 'bolo(5);\n', expectedOutput: '5\n', expectedErrors: [] },
    ]);
  });

  it('accepts an empty .out file for a program that prints nothing', () => {
    expect(build({ 'quiet.jugnu': '', 'quiet.out': '' })[0]?.expectedOutput).toBe('');
  });

  it('reads several compile errors, including two on one line', () => {
    const [test] = build({ 'bad.jugnu': 'x', 'bad.err': 'E303 2\nE301 5\nE301 5\n' });
    expect(test?.expectedOutput).toBe('');
    expect(test?.expectedErrors).toEqual([
      { code: 'E303', line: 2 },
      { code: 'E301', line: 5 },
      { code: 'E301', line: 5 },
    ]);
  });

  it('reads a program that prints and then hits a runtime error', () => {
    expect(build({ 'div.jugnu': 'x', 'div.out': '1\n', 'div.err': 'E501 3\n' })[0]).toMatchObject({
      expectedOutput: '1\n',
      expectedErrors: [{ code: 'E501', line: 3 }],
    });
  });

  it('sorts tests by name', () => {
    const tests = build({ 'b.jugnu': '', 'b.out': '', 'a.jugnu': '', 'a.out': '' });
    expect(tests.map((test) => test.name)).toEqual(['a', 'b']);
  });

  it.each([
    ['no expected result', { 'a.jugnu': '' }, 'a.jugnu needs a .out or .err file'],
    ['a result with no program', { 'a.out': '' }, 'a.out has no matching a.jugnu'],
    ['an empty .err file', { 'a.jugnu': '', 'a.err': '\n' }, 'a.err lists no errors'],
    ['a malformed line', { 'a.jugnu': '', 'a.err': 'E301 line 5\n' }, 'a.err:1: expected "CODE LINE"'],
    ['line zero', { 'a.jugnu': '', 'a.err': 'E301 0\n' }, 'a.err:1: expected "CODE LINE"'],
    ['a warning', { 'a.jugnu': '', 'a.err': 'W401 1\n' }, 'a.err:1: warnings are not listed'],
    ['an unknown code', { 'a.jugnu': '', 'a.err': 'E301 1\nE999 2\n' }, 'a.err:2: E999 is not in SPEC'],
    ['unsorted lines', { 'a.jugnu': '', 'a.err': 'E301 5\nE303 2\n' }, 'a.err:2: errors must be sorted'],
    [
      'output together with a compile error',
      { 'a.jugnu': '', 'a.out': '', 'a.err': 'E301 1\n' },
      'a.out cannot exist',
    ],
    [
      'a runtime error next to another error',
      { 'a.jugnu': '', 'a.err': 'E501 1\nE502 2\n' },
      'a.err: a runtime error must be the only error',
    ],
  ])('rejects %s', (_case, files, message) => {
    expect(() => build(files)).toThrow(message);
  });
});

describe('readErrorCodes', () => {
  it('reads error codes from the SPEC table, leaving out warnings', () => {
    const spec = readFileSync(new URL('../../SPEC.md', import.meta.url), 'utf8');
    const codes = readErrorCodes(spec);

    expect(codes).toContain('E101');
    expect(codes).toContain('E508');
    expect(codes).not.toContain('W401');
    expect(codes.size).toBe(34);
  });
});

it('every file in tests/programs follows the rules', () => {
  const folder = fileURLToPath(new URL('../programs', import.meta.url));
  expect(() => loadProgramTests(folder)).not.toThrow();
});
