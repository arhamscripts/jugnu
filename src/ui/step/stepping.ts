import { unoptimizedBytecode, type CompileResult } from '../../compiler/index';
import type { Diagnostic, Span } from '../../compiler/shared/types';
import { Vm, type Place, type VmState } from '../../runtime/vm';

/** How many steps one click may take, so an endless loop cannot freeze the page. */
export const MAX_STEPS_PER_CLICK = 100_000;
export const MANY_STEPS = 1000;

/** What one click does: one instruction, up to the next line, or many instructions. */
export type Move = 'step' | 'line' | 'many';

/**
 * The program between two clicks. Each click makes a new view. Only the elements of arrays are
 * shared with the VM, because copying a million of them would slow every step.
 */
export interface View {
  state: VmState;
  place: Place | null; // the next instruction, or the one that failed; null after a normal end
  span: Span | null; // the source of `place`
  output: string;
  error: Diagnostic | null;
  isFinished: boolean;
  stepCount: number;
  isSameLine: boolean; // going to the next line gave up, because the line took too many steps
}

/** A program that is being stepped through. */
export interface Session {
  result: CompileResult;
  isOptimized: boolean;
  /** The VM changes with every step, so only `move` may touch it. Null if Jugnu itself failed. */
  running: { vm: Vm; view: View } | null;
}

/** Puts a program at its first instruction. It does not run anything yet. */
export function start(result: CompileResult, isOptimized: boolean): Session {
  const running = orNullIfJugnuFails(() => {
    const program = isOptimized ? result.bytecode : unoptimizedBytecode(result);
    if (!program) throw new Error('Compiler bug: a program without errors has no bytecode');
    const vm = new Vm(program);
    return { vm, view: viewOf(vm, false) };
  });
  return { result, isOptimized, running };
}

export function move(session: Session, kind: Move): Session {
  const { running } = session;
  if (!running || running.view.isFinished) return session;
  const { vm } = running;
  return { ...session, running: orNullIfJugnuFails(() => ({ vm, view: moveVm(vm, kind) })) };
}

function moveVm(vm: Vm, kind: Move): View {
  switch (kind) {
    case 'step':
      return viewOf(vm, false, vm.step());
    case 'line':
      return viewOf(vm, !runToNextLine(vm));
    case 'many':
      vm.run(MANY_STEPS);
      return viewOf(vm, false);
  }
}

function viewOf(vm: Vm, isSameLine: boolean, state = vm.state): View {
  const { failure, error, output, isFinished, stepCount } = vm;
  return {
    state: failure?.state ?? state,
    place: failure?.place ?? vm.place,
    span: error?.span ?? vm.currentSpan,
    output,
    error,
    isFinished,
    stepCount,
    isSameLine,
  };
}

/** The user's mistakes end up in `vm.error`, so anything thrown is a bug in Jugnu. */
function orNullIfJugnuFails<Result>(work: () => Result): Result | null {
  try {
    return work();
  } catch (error) {
    console.error(error);
    return null;
  }
}

/**
 * Runs until the program is on another line, or its function or the program ends. Returns false
 * if that took too many steps. It uses run() because the copies that step() makes are slow.
 */
export function runToNextLine(vm: Vm, maxSteps = MAX_STEPS_PER_CLICK): boolean {
  const from = vm.currentSpan;
  const { depth } = vm;
  for (let step = 0; step < maxSteps; step++) {
    vm.run(1);
    const at = vm.currentSpan;
    if (!from || !at || vm.depth < depth) return true;
    if (at.line !== from.line && !isOnlyLeaving(vm.place, at, from)) return true;
  }
  return false;
}

/**
 * True for the jump out of an `agar` and the return at the end of a function. They belong to the
 * statement around the last line, so stopping there would go back up to its first line.
 */
function isOnlyLeaving(place: Place | null, at: Span, from: Span): boolean {
  if (!place) return false;
  const instr = place.fn.code[place.position];
  // A jump back starts a loop again, and the first line of the loop is a real stop.
  const isForward = instr.op === 'JUMP' && instr.target > place.position;
  const holdsLastLine = at.start <= from.start && from.end <= at.end;
  return (isForward || instr.op === 'RETURN') && holdsLastLine;
}
