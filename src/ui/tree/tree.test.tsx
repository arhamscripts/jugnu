import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { textOf } from '../../../tests/support/markup';
import { KEPT_LINE, TRACED_SOURCE } from '../../../tests/support/sampleTraces';
import { extractSpecExamples } from '../../../tests/support/specExamples';
import { compile } from '../../compiler/index';
import { allNodes } from '../../compiler/parser/childNodes';
import { link } from '../../compiler/trace/link';
import type { Trace } from '../../compiler/trace/types';
import { TraceContext } from '../trace/traceContext';
import { TreePanel } from './TreePanel';
import { nodeDetail, nodesAround, openedTo, treeRows } from './treeRows';

const programOf = (source: string) => compile(source).parsed.program;
const draw = (source: string, trace: Trace | null = null) =>
  renderToStaticMarkup(
    <TraceContext value={{ trace, select: () => undefined }}>
      <TreePanel program={programOf(source)} />
    </TraceContext>,
  );

describe('Tree', () => {
  it('Tree shows the nodes in order', () => {
    expect(textOf(<TreePanel program={compile('bol(2 + 3);').parsed.program} />)).toBe(
      '− 100% + Program Print Binary + IntLit 2 IntLit 3', // the zoom buttons come first
    );
  });

  it('says how deep each node is, and which ones can be opened', () => {
    const html = draw('bolo(2);');
    const levels = Array.from(html.matchAll(/aria-level="(\d)"( aria-expanded="true")?/g), String);
    expect(levels).toEqual([
      'aria-level="1" aria-expanded="true",1, aria-expanded="true"',
      'aria-level="2" aria-expanded="true",2, aria-expanded="true"',
      'aria-level="3",3,',
    ]);
  });

  it('marks only the traced node, and Tab goes there', () => {
    const marked = draw(TRACED_SOURCE, KEPT_LINE).match(/<li[^>]*aria-current="true"[^>]*>/g);
    expect(marked).toHaveLength(1);
    expect(marked?.[0]).toContain('tabindex="0"');
  });

  it('draws only part of a very big tree, and jumps to the traced node', () => {
    const source = 'bolo(1);\n'.repeat(1000);
    expect(draw(source).match(/<li/g)).toHaveLength(500);
    const trace = link(compile(source), { kind: 'source', offset: source.length - 4 });
    const html = draw(source, trace);
    expect(html.match(/<li/g)?.length).toBeLessThanOrEqual(500);
    expect(html).toContain('aria-current="true"');
  });

  it('shows what is left of a program with errors', () => {
    expect(textOf(<TreePanel program={programOf('bolo(;\nbolo(2);')} />)).toBe(
      '− 100% + Program Print IntLit 2',
    );
    expect(textOf(<TreePanel program={programOf('')} />)).toBe('− 100% + Program');
  });
});

describe('treeRows', () => {
  const program = programOf('agar (sahi) { bolo(1); }\nbolo(2);');
  const kinds = (closed: number[]) =>
    treeRows(program, new Set(closed)).map(({ node }) => node.kind);
  const idOf = (kind: string) => allNodes(program).find((node) => node.kind === kind)?.id ?? -1;

  it('leaves out what is inside a closed node, and nothing else', () => {
    expect(kinds([])).toEqual(
      ['Program', 'If', 'BoolLit', 'Block', 'Print', 'IntLit', 'Print', 'IntLit'],
    );
    expect(kinds([idOf('Block')])).toEqual(
      ['Program', 'If', 'BoolLit', 'Block', 'Print', 'IntLit'],
    );
    expect(kinds([program.id])).toEqual(['Program']);
  });

  it('nodesAround finds every node that must be open', () => {
    const around = nodesAround(program, idOf('IntLit'));
    const names = around.map((id) => allNodes(program).find((node) => node.id === id)?.kind);
    expect(names).toEqual(['Program', 'If', 'Block', 'Print']);
    expect(nodesAround(program, program.id)).toEqual([]);
    expect(nodesAround(program, 9999)).toEqual([]);
  });

  it('openedTo leaves the other nodes closed', () => {
    const [block, literal] = [idOf('Block'), idOf('IntLit')];
    const closed = new Set(allNodes(program).map(({ id }) => id));
    expect([...closed].filter((id) => !openedTo(program, closed, literal).has(id)).sort()).toEqual(
      nodesAround(program, literal).sort(),
    );
    expect(openedTo(program, new Set([block]), block)).toEqual(new Set([block]));
  });

  it('opening the nodes around it makes every node of the SPEC samples visible', () => {
    const spec = readFileSync(new URL('../../../SPEC.md', import.meta.url), 'utf8');
    for (const { source } of extractSpecExamples(spec)) {
      const sample = programOf(source);
      const everything = new Set(allNodes(sample).map(({ id }) => id));
      for (const id of everything) {
        const closed = openedTo(sample, everything, id);
        expect(treeRows(sample, closed).some(({ node }) => node.id === id)).toBe(true);
      }
    }
  });
});

it('nodeDetail shows names, types, operators and values as the code has them', () => {
  const program = programOf(
    'scene f(a: number[]): text { yelo text(4.0); }\n' +
      'rakho b = nahi sahi ya galat;\nbolo(f([1])[0], "5", -2);',
  );
  const details = allNodes(program).map((node) => `${node.kind} ${nodeDetail(node) ?? '-'}`);
  for (const detail of [
    'FuncDecl f', 'Param a', 'TypeNode number[]', 'TypeNode text', 'Cast text', 'DecimalLit 4.0',
    'VarDecl b', 'Unary nahi', 'BoolLit sahi', 'Logical ya', 'Call f', 'StringLit "5"', 'Block -',
  ]) {
    expect(details).toContain(detail);
  }
  const long = allNodes(programOf(`bolo("${'x'.repeat(5000)}");`)).map(nodeDetail);
  expect(long.at(-1)).toBe(`"${'x'.repeat(60)}"…`);
});
