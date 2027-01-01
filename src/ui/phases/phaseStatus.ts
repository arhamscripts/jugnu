import type { CompileResult } from '../../compiler/index';

export type PhaseStatus = 'waiting' | 'done' | 'error';
export type PhaseId = 'tokens' | 'tree' | 'meaning' | 'ir' | 'optimize' | 'code';

/** What the phase rail shows. `result` is null until the current code is compiled. */
export function phaseStatus(result: CompileResult | null): Record<PhaseId, PhaseStatus> {
  const ran = (output: object | null | undefined): PhaseStatus => (output ? 'done' : 'waiting');
  return {
    tokens: result?.lexed.diagnostics.length ? 'error' : ran(result?.lexed),
    tree: result?.parsed.diagnostics.length ? 'error' : ran(result?.parsed),
    meaning: result?.semantic?.diagnostics.length ? 'error' : ran(result?.semantic),
    ir: ran(result?.ir),
    optimize: ran(result?.optimized),
    code: ran(result?.bytecode),
  };
}
