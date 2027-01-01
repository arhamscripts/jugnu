import type {
  BytecodeFunction,
  BytecodeInstr,
  BytecodeProgram,
} from '../compiler/codegen/vm/bytecode';
import { addInt32 } from './int32';
import { formatValue, type Value } from './value';

/** What the step view shows after an instruction has run. */
export interface VmState {
  current: BytecodeInstr | null; // runs on the next step; null when the program has ended
  stack: Value[];
  variables: { name: string; value: Value | null }[]; // null until first stored
  frames: string[]; // function names, outermost first
}

interface Frame {
  fn: BytecodeFunction;
  position: number; // index of the next instruction
  slots: (Value | null)[];
}

/** A stack machine: instructions take their inputs from the stack and put results back on it. */
export class Vm {
  output = '';
  private readonly stack: Value[] = [];
  private readonly frames: Frame[] = [];

  constructor(program: BytecodeProgram) {
    const main = program.functions[0];
    this.frames.push({ fn: main, position: 0, slots: main.slotNames.map(() => null) });
  }

  /** Runs to the end. It skips the snapshots that step() makes, because they are slow. */
  run(): void {
    while (this.frames.length > 0) this.execute();
  }

  /** Runs one instruction and returns a copy of the machine's state. */
  step(): VmState {
    this.execute();
    const frame = this.frames.at(-1);
    return {
      current: frame ? frame.fn.code[frame.position] : null,
      stack: [...this.stack],
      variables: frame
        ? frame.fn.slotNames.map((name, slot) => ({ name, value: frame.slots[slot] }))
        : [],
      frames: this.frames.map(({ fn }) => fn.name),
    };
  }

  private execute(): void {
    const frame = this.frames.at(-1);
    if (!frame) return;
    const instr = frame.fn.code[frame.position++];

    switch (instr.op) {
      case 'PUSH':
        this.stack.push(instr.value);
        return;
      case 'LOAD': {
        const value = frame.slots[instr.slot];
        if (!value) throw new Error(`Compiler bug: slot ${instr.slot} is read before it is set`);
        this.stack.push(value);
        return;
      }
      case 'STORE':
        frame.slots[instr.slot] = this.pop();
        return;
      case 'ADD_I': {
        // The right operand was pushed last, so it comes off first.
        const right = this.popNumber();
        const left = this.popNumber();
        this.stack.push({ type: 'number', value: addInt32(left, right) });
        return;
      }
      case 'PRINT': {
        const values = Array.from({ length: instr.count }, () => this.pop()).reverse();
        this.output += `${values.map(formatValue).join(' ')}\n`;
        return;
      }
      case 'RETURN':
        this.frames.pop();
        return;
    }
  }

  private pop(): Value {
    const value = this.stack.pop();
    if (!value) throw new Error('Compiler bug: took a value from an empty stack');
    return value;
  }

  private popNumber(): number {
    const { value } = this.pop();
    if (typeof value !== 'number') throw new Error('Compiler bug: expected a number on the stack');
    return value;
  }
}
