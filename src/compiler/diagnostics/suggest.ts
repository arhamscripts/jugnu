import { canonicalKeywords } from '../lexer/keywords';

// Words from other languages, and the Jugnu keyword that does the same job.
const englishKeywords: ReadonlyMap<string, string> = new Map([
  ['let', 'rakho'],
  ['var', 'rakho'],
  ['const', 'rakho'],
  ['function', 'scene'],
  ['return', 'yelo'],
  ['if', 'agar'],
  ['else', 'warna'],
  ['while', 'jabtak'],
  ['for', 'phirse'],
  ['break', 'bas'],
  ['continue', 'choro'],
  ['print', 'bolo'],
  ['true', 'sahi'],
  ['false', 'galat'],
  ['and', 'aur'],
  ['or', 'ya'],
  ['not', 'nahi'],
]);

/** Guesses what an unknown name was meant to be (SPEC section 6, "Suggestions"). */
export function suggest(name: string, visibleNames: Iterable<string>): string | undefined {
  const english = englishKeywords.get(name);
  if (english !== undefined) return english;
  if (name.length < 3) return undefined;

  let best: string | undefined;
  let bestDistance = name.length <= 4 ? 1 : 2;
  for (const candidate of [...visibleNames, ...canonicalKeywords]) {
    const distance = editDistance(name, candidate);
    // On a tie the earlier candidate wins, and callers list the nearest scope first.
    if (distance < bestDistance || (distance === bestDistance && best === undefined)) {
      best = candidate;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * Damerau-Levenshtein distance: how many letters must be added, removed, changed or swapped
 * with a neighbour. Counting a swap as one step matters, because `cuont` is a typical typo.
 */
export function editDistance(a: string, b: string): number {
  // distances[i][j] compares the first i letters of a with the first j letters of b.
  const distances = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const isSame = a[i - 1] === b[j - 1];
      let distance = Math.min(
        distances[i - 1][j] + 1,
        distances[i][j - 1] + 1,
        distances[i - 1][j - 1] + (isSame ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        distance = Math.min(distance, distances[i - 2][j - 2] + 1);
      }
      distances[i][j] = distance;
    }
  }
  return distances[a.length][b.length];
}
