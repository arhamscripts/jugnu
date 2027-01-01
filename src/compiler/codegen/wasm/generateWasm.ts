import { operandType, placeKey } from '../../ir/operands';
import type {
  BaseType,
  Dest,
  Instr,
  IRFunction,
  IRProgram,
  NodeId,
  Operand,
  Span,
  SymbolId,
  SymbolInfo,
  Terminator,
} from '../../shared/types';
import { encodeModule } from './encodeModule';
import { formatModule, type WatLine } from './formatModule';
import {
  call, ELEMENTS_OFFSET, float, get, GLOBALS, HELPERS, HOST_IMPORTS, int, MEMORY_PAGES, set,
} from './helpers';
import type { SimpleOp, TracedInstr, ValueType, WasmFunction, WasmInstr, WasmModule } from './module';
import { shareLocals, valueTypeOf } from './shareLocals';

/** What the worker needs to run the program. */
export interface WasmProgram {
  binary: Uint8Array<ArrayBuffer>;
  texts: string[]; // the program's text literals, which are the first entries of the string table
  blame: ReadonlyMap<NodeId, Span>; // the nodes a runtime error can point at
}

const MAIN = '<main>';
const NEXT = 'next'; // label of the loop that selects the next block
const BLOCK_LOCAL = '.block'; // no Jugnu name has a dot, so these cannot clash with one
const ARRAY_LOCAL = '.array';

const NUMBER_OPS: ReadonlyMap<string, SimpleOp> = new Map([
  ['+', 'i32.add'], ['-', 'i32.sub'], ['*', 'i32.mul'],
  ['==', 'i32.eq'], ['!=', 'i32.ne'],
  ['<', 'i32.lt_s'], ['<=', 'i32.le_s'], ['>', 'i32.gt_s'], ['>=', 'i32.ge_s'],
]);
const DECIMAL_OPS: ReadonlyMap<string, SimpleOp> = new Map([
  ['+', 'f64.add'], ['-', 'f64.sub'], ['*', 'f64.mul'], ['/', 'f64.div'],
  ['==', 'f64.eq'], ['!=', 'f64.ne'],
  ['<', 'f64.lt'], ['<=', 'f64.le'], ['>', 'f64.gt'], ['>=', 'f64.ge'],
]);
const PRINT: Readonly<Record<BaseType, string>> = {
  number: 'host.printNumber',
  decimal: 'host.printDecimal',
  text: 'host.printText',
  yesno: 'host.printYesno',
};
const TO_TEXT: Readonly<Record<BaseType, string>> = {
  number: 'host.numberToText',
  decimal: 'host.decimalToText',
  text: 'host.textToText',
  yesno: 'host.yesnoToText',
};

/**
 * Turns the IR into a WebAssembly module, as a binary to run and as WAT to read. Returns null
 * for a program that is too big for WebAssembly, which then runs only on the VM.
 */
export function generateWasm(
  ir: IRProgram,
  symbols: readonly SymbolInfo[],
  spans: ReadonlyMap<NodeId, Span>,
): { program: WasmProgram; wat: WatLine[] } | null {
  const texts = new Map<string, number>(); // literal to its handle
  const functions = ir.functions.map((fn) => new FunctionGenerator(fn, symbols, texts).generate());
  const module = withWhatItNeeds(functions);
  const binary = encodeModule(module);
  if (!binary) return null;
  return {
    program: { binary, texts: [...texts.keys()], blame: findBlame(ir, spans) },
    wat: formatModule(module),
  };
}

