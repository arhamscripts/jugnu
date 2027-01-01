import type { Diagnostic } from '../../compiler/shared/types';
import { VM_ONLY } from '../vmOnly';
import { Problem } from '../problems/Problem';

export interface Run {
  // crashed: Jugnu itself failed, not the program
  // vm-only: not started, because WebAssembly was chosen and the program is too big for it
  status: 'running' | 'ended' | 'crashed' | 'vm-only';
  output: string;
  error: Diagnostic | null; // the runtime error that stopped the program
}

/** `run` is null until the current code has been run. */
export function OutputPanel({ run }: { run: Run | null }) {
  if (run === null) return <p className="note">Program chalane ke liye Run dabayein.</p>;
  const { status, output, error } = run;
  return (
    <>
      {output !== '' && <pre>{output}</pre>}
      {status === 'running' && <p className="note">Program chal raha hai…</p>}
      {status === 'ended' && output === '' && !error && (
        <p className="note">Program chala, lekin kuch print nahi kiya.</p>
      )}
      {status === 'crashed' && (
        <p>✕ Jugnu achanak ruk gaya. Ye aap ke code ki nahi, Jugnu ki apni ghalti hai.</p>
      )}
      {status === 'vm-only' && <p>{VM_ONLY} Upar VM chunein, phir Run dabayein.</p>}
      {error && (
        <p>
          <Problem diagnostic={error} />
        </p>
      )}
    </>
  );
}
