import type {
  BytecodeFunction,
  BytecodeInstr,
  BytecodeProgram,
} from '../compiler/codegen/vm/bytecode';
import type { Diagnostic, Span } from '../compiler/shared/types';
import {
  addInt32, divInt32, modInt32, mulInt32, negInt32, subInt32, truncateToInt32,
} from './int32';
import { DEFAULT_LIMITS, type Limits } from './limits';
import { Printer } from './printer';
import { TextBudget } from './textBudget';
import { formatValue, type ArrayValue, type BaseValue, type Value } from './value';

/** What the step view shows after an instruction has run. */
export interface VmState {
  current: BytecodeInstr | null; // runs on the next step; null when the program has ended
  stack: Value[];
  variables: { name: string; value: Value | null }[]; // null until first stored
  frames: string[]; // function names, outermost first
}

/** One instruction in the code of one function. */
export interface Place {
  fn: BytecodeFunction;
  position: number; // index in the function's code
}

interface Frame extends Place {
  // `position` is the next instruction
  slots: (Value | null)[];
}

/** A stack machine: instructions take their inputs from the stack and put results back on it. */
export class Vm {
  error: Diagnostic | null = null; // the runtime error that stopped the program
  /** Which instruction that was, and the machine at that moment, which is gone afterwards. */
  failure: { place: Place; state: VmState } | null = null;
  private readonly stack: Value[] = [];
  private readonly frames: Frame[] = [];

  private readonly limits: Limits;
  private readonly texts: TextBudget;
  private readonly printer: Printer;
  private steps = 0;
  private usedArraySlots = 0;

  constructor(
    private readonly program: BytecodeProgram,
    limits: Partial<Limits> = {},
  ) {
    this.limits = { ...DEFAULT_LIMITS, ...limits };
    this.texts = new TextBudget(this.limits);
    this.printer = new Printer(this.limits);
    this.enter(program.functions[0], []);
  }

  get output(): string {
    return this.printer.output;
  }

  get isFinished(): boolean {
    return this.frames.length === 0;
  }

  /** How many calls are open, with <main> as the first. */
  get depth(): number {
    return this.frames.length;
  }

  get stepCount(): number {
    return this.steps;
  }

  /** The instruction that runs next, or null when the program has ended. */
  get place(): Place | null {
    const frame = this.frames.at(-1);
    return frame ? { fn: frame.fn, position: frame.position } : null;
  }

  /** The source of the instruction that runs next, or null when the program has ended. */
  get currentSpan(): Span | null {
    const frame = this.frames.at(-1);
    return frame ? (this.program.blame.get(frame.fn.code[frame.position].id) ?? null) : null;
  }

  /** A copy of the machine's state. Arrays are not copied, because they can be huge. */
  get state(): VmState {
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

  /**
   * Runs to the end, or for a number of steps if one is given.
   * It skips the snapshots that step() makes, because they are slow.
   */
  run(maxSteps = Infinity): void {
    for (let step = 0; step < maxSteps && !this.isFinished; step++) this.execute();
  }

  /** Runs one instruction and returns a copy of the machine's state. */
  step(): VmState {
    this.execute();
    return this.state;
  }

  private execute(): void {
    const frame = this.frames.at(-1);
    if (!frame) return;
    const instr = frame.fn.code[frame.position++];
    if (++this.steps > this.limits.steps) return this.fail(instr, 'E507');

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

      // The right operand was pushed last, so it comes off first.
      case 'ADD_I': {
        const right = this.popNumber();
        return this.pushNumber(addInt32(this.popNumber(), right));
      }
      case 'SUB_I': {
        const right = this.popNumber();
        return this.pushNumber(subInt32(this.popNumber(), right));
      }
      case 'MUL_I': {
        const right = this.popNumber();
        return this.pushNumber(mulInt32(this.popNumber(), right));
      }
      case 'DIV_I':
      case 'MOD_I': {
        const right = this.popNumber();
        const left = this.popNumber();
        if (right === 0) return this.fail(instr, 'E501');
        return this.pushNumber(instr.op === 'DIV_I' ? divInt32(left, right) : modInt32(left, right));
      }
      case 'NEG_I':
        return this.pushNumber(negInt32(this.popNumber()));

      case 'ADD_F': {
        const right = this.popNumber();
        return this.pushDecimal(this.popNumber() + right);
      }
      case 'SUB_F': {
        const right = this.popNumber();
        return this.pushDecimal(this.popNumber() - right);
      }
      case 'MUL_F': {
        const right = this.popNumber();
        return this.pushDecimal(this.popNumber() * right);
      }
      case 'DIV_F': {
        const right = this.popNumber();
        return this.pushDecimal(this.popNumber() / right);
      }
      case 'NEG_F':
        return this.pushDecimal(-this.popNumber());

      case 'CONCAT': {
        const right = this.popText();
        return this.pushNewText(instr, this.texts.join(this.popText(), right));
      }

      case 'EQ':
      case 'NE': {
        const isEqual = this.popBase().value === this.popBase().value;
        return this.pushYesno(isEqual === (instr.op === 'EQ'));
      }
      case 'LT': {
        const right = this.popNumber();
        return this.pushYesno(this.popNumber() < right);
      }
      case 'LE': {
        const right = this.popNumber();
        return this.pushYesno(this.popNumber() <= right);
      }
      case 'GT': {
        const right = this.popNumber();
        return this.pushYesno(this.popNumber() > right);
      }
      case 'GE': {
        const right = this.popNumber();
        return this.pushYesno(this.popNumber() >= right);
      }
      case 'NOT':
        return this.pushYesno(!this.popYesno());

      case 'TO_I': {
        const value = this.popBase();
        if (typeof value.value !== 'number') throw new Error('Compiler bug: TO_I needs a number');
        const whole = truncateToInt32(value.value);
        if (whole === null) return this.fail(instr, 'E504', { value: formatValue(value) });
        return this.pushNumber(whole);
      }
      case 'TO_F':
        return this.pushDecimal(this.popNumber());
      case 'TO_S':
        return this.pushNewText(instr, this.texts.convert(this.popBase()));

      case 'NEW_ARRAY':
        return this.pushArray(instr, this.popManyBase(instr.count));
      case 'FILL_ARRAY': {
        const value = this.popBase();
        const size = this.popNumber();
        if (size < 0) return this.fail(instr, 'E503', { size: String(size) });
        // Checked before the array is made, so a huge size cannot use up real memory.
        if (!this.hasRoomFor(size)) return this.fail(instr, 'E506');
        return this.pushArray(instr, Array.from({ length: size }, () => value));
      }
      case 'GET_INDEX': {
        const index = this.popNumber();
        const { items } = this.popArray();
        if (!(index >= 0 && index < items.length)) return this.failIndex(instr, index, items.length);
        this.stack.push(items[index]);
        return;
      }
      case 'SET_INDEX': {
        const value = this.popBase();
        const index = this.popNumber();
        const { items } = this.popArray();
        if (!(index >= 0 && index < items.length)) return this.failIndex(instr, index, items.length);
        items[index] = value;
        return;
      }
      case 'LENGTH':
        return this.pushNumber(this.popArray().items.length);

      case 'PRINT': {
        const passed = this.printer.print(this.popManyBase(instr.count).map(formatValue));
        if (passed) this.fail(instr, 'E508', passed);
        return;
      }
      case 'JUMP':
        frame.position = instr.target;
        return;
      case 'JUMP_IF_FALSE':
        if (!this.popYesno()) frame.position = instr.target;
        return;
      case 'POP':
        this.pop();
        return;
      case 'CALL': {
        const depth = this.frames.length - 1;
        const limit = this.limits.callDepth;
        if (depth >= limit) return this.fail(instr, 'E505', { limit: String(limit) });
        return this.enter(this.program.functions[instr.fn], this.popMany(instr.argc));
      }
      case 'RETURN':
      case 'RETURN_VALUE': // the value is already on the stack, which all frames share
        this.frames.pop();
        return;
    }
  }