/** Adds only the helpers and imports that are used, so small programs stay easy to read. */
function withWhatItNeeds(functions: WasmFunction[]): WasmModule {
  const needed = new Set<string>();
  const addCalls = ({ code }: WasmFunction) => {
    for (const instr of code) {
      if (instr.op !== 'call' || needed.has(instr.fn)) continue;
      needed.add(instr.fn);
      const helper = HELPERS.find(({ name }) => name === instr.fn);
      if (helper) addCalls(helper);
    }
  };
  functions.forEach(addCalls);
  return {
    imports: HOST_IMPORTS.filter(({ name }) => needed.has(`host.${name}`)),
    memoryPages: MEMORY_PAGES,
    globals: GLOBALS,
    functions: [...functions, ...HELPERS.filter(({ name }) => needed.has(name))],
    exports: [
      { name: 'main', kind: 'function', item: MAIN },
      { name: 'lastCall', kind: 'global', item: 'lastCall' },
      { name: 'depth', kind: 'global', item: 'depth' },
    ],
  };
}

function findBlame(ir: IRProgram, spans: ReadonlyMap<NodeId, Span>): Map<NodeId, Span> {
  const blame = new Map<NodeId, Span>();
  for (const block of ir.functions.flatMap((fn) => fn.blocks)) {
    for (const { origins } of [...block.instrs, block.terminator]) {
      const span = spans.get(origins[0]);
      if (!span) throw new Error(`Compiler bug: node ${origins[0]} has no source position`);
      blame.set(origins[0], span);
    }
  }
  return blame;
}

class FunctionGenerator {
  private readonly code: TracedInstr[] = [];
  private currentId: number | null = null; // the IR instruction being translated
  private currentNode: NodeId = 0; // blamed if it fails
  private readonly blockNumbers: ReadonlyMap<number, number>;
  private readonly temps: ReturnType<typeof shareLocals>;
  private readonly variables = new Map<SymbolId, { name: string; type: ValueType }>();
  private usesArrayLocal = false;

  constructor(
    private readonly fn: IRFunction,
    private readonly symbols: readonly SymbolInfo[],
    private readonly texts: Map<string, number>,
  ) {
    this.blockNumbers = new Map(fn.blocks.map(({ id }, number) => [id, number]));
    this.temps = shareLocals(fn);
  }

  generate(): WasmFunction {
    const { fn, symbols } = this;
    const params = fn.params.map((symbolId) => {
      const { name, type } = symbols[symbolId];
      return this.variable({ kind: 'var', symbolId, name, type });
    });
    const [first] = fn.blocks;
    const isStraight = fn.blocks.length === 1 && first.terminator.op === 'return';
    if (isStraight) this.generateBlock(0);
    else this.generateDispatch();

    const returnType = fn.symbolId === null ? null : symbols[fn.symbolId].type;
    const returnsDecimal = returnType?.kind === 'base' && returnType.name === 'decimal';
    const returnsNothing = returnType === null || returnType.kind === 'void';
    return {
      name: fn.name,
      params,
      result: returnsNothing ? null : returnsDecimal ? 'f64' : 'i32',
      locals: [
        ...[...this.variables.values()].slice(params.length),
        ...this.temps.locals,
        ...(isStraight ? [] : [{ name: BLOCK_LOCAL, type: 'i32' as const }]),
        ...(this.usesArrayLocal ? [{ name: ARRAY_LOCAL, type: 'i32' as const }] : []),
      ],
      code: this.code,
    };
  }

  /**
   * WebAssembly cannot jump to any place, only out of a block or back to the start of a loop.
   * So one loop goes around all the code, and `br_table` jumps to the block whose number is in
   * a local. Each `block` ends right before the code of its basic block:
   *
   *     loop  block B1  block B0  br_table  end  code of B0  end  code of B1  end
   */
  private generateDispatch(): void {
    const labels = this.fn.blocks.map(({ id }) => `B${id}`);
    this.emit({ op: 'loop', label: NEXT });
    for (const label of labels.toReversed()) this.emit({ op: 'block', label });
    this.emit(get(BLOCK_LOCAL), { op: 'br_table', labels });
    this.fn.blocks.forEach((_block, number) => {
      this.emit({ op: 'end' });
      this.generateBlock(number);
      this.currentId = null;
    });
    // Every block ends with a jump or a return, so nothing gets here.
    this.emit({ op: 'end' }, { op: 'unreachable' });
  }

