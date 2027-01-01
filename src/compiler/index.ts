import type { BytecodeProgram } from './codegen/vm/bytecode';
import { generateBytecode } from './codegen/vm/generateBytecode';
import type { WatLine } from './codegen/wasm/formatModule';
import { generateWasm, type WasmProgram } from './codegen/wasm/generateWasm';
import { buildIR } from './ir/buildIR';
import { lex, type LexResult } from './lexer/lexer';
import { optimize, type OptimizeResult } from './optimizer/optimize';
import { allNodes } from './parser/childNodes';
import { parse } from './parser/parser';
import { analyze } from './semantic/analyze';
import type {
  Diagnostic, IRProgram, NodeId, ParseResult, Program, SemanticResult, Span,
} from './shared/types';

export interface CompileOptions {
  optimize?: boolean; // on by default
  /** A clock in milliseconds, to measure the phases. The compiler has none of its own. */
  now?: () => number;
}

export type Phase = 'tokens' | 'tree' | 'meaning' | 'ir' | 'optimize' | 'code';

/** The result of every phase. A phase that did not run is null. */
export interface CompileResult {
  source: string;
  lexed: LexResult;
  parsed: ParseResult;
  semantic: SemanticResult | null;
  ir: IRProgram | null;
  optimized: OptimizeResult | null;
  bytecode: BytecodeProgram | null;
  wasm: { program: WasmProgram; wat: WatLine[] } | null; // also null if it runs only on the VM
  diagnostics: Diagnostic[]; // from all phases, in source order
  times: Partial<Record<Phase, number>>; // in milliseconds; empty without a clock
}

/** Runs every phase, stopping where SPEC section 7 says later phases cannot continue. */
export function compile(source: string, options: CompileOptions = {}): CompileResult {
  const times: CompileResult['times'] = {};
  const timed = <T>(phase: Phase, run: () => T): T => {
    if (!options.now) return run();
    const start = options.now();
    const output = run();
    times[phase] = options.now() - start;
    return output;
  };

  const lexed = timed('tokens', () => lex(source));
  const parsed = timed('tree', () => parse(lexed.tokens));
  const syntaxErrors = [...lexed.diagnostics, ...parsed.diagnostics];

  // Checking types in a tree with missing parts would report errors the user did not make.
  const semantic = syntaxErrors.length === 0 ? timed('meaning', () => analyze(parsed.program)) : null;
  const diagnostics = [...syntaxErrors, ...(semantic?.diagnostics ?? [])].sort(
    (a, b) => a.span.start - b.span.start,
  );

  const result = { source, lexed, parsed, semantic, diagnostics, times };

  const hasErrors = diagnostics.some((diagnostic) => diagnostic.severity === 'error');
  if (!semantic || hasErrors) {
    return { ...result, ir: null, optimized: null, bytecode: null, wasm: null };
  }

  const ir = timed('ir', () => buildIR(parsed.program, semantic));
  const optimized =
    (options.optimize ?? true) ? timed('optimize', () => optimize(ir, semantic.symbols)) : null;
  const finalIR = optimized?.ir ?? ir;
  const { bytecode, wasm } = timed('code', () => {
    const spans = spansOf(parsed.program);
    return {
      bytecode: generateBytecode(finalIR, semantic.symbols, spans),
      wasm: generateWasm(finalIR, semantic.symbols, spans),
    };
  });
  return { ...result, ir, optimized, bytecode, wasm };
}

/**
 * The bytecode of the program as it was before optimizing, for the step view. It is not part of
 * the result, because most programs are never stepped through. Null for a program with errors.
 */
export function unoptimizedBytecode(result: CompileResult): BytecodeProgram | null {
  const { parsed, semantic, ir } = result;
  return semantic && ir && generateBytecode(ir, semantic.symbols, spansOf(parsed.program));
}

function spansOf(program: Program): Map<NodeId, Span> {
  return new Map(allNodes(program).map((node) => [node.id, node.span]));
}