  /** Starts a function. Its arguments go in the first slots. */
  private enter(fn: BytecodeFunction, args: Value[]): void {
    const slots = fn.slotNames.map((_name, slot) => args[slot] ?? null);
    this.frames.push({ fn, position: 0, slots });
  }

  /** Stops the program with a runtime error, which is the user's mistake and not ours. */
  private fail(instr: BytecodeInstr, code: string, args: Record<string, string> = {}): void {
    const span = this.program.blame.get(instr.id);
    if (!span) throw new Error(`Compiler bug: instruction ${instr.id} has no source position`);
    this.error = { code, severity: 'error', phase: 'runtime', span, args };
    const frame = this.frames.at(-1);
    if (frame) {
      frame.position--; // back from the next instruction to this one
      this.failure = { place: { fn: frame.fn, position: frame.position }, state: this.state };
    }
    this.frames.length = 0;
  }

  private failIndex(instr: BytecodeInstr, index: number, length: number): void {
    this.fail(instr, 'E502', { index: String(index), length: String(length) });
  }

  private hasRoomFor(length: number): boolean {
    return this.usedArraySlots + length + 1 <= this.limits.arraySlots;
  }

  private pushArray(instr: BytecodeInstr, items: BaseValue[]): void {
    if (!this.hasRoomFor(items.length)) return this.fail(instr, 'E506');
    this.usedArraySlots += items.length + 1;
    this.stack.push({ type: 'array', items });
  }

  /** `text` is null if it would have passed a limit. */
  private pushNewText(instr: BytecodeInstr, text: string | null): void {
    if (text === null) return this.fail(instr, 'E509');
    this.stack.push({ type: 'text', value: text });
  }

  private pushNumber(value: number): void {
    this.stack.push({ type: 'number', value });
  }

  private pushDecimal(value: number): void {
    this.stack.push({ type: 'decimal', value });
  }

  private pushYesno(value: boolean): void {
    this.stack.push({ type: 'yesno', value });
  }

  private pop(): Value {
    const value = this.stack.pop();
    if (!value) throw new Error('Compiler bug: took a value from an empty stack');
    return value;
  }

  /** Takes several values off the stack and returns them in the order they were pushed. */
  private popMany(count: number): Value[] {
    return Array.from({ length: count }, () => this.pop()).reverse();
  }

  private popManyBase(count: number): BaseValue[] {
    return Array.from({ length: count }, () => this.popBase()).reverse();
  }

  private popArray(): ArrayValue {
    const value = this.pop();
    if (value.type !== 'array') throw new Error('Compiler bug: expected an array on the stack');
    return value;
  }

  private popBase(): BaseValue {
    const value = this.pop();
    if (value.type === 'array') throw new Error('Compiler bug: an array is not allowed here');
    return value;
  }

  private popNumber(): number {
    const { value } = this.popBase();
    if (typeof value !== 'number') throw new Error('Compiler bug: expected a number on the stack');
    return value;
  }

  private popText(): string {
    const { value } = this.popBase();
    if (typeof value !== 'string') throw new Error('Compiler bug: expected text on the stack');
    return value;
  }

  private popYesno(): boolean {
    const { value } = this.popBase();
    if (typeof value !== 'boolean') throw new Error('Compiler bug: expected yesno on the stack');
    return value;
  }
}
