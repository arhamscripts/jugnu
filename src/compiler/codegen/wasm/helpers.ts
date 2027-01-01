import { DEFAULT_LIMITS } from '../../../runtime/limits';
import type { Signature, ValueType, WasmFunction, WasmInstr, WasmModule } from './module';

// Short ways to write instructions.
export const get = (local: string): WasmInstr => ({ op: 'local.get', local });
export const set = (local: string): WasmInstr => ({ op: 'local.set', local });
export const int = (value: number, note?: string): WasmInstr => ({ op: 'i32.const', value, note });
export const float = (value: number): WasmInstr => ({ op: 'f64.const', value });
export const call = (fn: string): WasmInstr => ({ op: 'call', fn });
const getGlobal = (global: string): WasmInstr => ({ op: 'global.get', global });
const setGlobal = (global: string): WasmInstr => ({ op: 'global.set', global });

const SWITCHES_BETWEEN_CHECKPOINTS = 1_000_000; // SPEC section 7.6
const SLOT_BYTES = 8;
const PAGE_BYTES = 65_536;
export const MEMORY_PAGES = Math.ceil((DEFAULT_LIMITS.arraySlots * SLOT_BYTES) / PAGE_BYTES);
export const ELEMENTS_OFFSET = SLOT_BYTES; // the header comes first

/** What the module needs from JavaScript. WasmHost has a function for each. */
export const HOST_IMPORTS: readonly Signature[] = [
  { name: 'trap', params: ['i32', 'i32', 'f64', 'f64'], result: null },
  { name: 'checkpoint', params: ['i32'], result: null },
  { name: 'printNumber', params: ['i32'], result: null },
  { name: 'printDecimal', params: ['f64'], result: null },
  { name: 'printText', params: ['i32'], result: null },
  { name: 'printYesno', params: ['i32'], result: null },
  { name: 'printEnd', params: ['i32'], result: null },
  { name: 'join', params: ['i32', 'i32', 'i32'], result: 'i32' },
  { name: 'textEqual', params: ['i32', 'i32'], result: 'i32' },
  { name: 'numberToText', params: ['i32', 'i32'], result: 'i32' },
  { name: 'decimalToText', params: ['f64', 'i32'], result: 'i32' },
  { name: 'textToText', params: ['i32', 'i32'], result: 'i32' },
  { name: 'yesnoToText', params: ['i32', 'i32'], result: 'i32' },
];

export const GLOBALS: WasmModule['globals'] = [
  { name: 'depth', initial: 0 }, // of nested calls, without <main>
  { name: 'lastCall', initial: 0 }, // node id, in case the browser's own stack runs out
  { name: 'switchesLeft', initial: SWITCHES_BETWEEN_CHECKPOINTS },
  { name: 'nextFree', initial: 0 }, // address of the next array
];

/** Stops the program. `node` is a parameter of every helper that can fail. */
function trapIf(condition: WasmInstr[], code: number, details: WasmInstr[] = []): WasmInstr[] {
  const unused = Array.from({ length: 2 - countValues(details) }, () => float(0));
  return [
    ...condition, { op: 'if' },
    int(code), get('node'), ...details, ...unused, call('host.trap'),
    { op: 'end' },
  ];
}

/** Each detail is pushed as a whole number and then converted, so counting those is enough. */
function countValues(details: WasmInstr[]): number {
  return details.filter(({ op }) => op === 'f64.convert_i32_s').length;
}

const asFloat: WasmInstr = { op: 'f64.convert_i32_s' };
const length: WasmInstr = { op: 'i32.load', offset: 0 };
const add: WasmInstr = { op: 'i32.add' };
const subtract: WasmInstr = { op: 'i32.sub' };
const multiply: WasmInstr = { op: 'i32.mul' };
const not: WasmInstr = { op: 'i32.eqz' };

function helper(
  name: string,
  params: Record<string, ValueType>,
  result: ValueType | null,
  code: WasmInstr[],
  locals: string[] = [],
): WasmFunction {
  return {
    name: `jugnu.${name}`, // no Jugnu name has a dot, so this cannot clash with one
    params: Object.entries(params).map(([param, type]) => ({ name: param, type })),
    result,
    locals: locals.map((local) => ({ name: local, type: 'i32' })),
    code: code.map((instr) => ({ ...instr, id: null })),
  };
}

