import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { textOf } from '../../tests/support/markup';
import { compile } from '../compiler/index';
import { App } from './App';
import { CodePanel } from './code/CodePanel';
import { IRPanel } from './ir/IRPanel';
import { MeaningPanel } from './meaning/MeaningPanel';
import { ScopeTree } from './meaning/ScopeTree';
import { OptimizePanel } from './optimize/OptimizePanel';
import { OutputPanel, type Run } from './output/OutputPanel';
import { phaseStatus } from './phases/phaseStatus';
import { ProblemsPanel } from './problems/ProblemsPanel';
import { SymbolsPanel } from './symbols/SymbolsPanel';
import { REMOVED_LINE, TRACED_SOURCE } from '../../tests/support/sampleTraces';
import { TokensPanel } from './tokens/TokensPanel';
import { TraceContext } from './trace/traceContext';
import { TreePanel } from './tree/TreePanel';

const good = compile('bol(2 + 3);');
if (!good.semantic || !good.ir || !good.optimized || !good.bytecode || !good.wasm) {
  throw new Error('The sample program should compile');
}
const { semantic, ir, optimized, bytecode, wasm } = good;

describe('panels', () => {
  it('Tokens shows the typed spelling and the canonical keyword', () => {
    expect(textOf(<TokensPanel tokens={good.lexed.tokens} />)).toContain('bol bolo keyword 1 1');
  });

  it('Tokens draws only part of a very big program', () => {
    const { lexed } = compile('bolo(1);\n'.repeat(1000));
    const html = renderToStaticMarkup(<TokensPanel tokens={lexed.tokens} />);
    expect(html.match(/<tr/g)).toHaveLength(501); // with the heading
    expect(html).toContain('kul 5001');
  });

  it('Tokens marks the tokens of the traced item', () => {
    const { lexed } = compile(TRACED_SOURCE);
    const html = renderToStaticMarkup(
      <TraceContext value={{ trace: REMOVED_LINE, select: () => undefined }}>
        <TokensPanel tokens={lexed.tokens} />
      </TraceContext>,
    );
    expect(html.match(/<tr aria-current="true">/g)).toHaveLength(5); // rakho x = 5 ;
  });

  it('Tree shows the nodes in order', () => {
    expect(textOf(<TreePanel program={good.parsed.program} />)).toBe(
      'Program Print Binary + IntLit 2 IntLit 3',
    );
  });

  it('Meaning shows the type of each expression', () => {
    const panel = (
      <MeaningPanel source={good.source} program={good.parsed.program} semantic={semantic} />
    );
    expect(textOf(panel)).toContain('2 + 3 number 2 number 3 number');
  });

  it('Optimize shows both versions, and each change with its round and function', () => {
    const text = textOf(<OptimizePanel before={ir} result={optimized} symbols={semantic.symbols} />);
    expect(text).toContain('<main> t1 = 2 + 3 print t1 return');
    expect(text).toContain('Round 1, <main>, constant-folding: t1 = 2 + 3 → t1 = 5');
  });

  it('Code shows the bytecode beside the WAT', () => {
    const text = textOf(<CodePanel bytecode={bytecode} wat={wasm.wat} />);
    expect(text).toContain('PUSH 5 PRINT 1 RETURN');
    expect(text).toContain('(module');
    expect(text).toContain('i32.const 5 call $host.printNumber');
  });

  it('Code shows the bytecode, and says so if the program runs only on the VM', () => {
    const text = textOf(<CodePanel bytecode={bytecode} wat={null} />);
    expect(text).toContain('PUSH 5 PRINT 1 RETURN');
    expect(text).toContain('WebAssembly ke liye bohat bara hai');
    expect(text).toContain('sirf VM par');
  });

  it('Output says to pick the VM if the program is too big for WebAssembly', () => {
    const text = textOf(<OutputPanel run={{ status: 'vm-only', output: '', error: null }} />);
    expect(text).toContain('sirf VM par');
    expect(text).toContain('VM chunein');
    expect(text).not.toContain('apni ghalti'); // it is not a crash
  });

  it('Output tells apart a program that has not run, printed nothing, or is still running', () => {
    const ended: Run = { status: 'ended', output: '', error: null };
    expect(textOf(<OutputPanel run={null} />)).toContain('Run dabayein');
    expect(textOf(<OutputPanel run={ended} />)).toContain('kuch print nahi kiya');
    expect(textOf(<OutputPanel run={{ ...ended, status: 'running' }} />)).toContain('chal raha hai');
  });

  it('Output shows what was printed before a runtime error, then the error', () => {
    const span = { start: 0, end: 1, line: 2, column: 1 };
    const error = { code: 'E501', severity: 'error', phase: 'runtime', span, args: {} } as const;
    expect(textOf(<OutputPanel run={{ status: 'ended', output: '1\n', error }} />)).toBe(
      '1 ✕ Error E501 Line 2: Zero se divide nahi kar sakte.',
    );
  });

  it('Output says that a crash is the fault of Jugnu, with what was printed before it', () => {
    const text = textOf(<OutputPanel run={{ status: 'crashed', output: '1\n', error: null }} />);
    expect(text).toContain('1 ✕');
    expect(text).toContain('Jugnu ki apni ghalti');
  });

  it('Problems shows the code and the Roman Urdu message', () => {
    const { diagnostics } = compile('bolo(2 + );');
    expect(textOf(<ProblemsPanel diagnostics={diagnostics} />)).toBe(
      '✕ Error E201 Line 1: Yahan koi value hona chahiye tha, lekin `)` mila.',
    );
  });
});

it('Problems tells a warning apart from an error', () => {
  const { diagnostics } = compile('rakho x = 1;');
  expect(textOf(<ProblemsPanel diagnostics={diagnostics} />)).toBe(
    '⚠ Warning W401 Line 1: `x` kabhi istemal nahi hua.',
  );
});

describe('phaseStatus', () => {
  it('is waiting before the first compile', () => {
    expect(new Set(Object.values(phaseStatus(null)))).toEqual(new Set(['waiting']));
  });

  it('is done for every phase of a correct program', () => {
    expect(new Set(Object.values(phaseStatus(good)))).toEqual(new Set(['done']));
  });

  it('does not show a warning as a failed phase', () => {
    expect(phaseStatus(compile('rakho x = 1;')).meaning).toBe('done');
  });

  it('marks the phase with the error and leaves later phases waiting', () => {
    expect(phaseStatus(compile('bolo(2;'))).toEqual({
      tokens: 'done',
      tree: 'error',
      meaning: 'waiting',
      ir: 'waiting',
      optimize: 'waiting',
      code: 'waiting',
    });
  });
});

it('the page starts with the sample program and nothing compiled', () => {
  const text = textOf(<App />);
  expect(text).toContain('scene factorial(n: number): number');
  expect(text).toContain('Compile dabayein');
  expect(renderToStaticMarkup(<App />)).toContain('<option value="vm" selected="">');
  expect(renderToStaticMarkup(<App />)).toContain('<option value="ur" selected="">');
});

describe('a program with functions and scopes', () => {
  const { semantic: names, ir: blocks } = compile(
    'scene f(a: number, b: text[]) {\n  agar (a > 0) { rakho c = a; bolo(c, b[0]); }\n}\nf(1, ["x"]);',
  );
  if (!names || !blocks) throw new Error('The program should compile');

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

  it('IR shows every function and labels its blocks', () => {
    const text = textOf(<IRPanel ir={blocks} symbols={names.symbols} />);
    expect(text).toContain('<main> t1 = ["x"]');
    expect(text).toContain('f B0: t1 = a > 0 if t1 jump B1 else B2 B1:');
  });
});
