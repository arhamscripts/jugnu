import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadProgramTests } from '../../../tests/support/programTests';
import { randomProgram } from '../../../tests/support/randomProgram';
import { extractSpecExamples } from '../../../tests/support/specExamples';
import { compile } from '../../compiler/index';
import { successorsOf } from '../../compiler/ir/controlFlow';
import type { IRFunction } from '../../compiler/shared/types';
import { layoutGraph, type Box, type GraphLayout, type Point } from './layout';

const functionsOf = (source: string): IRFunction[] => {
  const { ir, optimized } = compile(source);
  return [...(ir?.functions ?? []), ...(optimized?.ir.functions ?? [])];
};
// Boxes of very different sizes, so that a mistake with them shows.
const sizeOf = (id: number) => ({ width: 80 + ((id * 97) % 260), height: 40 + ((id * 53) % 180) });
const main = (source: string) => {
  const { ir } = compile(source);
  if (!ir) throw new Error('The program should compile');
  return layoutGraph(ir.functions[0], sizeOf);
};

function overlap(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** Whether a line goes through the inside of a box. Touching its edge is fine. */
function goesThrough(from: Point, to: Point, box: Box): boolean {
  const STEPS = 60;
  return Array.from({ length: STEPS + 1 }, (_, i) => i / STEPS).some((part) => {
    const x = from.x + (to.x - from.x) * part;
    const y = from.y + (to.y - from.y) * part;
    return (
      x > box.x + 0.01 && x < box.x + box.width - 0.01 &&
      y > box.y + 0.01 && y < box.y + box.height - 0.01
    );
  });
}

/** Everything that must be true of the picture of any function. */
function problemsOf(fn: IRFunction, { boxes, edges, width, height }: GraphLayout): string[] {
  const problems: string[] = [];
  const expected = fn.blocks.flatMap(({ id, terminator }) =>
    successorsOf(terminator).map((to) => `${id}-${to}`),
  );
  if (edges.map(({ from, to }) => `${from}-${to}`).sort().join() !== expected.sort().join()) {
    problems.push('the edges are not the jumps of the program');
  }
  if (boxes.map(({ id }) => id).sort().join() !== fn.blocks.map(({ id }) => id).sort().join()) {
    problems.push('the boxes are not the blocks of the program');
  }
  boxes.forEach((box, i) => {
    if (boxes.slice(i + 1).some((other) => overlap(box, other))) problems.push(`B${box.id} overlaps`);
    if (box.x < 0 || box.y < 0 || box.x + box.width > width || box.y + box.height > height) {
      problems.push(`B${box.id} is outside`);
    }
  });
  for (const { from, to, isBack, points } of edges) {
    const name = `${from}-${to}`;
    const source = boxes.find(({ id }) => id === from);
    const target = boxes.find(({ id }) => id === to);
    if (!source || !target) continue;
    const [first, last] = [points[0], points[points.length - 1]];
    if (first.y !== source.y + source.height || first.x < source.x || first.x > source.x + source.width) {
      problems.push(`${name} does not start at its box`);
    }
    if (last.y !== target.y || last.x < target.x || last.x > target.x + target.width) {
      problems.push(`${name} does not end at its box`);
    }
    if (target.y > source.y === isBack) problems.push(`${name} goes the wrong way`);
    if (points.some(({ x, y }) => x < 0 || y < 0 || x > width || y > height)) {
      problems.push(`${name} leaves the picture`);
    }
    points.slice(1).forEach((point, i) => {
      if (boxes.some((box) => goesThrough(points[i], point, box))) problems.push(`${name} crosses a box`);
    });
  }
  return problems;
}

describe('layoutGraph', () => {
  const spec = readFileSync(new URL('../../../SPEC.md', import.meta.url), 'utf8');
  const sources = [
    ...extractSpecExamples(spec).map(({ source }) => source),
    ...loadProgramTests('tests/programs').map(({ source }) => source),
    ...Array.from({ length: 60 }, (_, seed) => randomProgram(seed + 1)),
  ];

  it('draws every block and jump of every program, and no line crosses a box', () => {
    let drawn = 0;
    for (const fn of sources.flatMap(functionsOf)) {
      if (fn.blocks.length > 120) continue; // the checks here compare every line with every box
      expect({ fn: fn.name, problems: problemsOf(fn, layoutGraph(fn, sizeOf)) }).toEqual({
        fn: fn.name,
        problems: [],
      });
      drawn += 1;
    }
    expect(drawn).toBeGreaterThan(100);
  });

  it('puts the block for sahi on the left and the one for galat on the right', () => {
    const { edges, boxes } = main('rakho x = 1; agar (x > 0) { bolo(1); } warna { bolo(2); } bolo(3);');
    const boxOf = (kind: string) => {
      const edge = edges.find((candidate) => candidate.kind === kind);
      return boxes.find(({ id }) => id === edge?.to);
    };
    const [yes, no] = [boxOf('true'), boxOf('false')];
    expect(yes?.y).toBe(no?.y);
    expect(yes?.x).toBeLessThan(no?.x ?? 0);
  });

  it('draws one edge back up for each loop', () => {
    const back = (source: string) => main(source).edges.filter(({ isBack }) => isBack).length;
    expect(back('bolo(1);')).toBe(0);
    expect(back('phirse (rakho i = 0; i < 3; i = i + 1) { bolo(i); }')).toBe(1);
    expect(
      back('phirse (rakho i = 0; i < 3; i = i + 1) { phirse (rakho j = 0; j < 3; j = j + 1) { bolo(j); } }'),
    ).toBe(2);
  });

  it('gives loops inside each other separate lines', () => {
    const { edges } = main(
      'jabtak (sahi) { jabtak (sahi) { bolo(1); bas; } phirse (rakho j = 0; j < 3; j = j + 1) { bolo(j); } }',
    );
    const lanes = edges.filter(({ isBack }) => isBack).map(({ points }) => points[2].x);
    expect(lanes.length).toBeGreaterThan(1);
    expect(new Set(lanes).size).toBe(lanes.length);
  });

  it('draws the biggest graph that the panel allows quickly', () => {
    const depth = 90; // the syntax tree may be 200 levels high
    const source = `rakho x = 1; ${'agar (x > 0) { bolo(x); '.repeat(depth)}${'} bolo(2);'.repeat(depth)}`;
    const start = performance.now();
    expect(main(source).boxes.length).toBeGreaterThan(depth * 2);
    expect(performance.now() - start).toBeLessThan(2000);
  });
});
