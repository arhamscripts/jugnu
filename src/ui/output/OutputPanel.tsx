import type { Diagnostic } from '../../compiler/shared/types';
import { CRASHED } from '../crashed';
import { texts, useTexts } from '../language/language';
import { Problem } from '../problems/Problem';
import { VM_ONLY } from '../vmOnly';

export interface Run {
  // crashed: Jugnu itself failed, not the program
  // vm-only: not started, because WebAssembly was chosen and the program is too big for it
  status: 'running' | 'ended' | 'crashed' | 'vm-only';
  output: string;
  error: Diagnostic | null; // the runtime error that stopped the program
}

const TEXTS = texts(
  {
    notRun: 'Program chalane ke liye Run dabayein.',
    running: 'Program chal raha hai…',
    printedNothing: 'Program chala, lekin kuch print nahi kiya.',
    chooseVm: 'Upar VM chunein, phir Run dabayein.',
  },
  {
    notRun: 'Press Run to run the program.',
    running: 'The program is running…',
    printedNothing: 'The program ran, but printed nothing.',
    chooseVm: 'Choose VM at the top, then press Run.',
  },
);

/** `run` is null until the current code has been run. */
export function OutputPanel({ run }: { run: Run | null }) {
  const t = useTexts(TEXTS);
  const crashed = useTexts(CRASHED);
  const vmOnly = useTexts(VM_ONLY);
  if (run === null) return <p className="note">{t.notRun}</p>;
  const { status, output, error } = run;
  return (
    <>
      {output !== '' && <pre>{output}</pre>}
      {status === 'running' && <p className="note">{t.running}</p>}
      {status === 'ended' && output === '' && !error && <p className="note">{t.printedNothing}</p>}
      {status === 'crashed' && <p>✕ {crashed}</p>}
      {status === 'vm-only' && (
        <p>
          {vmOnly} {t.chooseVm}
        </p>
      )}
      {error && (
        <p>
          <Problem diagnostic={error} />
        </p>
      )}
    </>
  );
}
