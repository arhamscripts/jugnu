import { generateBytecode } from '../../src/compiler/codegen/vm/generateBytecode';
import { buildIR } from '../../src/compiler/ir/buildIR';
import { lex } from '../../src/compiler/lexer/lexer';
import { optimize } from '../../src/compiler/optimizer/optimize';
import { allNodes } from '../../src/compiler/parser/childNodes';
import { parse } from '../../src/compiler/parser/parser';
import { analyze } from '../../src/compiler/semantic/analyze';
import type { Program } from '../../src/compiler/shared/types';

// Shortcuts for testing one phase on real source code.

export function parseSource(source: string): Program {
  return parse(lex(source).tokens).program;
}

export function buildSource(source: string) {
  const program = parseSource(source);
  const semantic = analyze(program);
  return { program, semantic, ir: buildIR(program, semantic) };
}

export function bytecodeFor(source: string, useOptimizer = false) {
  const { program, semantic, ir } = buildSource(source);
  const spans = new Map(allNodes(program).map((node) => [node.id, node.span]));
  const finalIR = useOptimizer ? optimize(ir, semantic.symbols).ir : ir;
  return generateBytecode(finalIR, semantic.symbols, spans);
}
