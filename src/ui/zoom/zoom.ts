const STEPS = [25, 50, 75, 100, 125, 150, 200];

/** The next size in percent, or the same one at either end. */
export function zoomIn(zoom: number): number {
  return STEPS.find((step) => step > zoom) ?? zoom;
}

export function zoomOut(zoom: number): number {
  return STEPS.findLast((step) => step < zoom) ?? zoom;
}

/** What a key does inside a zoomable panel. Null if the key means nothing here. */
export function zoomAfterKey(key: string, zoom: number): number | null {
  switch (key) {
    case '+':
    case '=': // the same key as `+` on most keyboards, without Shift
      return zoomIn(zoom);
    case '-':
      return zoomOut(zoom);
    case '0':
      return 100;
    default:
      return null;
  }
}
