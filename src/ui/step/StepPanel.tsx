import { useState } from 'react';
import type { CompileResult } from '../../compiler/index';
import { CRASHED } from '../crashed';
import { texts, useLanguage, useTexts } from '../language/language';
import { Problem } from '../problems/Problem';
import { useTrace } from '../trace/traceContext';
import { lineAt } from './drawn';
import { Machine } from './Machine';
import { showInstr } from './showValue';
import './step.css';
import { MANY_STEPS, move, start, type Move, type Session, type View } from './stepping';

const TEXTS = texts(
  {
    notCompiled: 'Program ko qadam qadam chalane ke liye Step dabayein.',
    hasErrors: 'Ye program nahi chal sakta, kyun ke code mein errors hain. Problems dekhein.',
    controls: 'Program ko aage barhayein',
    step: 'Agla qadam',
    line: 'Agli line',
    many: `${MANY_STEPS} qadam`,
    restart: 'Shuru se',
    optimized: 'Optimized bytecode chalayein',
    steps: (count: number) => `Qadam: ${count}.`,
    finished: 'Program khatam ho gaya.',
    atEnd: 'Program ka end',
    sameLine: 'Program abhi tak isi line par hai. Shayad ye loop khatam nahi hota.',
  },
  {
    notCompiled: 'Press Step to run the program one step at a time.',
    hasErrors: 'This program cannot run, because the code has errors. See Problems.',
    controls: 'Move the program forward',
    step: 'Next step',
    line: 'Next line',
    many: `${MANY_STEPS} steps`,
    restart: 'Restart',
    optimized: 'Run the optimized bytecode',
    steps: (count) => `Steps: ${count}.`,
    finished: 'The program has ended.',
    atEnd: 'End of the program',
    sameLine: 'The program is still on the same line. Maybe this loop never ends.',
  },
);

/** Runs the program in small steps, on the VM. Every panel shows where the program is. */
export function StepPanel({ result }: { result: CompileResult | null }) {
  const t = useTexts(TEXTS);
  if (!result) return <p className="note">{t.notCompiled}</p>;
  if (!result.bytecode) return <p className="note">{t.hasErrors}</p>;
  return <Stepper result={result} />;
}

/**
 * Where the user was in each program. Opening another tab removes this panel from the page, and
 * looking at Symbols must not send the program back to its start.
 */
const lastSessions = new WeakMap<CompileResult, Session>();
const open = (result: CompileResult) => lastSessions.get(result) ?? start(result, false);

function Stepper({ result }: { result: CompileResult }) {
  const t = useTexts(TEXTS);
  const { select } = useTrace();
  const [session, setSession] = useState(() => open(result));
  // Changing state while rendering means that the old program is never shown with new code.
  if (session.result !== result) setSession(open(result));

  /** Only the handlers below call this, so opening the panel does not trace anything. */
  function show(next: Session) {
    lastSessions.set(result, next);
    setSession(next);
    const place = next.running?.view.place;
    select(place ? { kind: 'instr', id: place.fn.code[place.position].id } : null);
  }
  const { running, isOptimized } = session;
  const canMove = running !== null && !running.view.isFinished;
  // Not `disabled`: that would throw away the keyboard focus when the program ends.
  const button = (label: string, kind: Move) => (
    <button
      type="button"
      aria-disabled={!canMove}
      onClick={() => canMove && show(move(session, kind))}
    >
      {label}
    </button>
  );

  return (
    <>
      <div className="step-controls" role="group" aria-label={t.controls}>
        {button(t.step, 'step')}
        {button(t.line, 'line')}
        {button(t.many, 'many')}
        <button type="button" onClick={() => show(start(result, isOptimized))}>
          {t.restart}
        </button>
        <label className="choice">
          <input
            type="checkbox"
            checked={isOptimized}
            onChange={(event) => show(start(result, event.target.checked))}
          />
          {t.optimized}
        </label>
      </div>
      <StepView source={result.source} view={running?.view ?? null} />
    </>
  );
}

/** What the program is doing now. `view` is null if Jugnu itself failed. */
export function StepView({ source, view }: { source: string; view: View | null }) {
  const t = useTexts(TEXTS);
  const crashed = useTexts(CRASHED);
  return (
    <>
      <div className="step-status" role="status">
        {view ? (
          <>
            <span className="note">{t.steps(view.stepCount)}</span> <Where source={source} view={view} />
            {view.error && (
              <p>
                <Problem diagnostic={view.error} />
              </p>
            )}
            {view.isSameLine && <p>{t.sameLine}</p>}
          </>
        ) : (
          <p>✕ {crashed}</p>
        )}
      </div>
      {view && <Machine view={view} />}
    </>
  );
}

function Where({ source, view: { place, span } }: { source: string; view: View }) {
  const t = useTexts(TEXTS);
  const language = useLanguage();
  if (!place || !span) return t.finished;
  const instr = place.fn.code[place.position];
  // The last return belongs to the whole program, so its line would be the program's first one.
  if (instr.op === 'RETURN' && place.fn.symbolId === null) return t.atEnd;
  return (
    <>
      Line {span.line}: <code>{lineAt(source, span)}</code>{' '}
      <span className="note">
        Instruction: <code>{showInstr(instr, language)}</code>
      </span>
    </>
  );
}
