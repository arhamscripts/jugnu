import type { KeyboardEvent, ReactNode } from 'react';
import { texts, useTexts } from '../language/language';
import { zoomAfterKey, zoomIn, zoomOut } from './zoom';
import './zoom.css';

const TEXTS = texts(
  { smaller: 'Chhota karein', bigger: 'Bara karein', normal: 'Asal size' },
  { smaller: 'Zoom out', bigger: 'Zoom in', normal: 'Normal size' },
);

interface Props {
  label: string;
  zoom: number; // in percent
  onZoom: (zoom: number) => void;
  children: ReactNode;
}

/** A box that scrolls in both directions. Its buttons, or the keys + - and 0, change its size. */
export function ZoomBox({ label, zoom, onZoom, children }: Props) {
  const t = useTexts(TEXTS);

  function handleKey(event: KeyboardEvent<HTMLElement>) {
    if (event.ctrlKey || event.metaKey || event.altKey) return; // the browser's own zoom
    const newZoom = zoomAfterKey(event.key, zoom);
    if (newZoom === null) return;
    event.preventDefault();
    onZoom(newZoom);
  }

  return (
    <div className="zoom" role="group" aria-label={label} onKeyDown={handleKey}>
      <div className="zoom-buttons">
        {/* Not `disabled`: that would throw away the keyboard focus at the last size. */}
        <button
          type="button"
          aria-label={t.smaller}
          title={`${t.smaller} (-)`}
          aria-disabled={zoomOut(zoom) === zoom}
          onClick={() => onZoom(zoomOut(zoom))}
        >
          −
        </button>
        <button
          type="button"
          aria-label={`${t.normal}, ${zoom}%`}
          title={`${t.normal} (0)`}
          onClick={() => onZoom(100)}
        >
          {zoom}%
        </button>
        <button
          type="button"
          aria-label={t.bigger}
          title={`${t.bigger} (+)`}
          aria-disabled={zoomIn(zoom) === zoom}
          onClick={() => onZoom(zoomIn(zoom))}
        >
          +
        </button>
      </div>
      <div className="scroll-box">
        {/* `zoom` and not a transform: the box then knows the new size and scrolls correctly. */}
        <div style={{ zoom: zoom / 100 }}>{children}</div>
      </div>
    </div>
  );
}
