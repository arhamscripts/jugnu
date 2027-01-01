import { formatValue, type BaseValue } from '../../../runtime/value';
import type { Span, SymbolId } from '../../shared/types';

/** Instructions that work only on the stack, so they need nothing but their name. */
export type SimpleOp =
  | 'ADD_I' | 'SUB_I' | 'MUL_I' | 'DIV_I' | 'MOD_I' | 'NEG_I'
  | 'ADD_F' | 'SUB_F' | 'MUL_F' | 'DIV_F' | 'NEG_F'
  | 'CONCAT'
  | 'EQ' | 'NE' | 'LT' | 'LE' | 'GT' | 'GE' | 'NOT'
  | 'TO_I' | 'TO_F' | 'TO_S'
  | 'FILL_ARRAY' | 'GET_INDEX' | 'SET_INDEX' | 'LENGTH'
  | 'POP' | 'RETURN' | 'RETURN_VALUE';

/** One VM instruction. `id` is the IR instruction it came from, which click-to-trace follows. */
export type BytecodeInstr = { id: number } & (
  | { op: SimpleOp }
  | { op: 'PUSH'; value: BaseValue }
  | { op: 'LOAD'; slot: number }
  | { op: 'STORE'; slot: number }
  | { op: 'PRINT' | 'NEW_ARRAY'; count: number }
  | { op: 'CALL'; fn: number; name: string; argc: number } // fn is an index in `functions`
  | { op: 'JUMP' | 'JUMP_IF_FALSE'; target: number } // an index in the function's code
);

export interface BytecodeFunction {
  symbolId: SymbolId | null; // null only for top-level code
  name: string;
  slotNames: string[]; // what each slot holds, for display
  code: BytecodeInstr[];
}

export interface BytecodeProgram {
  functions: BytecodeFunction[]; // functions[0] is <main>
  blame: ReadonlyMap<number, Span>; // instruction id to the source a runtime error points at
}

export function formatBytecode(instr: BytecodeInstr): string {
  if ('value' in instr) {
    const text = formatValue(instr.value);
    return `PUSH ${instr.value.type === 'text' ? JSON.stringify(text) : text}`;
  }
  if ('slot' in instr) return `${instr.op} ${instr.slot}`;
  if ('count' in instr) return `${instr.op} ${instr.count}`;
  if ('argc' in instr) return `CALL ${instr.name} ${instr.argc}`;
  if ('target' in instr) return `${instr.op} ${instr.target}`;
  return instr.op;
}
