import { makeValue } from '../../../runtime/value';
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
  Type,
} from '../../shared/types';
import type { BytecodeFunction, BytecodeInstr, BytecodeProgram, SimpleOp } from './bytecode';

const NUMBER_OPS: ReadonlyMap<string, SimpleOp> = new Map([
  ['+', 'ADD_I'], ['-', 'SUB_I'], ['*', 'MUL_I'], ['/', 'DIV_I'], ['%', 'MOD_I'],
]);
const DECIMAL_OPS: ReadonlyMap<string, SimpleOp> = new Map([
  ['+', 'ADD_F'], ['-', 'SUB_F'], ['*', 'MUL_F'], ['/', 'DIV_F'],
]);
const COMPARE_OPS: ReadonlyMap<string, SimpleOp> = new Map([
  ['==', 'EQ'], ['!=', 'NE'], ['<', 'LT'], ['<=', 'LE'], ['>', 'GT'], ['>=', 'GE'],
]);
const CAST_OPS: Readonly<Partial<Record<BaseType, SimpleOp>>> = {
  number: 'TO_I',
  decimal: 'TO_F',
  text: 'TO_S',
};

/** Turns three-address code into instructions for the stack machine. */
export function generateBytecode(
  ir: IRProgram,
  symbols: readonly SymbolInfo[],
  spans: ReadonlyMap<NodeId, Span>,
): BytecodeProgram {
  const functionIndexes = new Map(ir.functions.map((fn, index) => [fn.symbolId, index]));
  return {
    functions: ir.functions.map((fn) => generateFunction(fn, symbols, functionIndexes)),
    blame: findBlame(ir, spans),
  };
}

/** SPEC section 7.3: `origins[0]` is the node blamed for a runtime error. */
function findBlame(ir: IRProgram, spans: ReadonlyMap<NodeId, Span>): Map<number, Span> {
  const blame = new Map<number, Span>();
  for (const block of ir.functions.flatMap((fn) => fn.blocks)) {
    for (const { id, origins } of [...block.instrs, block.terminator]) {
      const span = spans.get(origins[0]);
      if (!span) throw new Error(`Compiler bug: instruction ${id} has no origin`);
      blame.set(id, span);
    }
  }
  return blame;
}

