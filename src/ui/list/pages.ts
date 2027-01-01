export const ROWS_PER_PAGE = 500;

export function lastPage(rowCount: number): number {
  return Math.max(0, Math.ceil(rowCount / ROWS_PER_PAGE) - 1);
}

/**
 * The page to draw after something was traced. It stays if the page already has a traced row,
 * so a click never moves the list away from under the pointer.
 */
export function pageWithTraced<Row>(
  rows: readonly Row[],
  isTraced: (row: Row) => boolean,
  page: number,
): number {
  const start = page * ROWS_PER_PAGE;
  if (rows.slice(start, start + ROWS_PER_PAGE).some(isTraced)) return page;
  const first = rows.findIndex(isTraced);
  return first === -1 ? page : Math.floor(first / ROWS_PER_PAGE);
}

/** The row that a key moves to, or null if the key is not for moving. It stops at both ends. */
export function pickAfterKey(key: string, current: number, count: number): number | null {
  switch (key) {
    case 'ArrowDown':
      return Math.min(current + 1, count - 1);
    case 'ArrowUp':
      return Math.max(current - 1, 0);
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}
