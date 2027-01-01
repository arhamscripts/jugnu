import { liveVariables } from '../../ir/liveness';
import { destOf, operandsOf, operandType, placeKey } from '../../ir/operands';
import type { Dest, IRFunction, Operand } from '../../shared/types';
import type { ValueType } from './module';

interface Lifetime {
  type: ValueType;
  start: number;
  end: number;
}

export function valueTypeOf(operand: Operand): ValueType {
  const type = operandType(operand);
  return type.kind === 'base' && type.name === 'decimal' ? 'f64' : 'i32';
}

/**
 * Chooses a local for every temp. Two temps share one if their lifetimes do not overlap.
 *
 * Every local takes space on the browser's own call stack, and 1,000 nested calls must fit.
 * The IR has a temp for each small step, so without sharing a 30-line function is too big.
 */
export function shareLocals(fn: IRFunction): {
  localOf: Map<string, string>; // by placeKey
  locals: { name: string; type: ValueType }[];
} {
  const lifetimes = [...findLifetimes(fn)].sort(([, a], [, b]) => a.start - b.start);
  const localOf = new Map<string, string>();
  const locals: { name: string; type: ValueType; freeFrom: number }[] = [];
  for (const [key, { type, start, end }] of lifetimes) {
    // An instruction reads before it writes, so its result may use the local of its operand.
    let local = locals.find((candidate) => candidate.type === type && candidate.freeFrom <= start);
    if (!local) {
      const number = locals.filter((other) => other.type === type).length + 1;
      local = { name: `${type}.${number}`, type, freeFrom: 0 };
      locals.push(local);
    }
    local.freeFrom = end;
    localOf.set(key, local.name);
  }
  return { localOf, locals: locals.map(({ name, type }) => ({ name, type })) };
}

/**
 * From the first to the last place where a temp holds a value that is still needed, with the
 * code laid out in one line. It can include places where the temp is not needed, which wastes a
 * little space but is always safe.
 */
function findLifetimes(fn: IRFunction): Map<string, Lifetime> {
  const live = liveVariables(fn);
  const lifetimes = new Map<string, Lifetime>();
  const isTemp = (operand: Operand): operand is Dest => operand.kind === 'temp';
  const use = (operand: Operand, position: number) => {
    if (!isTemp(operand)) return;
    const key = placeKey(operand);
    const lifetime = lifetimes.get(key) ?? {
      type: valueTypeOf(operand),
      start: position,
      end: position,
    };
    lifetime.start = Math.min(lifetime.start, position);
    lifetime.end = Math.max(lifetime.end, position);
    lifetimes.set(key, lifetime);
  };

  let position = 0;
  const edges: { id: number; start: number; end: number }[] = [];
  for (const { id, instrs, terminator } of fn.blocks) {
    const start = position++;
    for (const instr of instrs) {
      for (const operand of operandsOf(instr)) use(operand, position);
      const dest = destOf(instr);
      if (dest) use(dest, position);
      position++;
    }
    for (const operand of operandsOf(terminator)) use(operand, position);
    edges.push({ id, start, end: ++position });
    position++;
  }
  // A temp that crosses into another block is needed all the way to the edges of both.
  const stretch = (keys: ReadonlySet<string> | undefined, edge: number) => {
    for (const key of keys ?? []) {
      const lifetime = lifetimes.get(key);
      if (!lifetime) continue; // a variable, which has its own local
      lifetime.start = Math.min(lifetime.start, edge);
      lifetime.end = Math.max(lifetime.end, edge);
    }
  };
  for (const { id, start, end } of edges) {
    stretch(live.atStart.get(id), start);
    stretch(live.atEnd.get(id), end);
  }
  return lifetimes;
}
