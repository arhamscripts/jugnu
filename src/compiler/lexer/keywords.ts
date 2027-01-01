// Accepted spellings of each keyword (SPEC section 3.1). M1 knows only the print keyword.
const spellings: Readonly<Record<string, readonly string[]>> = {
  bolo: ['bolo', 'bol'],
};

/** Maps every accepted spelling to its canonical keyword. */
export const keywords: ReadonlyMap<string, string> = new Map(
  Object.entries(spellings).flatMap(([canonical, accepted]) =>
    accepted.map((spelling) => [spelling, canonical] as const),
  ),
);
