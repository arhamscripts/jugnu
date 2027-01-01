/**
 * For node and instruction kinds that are in the shared types but not built yet.
 * The parser never produces them in M1, so reaching this is a compiler bug, not a user mistake.
 */
export function notBuiltYet(what: string): never {
  throw new Error(`Compiler bug: ${what} is not supported yet`);
}