  private generateBlock(number: number): void {
    const { instrs, terminator } = this.fn.blocks[number];
    for (const instr of instrs) {
      this.startInstr(instr);
      this.generateInstr(instr);
    }
    this.startInstr(terminator);
    this.generateTerminator(terminator);
  }

  private startInstr({ id, origins }: Instr | Terminator): void {
    this.currentId = id;
    this.currentNode = origins[0];
  }

  private generateTerminator(terminator: Terminator): void {
    switch (terminator.op) {
      case 'return':
        if (terminator.value) this.push(terminator.value);
        return this.emit({ op: 'return' });
      case 'jump':
        this.emit(this.blockNumber(terminator.target));
        return this.switchBlock();
      case 'branch':
        // select takes the first value if the condition is 1, and the second if it is 0.
        this.emit(this.blockNumber(terminator.ifTrue), this.blockNumber(terminator.ifFalse));
        this.push(terminator.cond);
        this.emit({ op: 'select' });
        return this.switchBlock();
    }
  }

  private blockNumber(id: number): WasmInstr {
    const number = this.blockNumbers.get(id);
    if (number === undefined) throw new Error('Compiler bug: a jump to a missing block');
    return int(number, `B${id}`);
  }

  private switchBlock(): void {
    this.emit(set(BLOCK_LOCAL), this.node(), call('jugnu.tick'), { op: 'br', label: NEXT });
  }

  private generateInstr(instr: Instr): void {
    switch (instr.op) {
      case 'binary':
        this.push(instr.left, instr.right);
        this.emitBinary(instr.operator, baseTypeOf(instr.left));
        return this.store(instr.dest);
      case 'unary':
        if (instr.operator === 'not') {
          this.push(instr.value);
          this.emit({ op: 'i32.eqz' });
        } else if (valueTypeOf(instr.value) === 'f64') {
          this.push(instr.value);
          this.emit({ op: 'f64.neg' });
        } else {
          this.emit(int(0)); // there is no i32.neg
          this.push(instr.value);
          this.emit({ op: 'i32.sub' });
        }
        return this.store(instr.dest);
      case 'copy':
        this.push(instr.value);
        return this.store(instr.dest);
      case 'cast':
        this.push(instr.value);
        this.emitCast(instr.to, baseTypeOf(instr.value));
        return this.store(instr.dest);
      case 'call': {
        const { name, type } = this.symbols[instr.fn];
        this.push(...instr.args);
        this.emit(this.node(), call('jugnu.enterCall'), call(name), call('jugnu.leaveCall'));
        if (instr.dest) return this.store(instr.dest);
        if (type.kind !== 'void') this.emit({ op: 'drop' });
        return;
      }
      case 'print':
        for (const arg of instr.args) {
          this.push(arg);
          this.emit(call(PRINT[baseTypeOf(arg)]));
        }
        return this.emit(this.node(), call('host.printEnd'));
      case 'newArray':
        // The result may share its local with an element, so build the array in another one.
        this.usesArrayLocal = true;
        this.emit(int(instr.elements.length), this.node(), call('jugnu.newArray'));
        this.emit(set(ARRAY_LOCAL));
        instr.elements.forEach((element, index) => {
          this.emit(get(ARRAY_LOCAL));
          this.push(element);
          const offset = ELEMENTS_OFFSET * (index + 1);
          this.emit({ op: `${valueTypeOf(element)}.store`, offset });
        });
        this.emit(get(ARRAY_LOCAL));
        return this.store(instr.dest);
      case 'fillArray': {
        this.push(instr.size, instr.value);
        const fill = valueTypeOf(instr.value) === 'f64' ? 'jugnu.fillF64' : 'jugnu.fillI32';
        this.emit(this.node(), call(fill));
        return this.store(instr.dest);
      }
      case 'load':
        this.pushAddress(instr.array, instr.index);
        this.emit({ op: `${valueTypeOf(instr.dest)}.load`, offset: ELEMENTS_OFFSET });
        return this.store(instr.dest);
      case 'store':
        this.pushAddress(instr.array, instr.index);
        this.push(instr.value);
        return this.emit({ op: `${valueTypeOf(instr.value)}.store`, offset: ELEMENTS_OFFSET });
      case 'length':
        this.push(instr.array);
        this.emit({ op: 'i32.load', offset: 0 });
        return this.store(instr.dest);
    }
  }

