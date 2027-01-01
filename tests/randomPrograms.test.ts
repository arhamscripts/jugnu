import { expect, it } from 'vitest';
import { compile } from '../src/compiler/index';
import { randomProgram } from './support/randomProgram';
import { runOnVm } from './support/run';

const PROGRAMS = 400;
const seeds = Array.from({ length: PROGRAMS }, (_, seed) => seed);

// Optimization may avoid these, so the two runs are allowed to differ (SPEC section 11).
const LIMIT_ERRORS = ['E506', 'E507', 'E509'];

it('random programs give the same result with and without optimization', () => {
  for (const seed of seeds) {
    const source = randomProgram(seed);
    const expected = runOnVm(source, false);
    if (expected.errors.some(({ code }) => LIMIT_ERRORS.includes(code))) continue;
    expect(runOnVm(source, true), `seed ${seed}:\n${source}`).toEqual(expected);
  }
});

it('the random programs are worth running', () => {
  const sources = seeds.map(randomProgram);
  for (const source of sources) {
    const { diagnostics } = compile(source);
    expect(diagnostics.filter(({ severity }) => severity === 'error'), source).toEqual([]);
  }
  const results = sources.map((source) => runOnVm(source, false));
  const finished = results.filter(({ errors }) => errors.length === 0);
  const codes = new Set(results.flatMap(({ errors }) => errors.map(({ code }) => code)));
  expect(finished.length).toBeGreaterThan(PROGRAMS / 2);
  expect([...codes]).toEqual(expect.arrayContaining(['E501', 'E502', 'E504']));
  expect(randomProgram(5)).toBe(randomProgram(5));
});
