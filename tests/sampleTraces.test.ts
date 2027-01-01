import { expect, it } from 'vitest';
import { compile } from '../src/compiler/index';
import { allNodes } from '../src/compiler/parser/childNodes';
import type { IRProgram } from '../src/compiler/shared/types';
import { KEPT_LINE, REMOVED_LINE, TRACED_SOURCE } from './support/sampleTraces';

const { parsed, ir, optimized, bytecode, wasm } = compile(TRACED_SOURCE);
const idsIn = (program: IRProgram | undefined | null): number[] =>
  (program?.functions ?? [])
    .flatMap(({ blocks }) => blocks.flatMap(({ instrs, terminator }) => [...instrs, terminator]))
    .map(({ id }) => id);

// If this fails after a compiler change, the sample is out of date. Correct the sample.
it.each([
  ['REMOVED_LINE', REMOVED_LINE],
  ['KEPT_LINE', KEPT_LINE],
])('%s matches what the compiler really makes', (_name, trace) => {
  const node = allNodes(parsed.program).find(({ id }) => id === trace.node);
  const { span, firstToken, lastToken } = trace;
  expect(node).toMatchObject({ span, firstToken, lastToken });

  const removedIds = trace.removed.map(({ instrId }) => instrId);
  const keptIds = [...trace.instrIds].filter((id) => !removedIds.includes(id));
  expect(idsIn(ir)).toEqual(expect.arrayContaining([...trace.instrIds]));
  expect(idsIn(optimized?.ir).filter((id) => trace.instrIds.has(id))).toEqual(keptIds);
  for (const { step } of trace.removed) expect(optimized?.steps).toContainEqual(step);

  // Bytecode and WAT lines carry the same ids, so `instrIds` is enough to find them.
  for (const id of keptIds) {
    expect(bytecode?.functions[0].code.some((instr) => instr.id === id)).toBe(true);
    expect(wasm?.wat.some((line) => line.id === id)).toBe(true);
  }
});
