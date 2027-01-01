import type { CompileResult, Phase } from '../../compiler/index';
import type { Diagnostic } from '../../compiler/shared/types';

export type PhaseStatus = 'waiting' | 'done' | 'error';
export type PhaseId = Phase;

/** What the phase rail shows. `result` is null until the current code is compiled. */
export function phaseStatus(result: CompileResult | null): Record<PhaseId, PhaseStatus> {
  const ran = (output: object | null | undefined): PhaseStatus => (output ? 'done' : 'waiting');
  const checked = (output: { diagnostics: Diagnostic[] } | null | undefined): PhaseStatus =>
    output?.diagnostics.some(({ severity }) => severity === 'error') ? 'error' : ran(output);
  return {
    tokens: checked(result?.lexed),
    tree: checked(result?.parsed),
    meaning: checked(result?.semantic),
    ir: ran(result?.ir),
    optimize: ran(result?.optimized),
    code: ran(result?.bytecode),
  };
}

/** Browsers only measure in steps, often of 0.1 ms, so a quick phase can seem to take no time. */
export function formatTime(milliseconds: number): string {
  if (milliseconds < 0.1) return '< 0.1 ms';
  return `${milliseconds.toFixed(milliseconds < 10 ? 1 : 0)} ms`;
}
