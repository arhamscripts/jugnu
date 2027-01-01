import { ByteWriter } from './byteWriter';
import {
  isSimple,
  SIMPLE_OPCODES,
  type ValueType,
  type WasmFunction,
  type WasmInstr,
  type WasmModule,
} from './module';

const VALUE_TYPES: Readonly<Record<ValueType, number>> = { i32: 0x7f, f64: 0x7c };
const NO_RESULT = 0x40;
const EXPORT_KINDS = { function: 0x00, global: 0x03 } as const;

/** Where each name is, as the numbers that WebAssembly instructions use. */
interface Names {
  functions: ReadonlyMap<string, number>;
  globals: ReadonlyMap<string, number>;
}

/** Browsers refuse a function that passes any of these (SPEC section 7.6). */
const MAX_BLOCKS = 65_521;
const MAX_LOCALS = 50_000; // with the parameters
const MAX_PARAMS = 1_000;
const MAX_BYTES = 7_654_321;

function isTooBig({ params, locals, code }: WasmFunction, body: ByteWriter): boolean {
  return (
    params.length > MAX_PARAMS ||
    params.length + locals.length > MAX_LOCALS ||
    body.size > MAX_BYTES ||
    code.some((instr) => instr.op === 'br_table' && instr.labels.length > MAX_BLOCKS)
  );
}

/**
 * Writes the binary format: a header, then sections in a fixed order. Returns null if browsers
 * would refuse the module for its size. Checking here means that any refusal is a bug in Jugnu.
 */
export function encodeModule(
  module: WasmModule,
  { checkSize = true } = {},
): Uint8Array<ArrayBuffer> | null {
  const { imports, memoryPages, globals, functions, exports } = module;
  // Imported functions are numbered first.
  const names: Names = {
    functions: indexes([
      ...imports.map(({ name }) => `host.${name}`),
      ...functions.map(({ name }) => name),
    ]),
    globals: indexes(globals.map(({ name }) => name)),
  };

  const bodies = functions.map((fn) => encodeBody(fn, names));
  if (checkSize && functions.some((fn, i) => isTooBig(fn, bodies[i]))) return null;

  // Functions with the same shape share one entry in the type section.
  const typeKeys: string[] = [];
  const typeOf = (params: ValueType[], result: ValueType | null): number => {
    const key = new ByteWriter().byte(0x60).unsigned(params.length);
    for (const type of params) key.byte(VALUE_TYPES[type]);
    if (result) key.byte(1, VALUE_TYPES[result]);
    else key.byte(0);
    const text = key.bytes.join();
    const existing = typeKeys.indexOf(text);
    return existing === -1 ? typeKeys.push(text) - 1 : existing;
  };
  const importTypes = imports.map(({ params, result }) => typeOf(params, result));
  const functionTypes = functions.map(({ params, result }) =>
    typeOf(params.map(({ type }) => type), result),
  );

  const binary = new ByteWriter().byte(0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00); // \0asm 1
  const section = <Item>(id: number, items: readonly Item[], write: (w: ByteWriter, item: Item, index: number) => void) => {
    const content = new ByteWriter().unsigned(items.length);
    items.forEach((item, index) => write(content, item, index));
    binary.byte(id).sized(content);
  };
  section(1, typeKeys, (w, key) => w.byte(...key.split(',').map(Number)));
  section(2, imports, (w, { name }, i) => w.name('host').name(name).byte(0x00).unsigned(importTypes[i]));
  section(3, functionTypes, (w, type) => w.unsigned(type));
  section(5, [memoryPages], (w, pages) => w.byte(0x01).unsigned(pages).unsigned(pages)); // fixed size
  section(6, globals, (w, { initial }) =>
    w.byte(VALUE_TYPES.i32, 0x01, 0x41).signed(initial).byte(SIMPLE_OPCODES.end),
  );
  section(7, exports, (w, { name, kind, item }) =>
    w.name(name).byte(EXPORT_KINDS[kind])
      .unsigned(find(kind === 'function' ? names.functions : names.globals, item)),
  );
  section(10, bodies, (w, body) => w.sized(body));
  return binary.bytes;
}

