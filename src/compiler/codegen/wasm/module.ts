// A WebAssembly module as data. encodeModule turns it into the binary and formatModule into
// WAT. Both start from the same instructions, so the text always matches what runs.

export type ValueType = 'i32' | 'f64';

/** Instructions that take everything from the stack, with their opcodes. */
export const SIMPLE_OPCODES = {
  unreachable: 0x00, else: 0x05, end: 0x0b, return: 0x0f, drop: 0x1a, select: 0x1b,
  'i32.eqz': 0x45, 'i32.eq': 0x46, 'i32.ne': 0x47,
  'i32.lt_s': 0x48, 'i32.lt_u': 0x49, 'i32.gt_s': 0x4a, 'i32.le_s': 0x4c, 'i32.ge_s': 0x4e,
  'f64.eq': 0x61, 'f64.ne': 0x62, 'f64.lt': 0x63, 'f64.gt': 0x64, 'f64.le': 0x65, 'f64.ge': 0x66,
  'i32.add': 0x6a, 'i32.sub': 0x6b, 'i32.mul': 0x6c, 'i32.div_s': 0x6d, 'i32.rem_s': 0x6f,
  'f64.neg': 0x9a, 'f64.add': 0xa0, 'f64.sub': 0xa1, 'f64.mul': 0xa2, 'f64.div': 0xa3,
  'i32.trunc_f64_s': 0xaa, 'f64.convert_i32_s': 0xb7,
} as const;

export type SimpleOp = keyof typeof SIMPLE_OPCODES;

export function isSimple(instr: WasmInstr): instr is { op: SimpleOp } {
  return Object.hasOwn(SIMPLE_OPCODES, instr.op);
}

/** Functions, locals, globals and labels are names here. The encoder turns them into numbers. */
export type WasmInstr =
  | { op: SimpleOp }
  | { op: 'i32.const' | 'f64.const'; value: number; note?: string } // the note is for WAT only
  | { op: 'local.get' | 'local.set'; local: string }
  | { op: 'global.get' | 'global.set'; global: string }
  | { op: 'call'; fn: string }
  | { op: 'block' | 'loop'; label: string }
  | { op: 'if' }
  | { op: 'br'; label: string }
  | { op: 'br_table'; labels: string[] } // the last one is also the default
  | { op: 'i32.load' | 'i32.store' | 'f64.load' | 'f64.store'; offset: number };

/** `id` is the IR instruction it came from, or null for code that no instruction asked for. */
export type TracedInstr = WasmInstr & { id: number | null };

export interface Signature {
  name: string;
  params: ValueType[];
  result: ValueType | null;
}

export interface WasmFunction {
  name: string;
  params: { name: string; type: ValueType }[];
  result: ValueType | null;
  locals: { name: string; type: ValueType }[]; // without the parameters
  code: TracedInstr[];
}

export interface WasmModule {
  imports: Signature[]; // from the module "host"; code calls `trap` by the name `host.trap`
  memoryPages: number; // of 64 KiB
  globals: { name: string; initial: number }[]; // all are changeable i32
  functions: WasmFunction[];
  exports: { name: string; kind: 'function' | 'global'; item: string }[];
}
