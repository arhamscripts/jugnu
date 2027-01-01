import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { textOf } from '../../../tests/support/markup';
import { run } from '../../../tests/support/run';
import { extractSpecExamples } from '../../../tests/support/specExamples';
import { compile } from '../../compiler/index';
import { editProgram, FIRST_PROGRAMS, sourceOf } from './programs';
import { SamplePicker } from './SamplePicker';
import { SAMPLES } from './samples';

const sourceOfSample = (id: string) => sourceOf({ current: id, own: [] });

describe('the samples', () => {
  const nothing: { code: string; line: number }[] = [];
  it.each([
    ['first', 'Salam, Jugnu\nAgle saal umar: 4\nDo ka wazan: 1.0\n', nothing],
    ['factorial', 'Jawab: 120\n', nothing],
    ['table', Array.from({ length: 10 }, (_, i) => `7 x ${i + 1} = ${7 * (i + 1)}\n`).join(''), nothing],
    ['sorting', '3\n7\n19\n42\n', nothing],
    ['average', 'Average: 84.5\nPass\n', nothing],
    ['optimizer', '25\n24\n', nothing],
    ['spellings', '3\ndo\n1\n', nothing],
    [
      'mistakes',
      '',
      [
        { code: 'E301', line: 3 },
        { code: 'E303', line: 4 },
        { code: 'E305', line: 5 },
      ],
    ],
    ['runtime', 'Ab tak: 70\nAb tak: 155\nAb tak: 245\n', [{ code: 'E502', line: 5 }]],
  ])('%s does what it should on both backends', (id, output, errors) => {
    for (const backend of ['VM', 'WebAssembly'] as const) {
      expect(run(sourceOfSample(id), backend, true)).toEqual({ output, errors });
    }
  });

  it('are all tested above, and have names of their own', () => {
    expect(SAMPLES).toHaveLength(9);
    for (const language of ['ur', 'en'] as const) {
      expect(new Set(SAMPLES.map(({ name }) => name[language])).size).toBe(SAMPLES.length);
    }
  });

  it('include the sorting and average programs exactly as SPEC section 10 has them', () => {
    const spec = readFileSync(new URL('../../../SPEC.md', import.meta.url), 'utf8');
    const examples = extractSpecExamples(spec).map(({ source }) => source.trim());
    expect(examples).toContain(sourceOfSample('sorting').trim());
    expect(examples).toContain(sourceOfSample('average').trim());
  });

  it('the optimizer sample gives every pass something to do', () => {
    const passes = new Set(compile(sourceOfSample('optimizer')).optimized?.steps.map(({ pass }) => pass));
    expect([...passes].sort()).toEqual([
      'algebraic-simplification',
      'common-subexpressions',
      'constant-folding',
      'control-flow-cleanup',
      'copy-merging',
      'copy-propagation',
      'dead-code-elimination',
    ]);
  });
});

describe('programs of the user', () => {
  const pick = (programs: typeof FIRST_PROGRAMS, current: string) => ({ ...programs, current });

  it('keeps a changed sample as a program of the user, next to the sample', () => {
    const edited = editProgram(FIRST_PROGRAMS, 'bolo(1);');
    expect(edited).toEqual({ current: 'own-0', own: ['bolo(1);'] });
    expect(editProgram(edited, 'bolo(2);')).toEqual({ current: 'own-0', own: ['bolo(2);'] });
    expect(sourceOf(pick(edited, 'factorial'))).toBe(sourceOf(FIRST_PROGRAMS));
  });

  it('never loses a program when the user picks and changes others', () => {
    let programs = editProgram(FIRST_PROGRAMS, 'bolo(1);');
    programs = editProgram(pick(programs, 'table'), 'bolo(2);');
    expect(programs).toEqual({ current: 'own-1', own: ['bolo(1);', 'bolo(2);'] });
    programs = pick(pick(programs, 'sorting'), 'own-0');
    expect(sourceOf(programs)).toBe('bolo(1);');
    expect(editProgram(programs, '').own).toEqual(['', 'bolo(2);']);
    expect(editProgram(pick(programs, 'own-1'), '').own).toEqual(['bolo(1);', '']);
  });

  it('does not make a program when nothing changed', () => {
    expect(editProgram(FIRST_PROGRAMS, sourceOf(FIRST_PROGRAMS))).toBe(FIRST_PROGRAMS);
  });

  it('the picker lists them after the samples', () => {
    const picker = (programs: typeof FIRST_PROGRAMS) =>
      textOf(<SamplePicker programs={programs} onPick={() => undefined} />);
    expect(picker(FIRST_PROGRAMS)).not.toContain('Aap ka program');
    expect(picker(editProgram(FIRST_PROGRAMS, 'bolo(1);'))).toMatch(/Chalte hue error Aap ka program 1$/);
  });
});