function encodeBody(fn: WasmFunction, names: Names): ByteWriter {
  const body = new ByteWriter().unsigned(fn.locals.length);
  for (const { type } of fn.locals) body.unsigned(1).byte(VALUE_TYPES[type]);

  const locals = indexes([...fn.params, ...fn.locals].map(({ name }) => name));
  const open = new OpenBlocks();
  for (const instr of fn.code) encodeInstr(body, instr, { ...names, locals }, open);
  return body.byte(SIMPLE_OPCODES.end);
}

function encodeInstr(
  body: ByteWriter,
  instr: WasmInstr,
  names: Names & { locals: ReadonlyMap<string, number> },
  open: OpenBlocks,
): void {
  if (isSimple(instr)) {
    if (instr.op === 'end') open.end();
    body.byte(SIMPLE_OPCODES[instr.op]);
    return;
  }
  switch (instr.op) {
    case 'i32.const':
      body.byte(0x41).signed(instr.value);
      return;
    case 'f64.const':
      body.byte(0x44).float64(instr.value);
      return;
    case 'local.get':
    case 'local.set':
      body.byte(instr.op === 'local.get' ? 0x20 : 0x21).unsigned(find(names.locals, instr.local));
      return;
    case 'global.get':
    case 'global.set':
      body.byte(instr.op === 'global.get' ? 0x23 : 0x24).unsigned(find(names.globals, instr.global));
      return;
    case 'call':
      body.byte(0x10).unsigned(find(names.functions, instr.fn));
      return;
    case 'block':
    case 'loop':
      body.byte(instr.op === 'block' ? 0x02 : 0x03, NO_RESULT);
      open.start(instr.label);
      return;
    case 'if':
      body.byte(0x04, NO_RESULT);
      open.start(null);
      return;
    case 'br':
      body.byte(0x0c).unsigned(open.depthOf(instr.label));
      return;
    case 'br_table':
      body.byte(0x0e).unsigned(instr.labels.length - 1);
      for (const label of instr.labels) body.unsigned(open.depthOf(label));
      return;
    // The first number after the opcode is the alignment, as a power of two.
    case 'i32.load':
      body.byte(0x28, 2).unsigned(instr.offset);
      return;
    case 'f64.load':
      body.byte(0x2b, 3).unsigned(instr.offset);
      return;
    case 'i32.store':
      body.byte(0x36, 2).unsigned(instr.offset);
      return;
    case 'f64.store':
      body.byte(0x39, 3).unsigned(instr.offset);
      return;
  }
}

/**
 * The blocks around the current instruction. A branch does not name its block. It says how many
 * open blocks to jump out of. The map makes that fast, because big programs have thousands.
 */
class OpenBlocks {
  private readonly labels: (string | null)[] = []; // outermost first
  private readonly positions = new Map<string, number>();

  start(label: string | null): void {
    if (label !== null) this.positions.set(label, this.labels.length);
    this.labels.push(label);
  }

  end(): void {
    const label = this.labels.pop();
    if (label) this.positions.delete(label);
  }

  depthOf(label: string): number {
    const position = this.positions.get(label);
    if (position === undefined) throw new Error(`Compiler bug: no open block ${label}`);
    return this.labels.length - 1 - position;
  }
}

function indexes(names: string[]): Map<string, number> {
  const map = new Map(names.map((name, index) => [name, index]));
  if (map.size !== names.length) throw new Error('Compiler bug: a WebAssembly name is used twice');
  return map;
}

function find(names: ReadonlyMap<string, number>, name: string): number {
  const index = names.get(name);
  if (index === undefined) throw new Error(`Compiler bug: nothing in the module is named ${name}`);
  return index;
}
