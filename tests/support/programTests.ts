import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface ExpectedError {
  code: string;
  line: number;
}

export interface ProgramTest {
  name: string;
  source: string;
  expectedOutput: string; // empty when the program must print nothing
  expectedErrors: ExpectedError[];
}

/** Reads the error codes from the table in SPEC section 6. Warnings are left out. */
export function readErrorCodes(spec: string): Set<string> {
  return new Set(Array.from(spec.matchAll(/^\| (E\d{3}) \|/gm), (match) => match[1]));
}

function isRuntimeError(error: ExpectedError): boolean {
  return error.code.startsWith('E5');
}

function parseExpectedErrors(
  fileName: string,
  text: string,
  errorCodes: ReadonlySet<string>,
): ExpectedError[] {
  const errors: ExpectedError[] = [];

  for (const [index, line] of text.trimEnd().split('\n').entries()) {
    if (line === '') continue;
    const where = `${fileName}:${index + 1}`;

    const match = /^([EW]\d{3}) ([1-9]\d*)$/.exec(line);
    if (!match) throw new Error(`${where}: expected "CODE LINE", such as "E301 5"`);

    const error = { code: match[1], line: Number(match[2]) };
    if (error.code.startsWith('W')) {
      throw new Error(`${where}: warnings are not listed, test them in unit tests`);
    }
    if (!errorCodes.has(error.code)) {
      throw new Error(`${where}: ${error.code} is not in SPEC section 6`);
    }
    const previous = errors.at(-1);
    if (previous && error.line < previous.line) {
      throw new Error(`${where}: errors must be sorted by position`);
    }
    errors.push(error);
  }

  if (errors.length === 0) throw new Error(`${fileName} lists no errors`);
  // A runtime error stops the program, and a program with compile errors never runs.
  if (errors.some(isRuntimeError) && errors.length > 1) {
    throw new Error(`${fileName}: a runtime error must be the only error`);
  }
  return errors;
}

/** Builds the tests from file names and contents, and throws if a file breaks the rules. */
export function buildProgramTests(
  files: ReadonlyMap<string, string>,
  errorCodes: ReadonlySet<string>,
): ProgramTest[] {
  // A misspelled result file would otherwise be ignored without anyone noticing.
  for (const fileName of files.keys()) {
    const match = /^(.+)\.(?:out|err)$/.exec(fileName);
    if (match && !files.has(`${match[1]}.jugnu`)) {
      throw new Error(`${fileName} has no matching ${match[1]}.jugnu`);
    }
  }

  const tests: ProgramTest[] = [];
  for (const [fileName, source] of files) {
    if (!fileName.endsWith('.jugnu')) continue;
    const name = fileName.slice(0, -'.jugnu'.length);
    const output = files.get(`${name}.out`);
    const errorText = files.get(`${name}.err`);

    if (output === undefined && errorText === undefined) {
      throw new Error(`${fileName} needs a .out or .err file`);
    }
    const expectedErrors =
      errorText === undefined ? [] : parseExpectedErrors(`${name}.err`, errorText, errorCodes);
    if (output !== undefined && expectedErrors.some((error) => !isRuntimeError(error))) {
      throw new Error(`${name}.out cannot exist: a program with compile errors never runs`);
    }

    tests.push({ name, source, expectedOutput: output ?? '', expectedErrors });
  }

  return tests.sort((a, b) => a.name.localeCompare(b.name));
}

/** Loads every program test in a folder. */
export function loadProgramTests(folder: string): ProgramTest[] {
  const spec = readFileSync(new URL('../../SPEC.md', import.meta.url), 'utf8');
  const files = new Map<string, string>();
  for (const fileName of readdirSync(folder)) {
    if (/\.(?:jugnu|out|err)$/.test(fileName)) {
      files.set(fileName, readFileSync(join(folder, fileName), 'utf8'));
    }
  }
  return buildProgramTests(files, readErrorCodes(spec));
}
