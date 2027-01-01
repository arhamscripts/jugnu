import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { extractSpecExamples } from './specExamples';

const fence = '```';

describe('extractSpecExamples', () => {
  it('pairs a jugnu block with the next output block, skipping other blocks', () => {
    const markdown = [
      'Intro',
      `${fence}jugnu`,
      'bolo(1);',
      'bolo(2);',
      fence,
      `${fence}ts`,
      'type Ignored = number;',
      fence,
      `${fence}output`,
      '1',
      '2',
      fence,
    ].join('\n');

    expect(extractSpecExamples(markdown)).toEqual([
      { line: 2, source: 'bolo(1);\nbolo(2);\n', expectedOutput: '1\n2\n' },
    ]);
  });

  it('rejects a jugnu block with no output before the next one', () => {
    const markdown = [
      `${fence}jugnu`, 'bolo(1);', fence,
      `${fence}jugnu`, 'bolo(2);', fence,
      `${fence}output`, '2', fence,
    ].join('\n');

    expect(() => extractSpecExamples(markdown)).toThrow('line 1 has no output block');
  });

  it('rejects a jugnu block with no output at the end of the file', () => {
    const markdown = [`${fence}jugnu`, 'bolo(1);', fence].join('\n');
    expect(() => extractSpecExamples(markdown)).toThrow('line 1 has no output block');
  });

  it('rejects a block that is never closed', () => {
    expect(() => extractSpecExamples(`${fence}jugnu\nbolo(1);`)).toThrow('line 1 is never closed');
  });

  it('finds every sample program in SPEC.md', () => {
    const spec = readFileSync(new URL('../../SPEC.md', import.meta.url), 'utf8');
    const outputs = extractSpecExamples(spec).map((example) => example.expectedOutput);

    expect(outputs).toEqual([
      'Jawab: 120\nBara number\n',
      '25\n',
      '3\n7\n19\n42\n',
      'Average: 84.5\nPass\n',
    ]);
  });
});
