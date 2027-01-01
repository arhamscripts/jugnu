import { isSimple, type ValueType, type WasmInstr, type WasmModule } from './module';

/** One line of WAT. `id` is the IR instruction it came from, for click-to-trace. */
export interface WatLine {
  text: string;
  id: number | null;
}

/** Writes the module in WebAssembly's readable text format. */
export function formatModule(module: WasmModule): WatLine[] {
  const lines: WatLine[] = [];
  const add = (text: string, id: number | null = null) => lines.push({ text, id });

  add('(module');
  for (const { name, params, result } of module.imports) {
    const types = params.length > 0 ? ` (param ${params.join(' ')})` : '';
    add(`  (import "host" "${name}" (func $host.${name}${types}${formatResult(result)}))`);
  }
  add(`  (memory ${module.memoryPages} ${module.memoryPages})`);
  for (const { name, initial } of module.globals) {
    add(`  (global $${name} (mut i32) (i32.const ${initial}))`);
  }
  for (const { name, kind, item } of module.exports) {
    add(`  (export "${name}" (${kind === 'function' ? 'func' : 'global'} $${item}))`);
  }
  for (const fn of module.functions) {
    const params = fn.params.map(({ name, type }) => ` (param $${name} ${type})`).join('');
    add(`  (func $${fn.name}${params}${formatResult(fn.result)}`);
    for (const { name, type } of fn.locals) add(`    (local $${name} ${type})`);
    for (const instr of fn.code) add(`    ${formatWasmInstr(instr)}`, instr.id);
    add('  )');
  }
  add(')');
  return lines;
}

function formatResult(result: ValueType | null): string {
  return result ? ` (result ${result})` : '';
}

export function formatWasmInstr(instr: WasmInstr): string {
  if (isSimple(instr)) return instr.op;
  switch (instr.op) {
    case 'i32.const':
    case 'f64.const': {
      const note = instr.note === undefined ? '' : ` ;; ${instr.note}`;
      return `${instr.op} ${formatNumber(instr.value)}${note}`;
    }
    case 'local.get':
    case 'local.set':
      return `${instr.op} $${instr.local}`;
    case 'global.get':
    case 'global.set':
      return `${instr.op} $${instr.global}`;
    case 'call':
      return `call $${instr.fn}`;
    case 'block':
    case 'loop':
    case 'br':
      return `${instr.op} $${instr.label}`;
    case 'br_table':
      return `br_table ${instr.labels.map((label) => `$${label}`).join(' ')}`;
    case 'i32.load':
    case 'i32.store':
    case 'f64.load':
    case 'f64.store':
      return instr.offset === 0 ? instr.op : `${instr.op} offset=${instr.offset}`;
    case 'if':
      return instr.op;
  }
}

function formatNumber(value: number): string {
  if (Number.isNaN(value)) return 'nan';
  if (!Number.isFinite(value)) return value > 0 ? 'inf' : '-inf';
  return Object.is(value, -0) ? '-0' : String(value);
}
