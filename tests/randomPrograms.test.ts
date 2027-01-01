import { expect, it } from 'vitest';
import { compile } from '../src/compiler/index';
import { randomProgram } from './support/randomProgram';
import { run, type RunResult } from './support/run';

const PROGRAMS = 400;
const GROUP_SIZE = 50;
const seeds = Array.from({ length: PROGRAMS }, (_, seed) => seed);
const groupStarts = seeds.filter((seed) => seed % GROUP_SIZE === 0);

const SLOW_TEST_MS = 30_000; // hundreds of programs, which a busy computer needs time for

const has = ({ errors }: RunResult, codes: string[]) =>
  errors.some(({ code }) => codes.includes(code));

it.each(groupStarts)('50 programs from seed %i pass the four-way check', (start) => {
  for (const seed of seeds.slice(start, start + GROUP_SIZE)) {
    const source = randomProgram(seed);
    const vm = { plain: run(source, 'VM', false), optimized: run(source, 'VM', true) };
    const message = `seed ${seed}:\n${source}`;
    // Only the VM has a step limit, so a program that reaches it cannot be compared.
    if (has(vm.plain, ['E507'])) continue;
    expect(run(source, 'WebAssembly', false), message).toEqual(vm.plain);
    expect(run(source, 'WebAssembly', true), message).toEqual(vm.optimized);
    // Optimization may avoid these two limits (SPEC section 7.4).
    if (!has(vm.plain, ['E506', 'E509'])) expect(vm.optimized, message).toEqual(vm.plain);
  }
}, SLOW_TEST_MS);

it('the random programs are worth running', () => {
  const sources = seeds.map(randomProgram);
  for (const source of sources) {
    const { diagnostics } = compile(source);
    expect(diagnostics.filter(({ severity }) => severity === 'error'), source).toEqual([]);
  }
  const results = sources.map((source) => run(source, 'VM', false));
  const finished = results.filter(({ errors }) => errors.length === 0);
  const codes = new Set(results.flatMap(({ errors }) => errors.map(({ code }) => code)));
  expect(finished.length).toBeGreaterThan(PROGRAMS / 2);
  expect([...codes]).toEqual(expect.arrayContaining(['E501', 'E502', 'E504']));
  expect(randomProgram(5)).toBe(randomProgram(5));
}, SLOW_TEST_MS);
