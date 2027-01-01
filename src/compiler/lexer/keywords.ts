// Accepted spellings of each keyword (SPEC section 3.1).
// `or` is left out on purpose: in English it means the opposite of `aur`.
const otherSpellings: Readonly<Record<string, readonly string[]>> = {
  rakho: ['rakkho', 'rkho'],
  scene: ['seen'],
  yelo: ['yehlo', 'yeylo'],
  agar: ['agr'],
  warna: ['wrna', 'varna'],
  jabtak: ['jabtk', 'jbtk'],
  phirse: ['firse', 'phrse'],
  bas: ['bus', 'bss'],
  choro: ['chhoro', 'chorro'],
  bolo: ['bol'],
  number: [],
  decimal: [],
  text: [],
  yesno: [],
  sahi: ['sai'],
  galat: ['ghalat', 'glt'],
  aur: [],
  ya: ['yaa'],
  nahi: ['nhi', 'nahin', 'nahee'],
};

export const canonicalKeywords: readonly string[] = Object.keys(otherSpellings);

/** Maps every accepted spelling to its canonical keyword. */
export const keywords: ReadonlyMap<string, string> = new Map(
  Object.entries(otherSpellings).flatMap(([canonical, others]) =>
    [canonical, ...others].map((spelling) => [spelling, canonical] as const),
  ),
);
