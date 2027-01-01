import type { Value } from '../../../runtime/value';
import type { SymbolId } from '../../shared/types';

/** One VM instruction. `id` is the IR instruction it came from, which click-to-trace follows. */
export type BytecodeInstr = { id: number } & (
  | { op: 'PUSH'; value: Value }
  | { op: 'LOAD'; slot: number }
  | { op: 'STORE'; slot: number }
  | { op: 'ADD_I' }
  | { op: 'PRINT'; count: number }
  | { op: 'RETURN' }
);

export interface BytecodeFunction {
  symbolId: SymbolId | null; // null only for top-level code
  name: string;
  slotNames: string[]; // what each slot holds, for display
  code: BytecodeInstr[];
}

export interface BytecodeProgram {
  functions: BytecodeFunction[]; // functions[0] is <main>
}

export function formatBytecode(instr: BytecodeInstr): string {
  switch (instr.op) {
    case 'PUSH':
      return `PUSH ${String(instr.value.value)}`;
    case 'LOAD':
    case 'STORE':
      return `${instr.op} ${instr.slot}`;
    case 'PRINT':
      return `PRINT ${instr.count}`;
    case 'ADD_I':
    case 'RETURN':
      return instr.op;
  }
}
