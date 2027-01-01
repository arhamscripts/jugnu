import { formatRemoval } from '../../compiler/diagnostics/catalog';
import type { Removal } from '../../compiler/trace/types';
import { texts, useLanguage, useTexts } from '../language/language';
import { useTrace } from './traceContext';

const MAX_LENGTH = 60;

const TEXTS = texts(
  {
    hint: 'Kisi token ya line par click karein. Us ka hissa har phase mein roshan ho jayega.',
    traced: 'Chuna hua hissa:',
    clear: 'Hatayein',
    removed: 'Optimizer ne hataya:',
    more: (count: number) => `Aur ${count} bhi hataye gaye. Optimize mein dekhein.`,
  },
  {
    hint: 'Click a token or a line. What belongs to it lights up in every phase.',
    traced: 'Traced:',
    clear: 'Clear',
    removed: 'The optimizer removed:',
    more: (count) => `It removed ${count} more. See Optimize.`,
  },
);

/** Says what is traced. It is always there, so the page does not jump when something is picked. */
export function TraceBar({ source }: { source: string }) {
  const t = useTexts(TEXTS);
  const { trace, select } = useTrace();
  return (
    <div className="trace-bar" role="status">
      {trace ? (
        <>
          <span>
            {t.traced} <code>{shorten(source.slice(trace.span.start, trace.span.end))}</code>
          </span>
          <button type="button" onClick={() => select(null)}>
            {t.clear}
          </button>
          {trace.removed.length > 0 && <Removed removed={trace.removed} />}
        </>
      ) : (
        <span className="note">{t.hint}</span>
      )}
    </div>
  );
}

/**
 * What the optimizer took away, and why. It shows only the first one, because a whole program
 * can lose thousands. The list of changes in Optimize has the others.
 */
function Removed({ removed }: { removed: readonly Removal[] }) {
  const t = useTexts(TEXTS);
  const language = useLanguage();
  const [first, ...others] = removed;
  return (
    <span className="removed">
      {t.removed} <code>{shorten(first.step.before)}</code> ({first.step.pass}).{' '}
      {formatRemoval(first, language)}
      {others.length > 0 && ` ${t.more(others.length)}`}
    </span>
  );
}

/** One short line, because a whole function can be traced. */
function shorten(code: string): string {
  const line = code.replace(/\s+/g, ' ');
  return line.length > MAX_LENGTH ? `${line.slice(0, MAX_LENGTH)}…` : line;
}
