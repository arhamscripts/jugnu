import { texts, useTexts } from '../language/language';
import { useTrace } from './traceContext';

const MAX_LENGTH = 60;

const TEXTS = texts(
  {
    hint: 'Kisi token ya line par click karein. Us ka hissa har phase mein roshan ho jayega.',
    traced: 'Chuna hua hissa:',
    clear: 'Hatayein',
  },
  {
    hint: 'Click a token or a line. What belongs to it lights up in every phase.',
    traced: 'Traced:',
    clear: 'Clear',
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
        </>
      ) : (
        <span className="note">{t.hint}</span>
      )}
    </div>
  );
}

/** One short line, because a whole function can be traced. */
function shorten(code: string): string {
  const line = code.replace(/\s+/g, ' ');
  return line.length > MAX_LENGTH ? `${line.slice(0, MAX_LENGTH)}…` : line;
}