  private emitBinary(operator: string, operands: BaseType): void {
    if (operands === 'text') {
      if (operator === '+') return this.emit(this.node(), call('host.join'));
      this.emit(call('host.textEqual'));
      if (operator === '!=') this.emit({ op: 'i32.eqz' });
      return;
    }
    if (operands === 'number' && operator === '/') {
      return this.emit(this.node(), call('jugnu.divide'));
    }
    if (operands === 'number' && operator === '%') {
      return this.emit(this.node(), call('jugnu.remainder'));
    }
    const op = (operands === 'decimal' ? DECIMAL_OPS : NUMBER_OPS).get(operator);
    if (!op) throw new Error(`Compiler bug: no instruction for ${operator} on ${operands}`);
    this.emit({ op });
  }

  private emitCast(to: BaseType, from: BaseType): void {
    if (to === 'text') return this.emit(this.node(), call(TO_TEXT[from]));
    if (to === from) return;
    if (to === 'decimal') return this.emit({ op: 'f64.convert_i32_s' });
    this.emit(this.node(), call('jugnu.toNumber'));
  }

  private pushAddress(array: Operand, index: Operand): void {
    this.push(array, index);
    this.emit(this.node(), call('jugnu.element'));
  }

  // ---- Helpers ----

  private push(...operands: Operand[]): void {
    for (const operand of operands) {
      this.emit(operand.kind === 'const' ? this.constant(operand) : get(this.localOf(operand)));
    }
  }

  private constant({ type, value }: Extract<Operand, { kind: 'const' }>): WasmInstr {
    if (typeof value === 'number') return type === 'decimal' ? float(value) : int(value);
    if (typeof value === 'boolean') return int(value ? 1 : 0, value ? 'sahi' : 'galat');
    const handle = this.texts.get(value) ?? this.texts.size;
    this.texts.set(value, handle);
    return int(handle, JSON.stringify(value));
  }

  private store(dest: Dest): void {
    this.emit(set(this.localOf(dest)));
  }

  private localOf(place: Dest): string {
    if (place.kind === 'var') return this.variable(place).name;
    const local = this.temps.localOf.get(placeKey(place));
    if (local === undefined) throw new Error(`Compiler bug: t${place.id} has no local`);
    return local;
  }

  /** A variable's local. A second variable called `x`, after shadowing, becomes `x.2`. */
  private variable(place: Extract<Dest, { kind: 'var' }>): { name: string; type: ValueType } {
    const existing = this.variables.get(place.symbolId);
    if (existing) return existing;
    const taken = new Set([...this.variables.values()].map(({ name }) => name));
    let name = place.name;
    for (let number = 2; taken.has(name); number++) name = `${place.name}.${number}`;
    const local = { name, type: valueTypeOf(place) };
    this.variables.set(place.symbolId, local);
    return local;
  }

  /** The source node that a helper or host function blames if it fails. */
  private node(): WasmInstr {
    return int(this.currentNode, 'node');
  }

  private emit(...instrs: WasmInstr[]): void {
    for (const instr of instrs) this.code.push({ ...instr, id: this.currentId });
  }
}

function baseTypeOf(operand: Operand): BaseType {
  const type = operandType(operand);
  if (type.kind !== 'base') throw new Error('Compiler bug: an operator was used on an array');
  return type.name;
}
