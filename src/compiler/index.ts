import type { BytecodeProgram } from './codegen/vm/bytecode';
import { generateBytecode } from './codegen/vm/generateBytecode';
import { buildIR } from './ir/buildIR';
import { lex, type LexResult } from './lexer/lexer';
import { optimize, type OptimizeResult } from './optimizer/optimize';
import { allNodes } from './parser/childNodes';
import { parse } from './parser/parser';
import { analyze } from './semantic/analyze';
import type { Diagnostic, IRProgram, ParseResult, SemanticResult } from './shared/types';

export interface CompileOptions {
  optimize?: boolean; // on by default
}

/** The result of every phase. A phase that did not run is null. */
export interface CompileResult {
  source: string;
  lexed: LexResult;
  parsed: ParseResult;
  semantic: SemanticResult | null;
  ir: IRProgram | null;
  optimized: OptimizeResult | null;
  bytecode: BytecodeProgram | null;
  diagnostics: Diagnostic[]; // from all phases, in source order
}

/** Runs every phase, stopping where SPEC section 7 says later phases cannot continue. */
export function compile(source: string, options: CompileOptions = {}): CompileResult {
  const lexed = lex(source);
  const parsed = parse(lexed.tokens);
  const syntaxErrors = [...lexed.diagnostics, ...parsed.diagnostics];

  // Checking types in a tree with missing parts would report errors the user did not make.
  const semantic = syntaxErrors.length === 0 ? analyze(parsed.program) : null;
  const diagnostics = [...syntaxErrors, ...(semantic?.diagnostics ?? [])].sort(
    (a, b) => a.span.start - b.span.start,
  );

  const hasErrors = diagnostics.some((diagnostic) => diagnostic.severity === 'error');
  const ir = semantic && !hasErrors ? buildIR(parsed.program, semantic) : null;
  const optimized = ir && (options.optimize ?? true) ? optimize(ir) : null;
  const finalIR = optimized?.ir ?? ir;
  const spans = new Map(allNodes(parsed.program).map((node) => [node.id, node.span]));
  const bytecode = finalIR && generateBytecode(finalIR, spans);

  return { source, lexed, parsed, semantic, ir, optimized, bytecode, diagnostics };
}