const fill = (name: string, type: ValueType) =>
  helper(name, { size: 'i32', value: type, node: 'i32' }, 'i32', [
    ...trapIf([get('size'), int(0), { op: 'i32.lt_s' }], 503, [get('size'), asFloat]),
    get('size'), get('node'), call('jugnu.newArray'), set('array'),
    get('array'), set('slot'),
    { op: 'block', label: 'done' },
    { op: 'loop', label: 'again' },
    get('slot'), int(SLOT_BYTES), add, set('slot'),
    get('slot'), getGlobal('nextFree'), { op: 'i32.eq' },
    { op: 'if' }, { op: 'br', label: 'done' }, { op: 'end' },
    get('slot'), get('value'), { op: `${type}.store`, offset: 0 },
    { op: 'br', label: 'again' },
    { op: 'end' },
    { op: 'end' },
    get('array'),
  ], ['array', 'slot']);

/** Work that needs more than one or two instructions, written once instead of at every use. */
export const HELPERS: readonly WasmFunction[] = [
  // Counts block switches and calls. An endless loop always does one of the two.
  helper('tick', { node: 'i32' }, null, [
    getGlobal('switchesLeft'), int(1), subtract, setGlobal('switchesLeft'),
    getGlobal('switchesLeft'), not, { op: 'if' },
    int(SWITCHES_BETWEEN_CHECKPOINTS), setGlobal('switchesLeft'),
    get('node'), call('host.checkpoint'),
    { op: 'end' },
  ]),
  helper('enterCall', { node: 'i32' }, null, [
    ...trapIf([getGlobal('depth'), int(DEFAULT_LIMITS.callDepth), { op: 'i32.ge_s' }], 505),
    getGlobal('depth'), int(1), add, setGlobal('depth'),
    get('node'), setGlobal('lastCall'),
    get('node'), call('jugnu.tick'),
  ]),
  helper('leaveCall', {}, null, [getGlobal('depth'), int(1), subtract, setGlobal('depth')]),

  helper('divide', { left: 'i32', right: 'i32', node: 'i32' }, 'i32', [
    ...trapIf([get('right'), not], 501),
    // -2147483648 / -1 does not fit, and i32.div_s would stop the program. Jugnu wraps.
    get('right'), int(-1), { op: 'i32.eq' }, { op: 'if' },
    int(0), get('left'), subtract, { op: 'return' },
    { op: 'end' },
    get('left'), get('right'), { op: 'i32.div_s' },
  ]),
  helper('remainder', { left: 'i32', right: 'i32', node: 'i32' }, 'i32', [
    ...trapIf([get('right'), not], 501),
    get('left'), get('right'), { op: 'i32.rem_s' },
  ]),
  helper('toNumber', { value: 'f64', node: 'i32' }, 'i32', [
    // Written as "not inside the range", because every comparison with NaN is false.
    get('value'), float(2147483648), { op: 'f64.lt' },
    get('value'), float(-2147483649), { op: 'f64.gt' },
    multiply, not, { op: 'if' },
    int(504), get('node'), get('value'), float(0), call('host.trap'),
    { op: 'end' },
    get('value'), { op: 'i32.trunc_f64_s' },
  ]),

  helper('newArray', { length: 'i32', node: 'i32' }, 'i32', [
    getGlobal('nextFree'), set('array'),
    // The same as used + length + 1 > limit, but it cannot overflow for a huge length.
    ...trapIf([
      get('length'),
      int(DEFAULT_LIMITS.arraySlots), get('array'), int(SLOT_BYTES), { op: 'i32.div_s' }, subtract,
      { op: 'i32.ge_s' },
    ], 506),
    get('array'), get('length'), { op: 'i32.store', offset: 0 },
    get('array'), get('length'), int(1), add, int(SLOT_BYTES), multiply, add, setGlobal('nextFree'),
    get('array'),
  ], ['array']),
  fill('fillI32', 'i32'),
  fill('fillF64', 'f64'),
  // The address of a[index], without the header.
  helper('element', { array: 'i32', index: 'i32', node: 'i32' }, 'i32', [
    // Unsigned, so a negative index counts as a huge one and one check is enough.
    ...trapIf(
      [get('index'), get('array'), length, { op: 'i32.lt_u' }, not],
      502,
      [get('index'), asFloat, get('array'), length, asFloat],
    ),
    get('array'), get('index'), int(SLOT_BYTES), multiply, add,
  ]),
];
