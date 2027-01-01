import { compile, type CompileResult } from '../compiler/index';

/**
 * Compiles, and returns null if a phase throws. Phases report the user's mistakes as
 * diagnostics, so only a bug in Jugnu can throw, and the page must say so.
 */
export function compileSafely(source: string, compiler = compile): CompileResult | null {
  try {
    return compiler(source, { now: () => performance.now() });
  } catch (error) {
    console.error(error);
    return null;
  }
}
