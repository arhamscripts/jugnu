import { readFileSync } from 'node:fs';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { textOf } from '../../../tests/support/markup';
import { extractSpecExamples } from '../../../tests/support/specExamples';
import { compile } from '../../compiler/index';
import { allNodes } from '../../compiler/parser/childNodes';
import type { SemanticResult } from '../../compiler/shared/types';
import { link } from '../../compiler/trace/link';
import type { Selection } from '../../compiler/trace/types';
import { LanguageContext } from '../language/language';
import { SymbolsPanel } from '../symbols/SymbolsPanel';
import { TraceContext } from '../trace/traceContext';
import { MeaningPanel } from './MeaningPanel';
import { ScopeTree } from './ScopeTree';
import { tracedNames } from './tracedNames';

const good = compile('bol(2 + 3);');
if (!good.semantic) throw new Error('The sample program should compile');
const { semantic } = good;

describe('Meaning', () => {
  it('Meaning shows the type of each expression', () => {
    const panel = (
      <MeaningPanel source={good.source} program={good.parsed.program} semantic={semantic} />
    );
    expect(textOf(panel)).toContain('2 + 3 number 2 number 3 number');
  });
});

describe('a program with functions and scopes', () => {
  const { semantic: names } = compile(
    'scene f(a: number, b: text[]) {\n  agar (a > 0) { rakho c = a; bolo(c, b[0]); }\n}\nf(1, ["x"]);',
  );
  if (!names) throw new Error('The program should compile');

  it('Symbols shows each name, with the signature of functions and built-ins', () => {
    const text = textOf(<SymbolsPanel semantic={names} missing="" />);
    expect(text).toContain('f function (number, text[]) → khali global 1 1 dafa');
    expect(text).toContain('c variable number block 2 2 1 dafa');
    expect(text).toContain('bharo builtin (number, T) → T[] global – 0 dafa');
    expect(text.indexOf('c variable')).toBeLessThan(text.indexOf('kitne builtin'));
  });

  it('Symbols explains why it is empty', () => {
    expect(textOf(<SymbolsPanel semantic={null} missing="kyun" />)).toBe('kyun');
  });

  it('Meaning shows which scope is inside which', () => {
    expect(textOf(<ScopeTree semantic={names} />)).toBe('global: f function 1: a, b block 2: c');
  });
});

describe('tracing', () => {
  const SOURCE = `scene double(n: number): number {
  yelo n * 2;
}
rakho list = [1, 2];
bolo(double(list[0]) + kitne(list));
`;

  /** The first cell of every marked row, and the marked scopes. */
  function marked(source: string, selection: Selection) {
    const result = compile(source);
    if (!result.semantic) throw new Error('The program should compile');
    const draw = (panel: ReactElement) =>
      renderToStaticMarkup(
        <TraceContext value={{ trace: link(result, selection), select: () => undefined }}>
          {panel}
        </TraceContext>,
      );
    const cells = (html: string) =>
      Array.from(html.matchAll(/<tr aria-current="true"><td>.*?<code>(.*?)<\/code>/g), (m) => m[1]);
    const meaning = draw(
      <MeaningPanel
        source={source}
        program={result.parsed.program}
        semantic={result.semantic}
      />,
    );
    return {
      types: cells(meaning),
      scopes: Array.from(
        meaning.matchAll(/<li [^>]*aria-current="true"[^>]*>(.*?):/g),
        (match) => match[1],
      ),
      names: cells(draw(<SymbolsPanel semantic={result.semantic} missing="" />)),
    };
  }
  const at = (text: string): Selection => ({ kind: 'source', offset: SOURCE.indexOf(text) });

  it('marks one expression with what is inside it, and the names it uses', () => {
    expect(marked(SOURCE, at('* 2'))).toEqual({
      types: ['n * 2', 'n', '2'],
      scopes: ['function 1'],
      names: ['n'],
    });
  });

  it('marks only the function when the function is picked, not every name in it', () => {
    expect(marked(SOURCE, at('double')).names).toEqual(['double']);
    expect(marked(SOURCE, at('scene')).names).toEqual(['double']);
  });

  it('marks a built-in where it is called', () => {
    expect(marked(SOURCE, at('kitne')).names).toEqual(['kitne']);
  });

  it('marks every name of a statement that is not about one name', () => {
    expect(marked(SOURCE, at('bolo')).names).toEqual(['double', 'list', 'kitne']);
  });

  it('marks nothing where nothing has a type or a name', () => {
    expect(marked('jabtak (sahi) { bas; }', { kind: 'source', offset: 17 })).toEqual({
      types: [],
      scopes: [],
      names: [],
    });
  });

  it('draws only part of a very big program, and jumps to the traced row', () => {
    const source = Array.from({ length: 700 }, (_, i) => `rakho v${i} = ${i};\n`).join('');
    const { types, names } = marked(source, { kind: 'source', offset: source.indexOf('v650') });
    expect(types).toEqual(['650']);
    expect(names).toEqual(['v650']);
  });
});

describe('every node of every SPEC sample', () => {
  const spec = readFileSync(new URL('../../../SPEC.md', import.meta.url), 'utf8');
  const samples = extractSpecExamples(spec).map(({ source }) => compile(source));
  samples.push(compile('agar (sahi) { rakho unused = 1; }')); // no sample has a name without uses

  /** The names that a node and everything inside it are bound to, straight from the analyzer. */
  const boundIn = (semantic: SemanticResult, ids: number[]) =>
    new Set(ids.flatMap((id) => semantic.bindings.get(id) ?? []));

  it('traces exactly its own names', () => {
    for (const result of samples) {
      const { semantic: names, parsed } = result;
      if (!names) throw new Error('The sample should compile');
      for (const node of allNodes(parsed.program)) {
        const trace = link(result, { kind: 'node', id: node.id });
        const ids = names.bindings.has(node.id) ? [node.id] : allNodes(node).map(({ id }) => id);
        expect(tracedNames(names, trace), `${node.kind} on line ${node.span.line}`).toEqual(
          boundIn(names, ids),
        );
      }
    }
  });

  it('marks exactly the types of the expressions in it', () => {
    for (const result of samples) {
      const { semantic: names, parsed, source } = result;
      if (!names) throw new Error('The sample should compile');
      for (const node of allNodes(parsed.program)) {
        const trace = link(result, { kind: 'node', id: node.id });
        const html = renderToStaticMarkup(
          <TraceContext value={{ trace, select: () => undefined }}>
            <MeaningPanel source={source} program={parsed.program} semantic={names} />
          </TraceContext>,
        );
        const count = allNodes(node).filter(({ id }) => names.types.has(id)).length;
        expect(html.match(/<tr aria-current/g) ?? [], node.kind).toHaveLength(count);
      }
    }
  }, 30_000);

  it('leads from each name in Symbols back to that name', () => {
    for (const result of samples) {
      for (const { id, declaredAt } of result.semantic?.symbols ?? []) {
        if (!result.semantic || !declaredAt) continue;
        const trace = link(result, { kind: 'source', offset: declaredAt.start });
        expect(tracedNames(result.semantic, trace)).toEqual(new Set([id]));
      }
    }
  });
});

it('Meaning and Symbols follow the language of the page', () => {
  const english = textOf(
    <LanguageContext value="en">
      <MeaningPanel source={good.source} program={good.parsed.program} semantic={semantic} />
      <SymbolsPanel semantic={semantic} missing="" />
    </LanguageContext>,
  );
  expect(english).toContain('No mistakes found.');
  expect(english).toContain('global: no names');
  expect(english).toContain('0 times');
  expect(english).not.toMatch(/Naam|dafa|ghalti/);
});
