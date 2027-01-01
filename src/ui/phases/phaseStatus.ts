import type { CompileResult } from '../../compiler/index';
import type { Diagnostic } from '../../compiler/shared/types';

export type PhaseStatus = 'waiting' | 'done' | 'error';
export type PhaseId = 'tokens' | 'tree' | 'meaning' | 'ir' | 'optimize' | 'code';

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