function generateFunction(
  fn: IRFunction,
  symbols: readonly SymbolInfo[],
  functionIndexes: ReadonlyMap<SymbolId | null, number>,
): BytecodeFunction {
  const code: BytecodeInstr[] = [];
  const slotNames: string[] = [];
  const slots = new Map<string, number>();

  /** The slot for a temp or variable, which gets the next free one the first time it is seen. */
  function slotFor(place: Dest): number {
    // Two variables can share a name through shadowing, so the symbol id tells them apart.
    const key = place.kind === 'var' ? `v${place.symbolId}` : `t${place.id}`;
    const existing = slots.get(key);
    if (existing !== undefined) return existing;
    const slot = slotNames.push(place.kind === 'var' ? place.name : key) - 1;
    slots.set(key, slot);
    return slot;
  }

  // Parameters take the first slots, in order, which is where CALL puts the arguments.
  for (const symbolId of fn.params) {
    const { name, type } = symbols[symbolId];
    slotFor({ kind: 'var', symbolId, name, type });
  }

  function push(id: number, operand: Operand): void {
    if (operand.kind === 'const') {
      code.push({ id, op: 'PUSH', value: makeValue(operand.type, operand.value) });
    } else {
      code.push({ id, op: 'LOAD', slot: slotFor(operand) });
    }
  }

  function store(id: number, dest: Dest): void {
    code.push({ id, op: 'STORE', slot: slotFor(dest) });
  }

  function generateInstr(instr: Instr | Terminator): void {
    const { id } = instr;
    switch (instr.op) {
      case 'binary':
        push(id, instr.left);
        push(id, instr.right);
        code.push({ id, op: binaryOp(instr.operator, baseTypeOf(instr.left)) });
        store(id, instr.dest);
        return;
      case 'unary': {
        push(id, instr.value);
        const negate = baseTypeOf(instr.value) === 'decimal' ? 'NEG_F' : 'NEG_I';
        code.push({ id, op: instr.operator === 'not' ? 'NOT' : negate });
        store(id, instr.dest);
        return;
      }
      case 'cast': {
        const op = CAST_OPS[instr.to];
        if (!op) throw new Error(`Compiler bug: cannot convert to ${instr.to}`);
        push(id, instr.value);
        code.push({ id, op });
        store(id, instr.dest);
        return;
      }
      case 'copy':
        push(id, instr.value);
        store(id, instr.dest);
        return;
      case 'print':
        for (const arg of instr.args) push(id, arg);
        code.push({ id, op: 'PRINT', count: instr.args.length });
        return;
      case 'return':
        if (instr.value) push(id, instr.value);
        code.push({ id, op: instr.value ? 'RETURN_VALUE' : 'RETURN' });
        return;
      case 'jump':
        code.push({ id, op: 'JUMP', target: instr.target });
        return;
      case 'branch':
        push(id, instr.cond);
        code.push({ id, op: 'JUMP_IF_FALSE', target: instr.ifFalse });
        code.push({ id, op: 'JUMP', target: instr.ifTrue });
        return;
      case 'call': {
        const { name, type } = symbols[instr.fn];
        const index = functionIndexes.get(instr.fn);
        if (index === undefined) throw new Error(`Compiler bug: ${name} has no code`);
        for (const arg of instr.args) push(id, arg);
        code.push({ id, op: 'CALL', fn: index, name, argc: instr.args.length });
        if (instr.dest) store(id, instr.dest);
        // An ignored result would stay on the stack for ever.
        else if (type.kind !== 'void') code.push({ id, op: 'POP' });
        return;
      }
      case 'newArray':
        for (const element of instr.elements) push(id, element);
        code.push({ id, op: 'NEW_ARRAY', count: instr.elements.length });
        store(id, instr.dest);
        return;
      case 'fillArray':
        push(id, instr.size);
        push(id, instr.value);
        code.push({ id, op: 'FILL_ARRAY' });
        store(id, instr.dest);
        return;
      case 'load':
        push(id, instr.array);
        push(id, instr.index);
        code.push({ id, op: 'GET_INDEX' });
        store(id, instr.dest);
        return;
      case 'store':
        push(id, instr.array);
        push(id, instr.index);
        push(id, instr.value);
        code.push({ id, op: 'SET_INDEX' });
        return;
      case 'length':
        push(id, instr.array);
        code.push({ id, op: 'LENGTH' });
        store(id, instr.dest);
        return;
    }
  }

  // A jump can go to a block that has no address yet. So jumps hold block numbers at first, and
  // get real addresses once every block has been placed.
  const addresses = new Map<number, number>();
  for (const block of fn.blocks) {
    addresses.set(block.id, code.length);
    block.instrs.forEach(generateInstr);
    generateInstr(block.terminator);
  }
  for (const instr of code) {
    if (instr.op !== 'JUMP' && instr.op !== 'JUMP_IF_FALSE') continue;
    const address = addresses.get(instr.target);
    if (address === undefined) throw new Error('Compiler bug: a jump to a missing block');
    instr.target = address;
  }
  return { symbolId: fn.symbolId, name: fn.name, slotNames, code };
}

/** One Jugnu operator can need different machine instructions, so the operand type decides. */
function binaryOp(operator: string, operands: BaseType): SimpleOp {
  const arithmetic = operands === 'decimal' ? DECIMAL_OPS : NUMBER_OPS;
  const isJoin = operands === 'text' && operator === '+';
  const op = isJoin ? 'CONCAT' : (COMPARE_OPS.get(operator) ?? arithmetic.get(operator));
  if (!op) throw new Error(`Compiler bug: no instruction for ${operator} on ${operands}`);
  return op;
}

function baseTypeOf(operand: Operand): BaseType {
  const type: Type =
    operand.kind === 'const' ? { kind: 'base', name: operand.type } : operand.type;
  if (type.kind !== 'base') throw new Error('Compiler bug: an operator was used on an array');
  return type.name;
}
