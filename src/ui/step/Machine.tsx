import { useEffect, useRef } from 'react';
import type { Place, VmState } from '../../runtime/vm';
import { texts, useLanguage, useTexts } from '../language/language';
import { LongList } from '../list/LongList';
import { ROWS_PER_PAGE } from '../list/pages';
import { useTrace } from '../trace/traceContext';
import { endOf, newestFirst, windowAround } from './drawn';
import { showInstr, showValue } from './showValue';
import type { View } from './stepping';

const MAX_ITEMS = 100; // of the stack and of the calls
const MAX_OUTPUT = 10_000; // characters

const TEXTS = texts(
  {
    code: (name: string) => `Code: ${name}`,
    codeShown: (from: number, to: number, all: number) => `${from} se ${to} tak, kul ${all}`,
    stack: 'Stack (upar wali value pehle)',
    variables: 'Variables',
    headings: ['Slot', 'Naam', 'Value'],
    calls: 'Calls (andar wali pehle)',
    output: 'Output',
    empty: 'Khali',
    notSet: 'abhi value nahi mili',
    hidden: (count: number) => `Mazeed ${count} nahi dikhaye.`,
    hiddenOutput: (count: number) => `Pehle ke ${count} characters nahi dikhaye.`,
  },
  {
    code: (name) => `Code: ${name}`,
    codeShown: (from, to, all) => `${from} to ${to} of ${all}`,
    stack: 'Stack (top value first)',
    variables: 'Variables',
    headings: ['Slot', 'Name', 'Value'],
    calls: 'Calls (innermost first)',
    output: 'Output',
    empty: 'Empty',
    notSet: 'not set yet',
    hidden: (count) => `${count} more are not shown.`,
    hiddenOutput: (count) => `The first ${count} characters are not shown.`,
  },
);

/** The inside of the VM: the code it is in, its stack, variables and calls, and the output. */
export function Machine({ view: { place, state, output } }: { view: View }) {
  const t = useTexts(TEXTS);
  const language = useLanguage();
  const printed = endOf(output, MAX_OUTPUT);
  const stack = newestFirst(state.stack, MAX_ITEMS);
  return (
    <div className="side-by-side machine">
      {place && <CodeAround place={place} />}
      {place && (
        <section>
          <h3>{t.variables}</h3>
          {/* The key starts the list from its first part again in another function. */}
          <VariableTable key={place.fn.symbolId} variables={state.variables} />
        </section>
      )}
      {place && (
        <section>
          <h3>{t.stack}</h3>
          <Items
            items={stack.shown.map((value) => showValue(value, language))}
            hidden={stack.hidden}
          />
          <h3>{t.calls}</h3>
          <Calls frames={state.frames} />
        </section>
      )}
      <section>
        <h3>{t.output}</h3>
        {printed.hidden > 0 && <p className="note">{t.hiddenOutput(printed.hidden)}</p>}
        {output === '' ? <p className="note">{t.empty}</p> : <pre>{printed.shown}</pre>}
      </section>
    </div>
  );
}

function Calls({ frames }: { frames: string[] }) {
  const { shown, hidden } = newestFirst(frames, MAX_ITEMS);
  return <Items items={shown} hidden={hidden} />;
}

function Items({ items, hidden }: { items: string[]; hidden: number }) {
  const t = useTexts(TEXTS);
  if (items.length === 0) return <p className="note">{t.empty}</p>;
  return (
    <>
      <ul className="items">
        {items.map((item, index) => (
          <li key={index}>
            <code>{item}</code>
          </li>
        ))}
      </ul>
      {hidden > 0 && <p className="note">{t.hidden(hidden)}</p>}
    </>
  );
}

function VariableTable({ variables }: { variables: VmState['variables'] }) {
  const t = useTexts(TEXTS);
  const language = useLanguage();
  if (variables.length === 0) return <p className="note">{t.empty}</p>;
  return (
    <LongList rows={variables} isTraced={() => false} selectionOf={() => null}>
      {(drawn) => (
        <table>
          <thead>
            <tr>
              {t.headings.map((heading) => (
                <th key={heading} scope="col">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {drawn.map(({ row: { name, value }, index }) => (
              <tr key={index}>
                <td>{index}</td>
                <td>
                  <code>{name}</code>
                </td>
                <td>
                  {value ? (
                    <code>{showValue(value, language)}</code>
                  ) : (
                    <span className="note">{t.notSet}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </LongList>
  );
}

/** The code of the current function, with an arrow at the instruction that runs next. */
function CodeAround({ place: { fn, position } }: { place: Place }) {
  const t = useTexts(TEXTS);
  const language = useLanguage();
  const { trace } = useTrace();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (box.current) scrollToArrow(box.current);
  }, [fn, position]);

  // Not a LongList: that goes to what is traced, but here the next instruction must be in sight.
  const { start, end } = windowAround(position, fn.code.length, ROWS_PER_PAGE);
  return (
    <section>
      <h3>{t.code(fn.name)}</h3>
      {end - start < fn.code.length && (
        <p className="note">{t.codeShown(start, end - 1, fn.code.length)}</p>
      )}
      {/* A tab stop, so the keyboard can scroll it. */}
      <div ref={box} className="scroll-box" role="group" aria-label={t.code(fn.name)} tabIndex={0}>
        <ol start={start}>
          {fn.code.slice(start, end).map((instr, offset) => {
            const isNext = start + offset === position;
            const isTraced = trace?.instrIds.has(instr.id) ?? false;
            return (
              <li
                key={start + offset}
                className={isNext ? 'next' : undefined}
                aria-current={isTraced ? 'true' : undefined}
              >
                {isNext && <span aria-hidden="true">▶</span>}
                <code>{showInstr(instr, language)}</code>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/** Scrolls only the box. Scrolling the page too would move the button under the pointer. */
function scrollToArrow(box: HTMLElement): void {
  const next = box.querySelector('.next');
  if (!next) return;
  const { top, bottom, height } = box.getBoundingClientRect();
  const row = next.getBoundingClientRect();
  if (row.top < top || row.bottom > bottom) box.scrollTop += row.top - top - height / 3;
}
