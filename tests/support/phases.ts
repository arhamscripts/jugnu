import { generateBytecode } from '../../src/compiler/codegen/vm/generateBytecode';
import { buildIR } from '../../src/compiler/ir/buildIR';
import { lex } from '../../src/compiler/lexer/lexer';
import { allNodes } from '../../src/compiler/parser/childNodes';
import { parse } from '../../src/compiler/parser/parser';
import { analyze } from '../../src/compiler/semantic/analyze';
import type { IRProgram, Program } from '../../src/compiler/shared/types';

// Shortcuts for testing one phase on real source code.

export function parseSource(source: string): Program {
  return parse(lex(source).tokens).program;
}

export function buildSource(source: string) {
  const program = parseSource(source);
  const semantic = analyze(program);
  return { program, semantic, ir: buildIR(program, semantic) };
}

export function bytecodeFor(program: Program, ir: IRProgram) {
  return generateBytecode(ir, new Map(allNodes(program).map((node) => [node.id, node.span])));
}
