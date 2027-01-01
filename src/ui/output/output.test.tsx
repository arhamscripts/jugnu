import { describe, expect, it } from 'vitest';
import { textOf } from '../../../tests/support/markup';
import { LanguageContext } from '../language/language';
import { OutputPanel, type Run } from './OutputPanel';

describe('Output', () => {
  it('Output says to pick the VM if the program is too big for WebAssembly', () => {
    const text = textOf(<OutputPanel run={{ status: 'vm-only', output: '', error: null }} />);
    expect(text).toContain('sirf VM par');
    expect(text).toContain('VM chunein');
    expect(text).not.toContain('apni ghalti'); // it is not a crash
  });

  it('Output tells apart a program that has not run, printed nothing, or is still running', () => {
    const ended: Run = { status: 'ended', output: '', error: null };
    expect(textOf(<OutputPanel run={null} />)).toContain('Run dabayein');
    expect(textOf(<OutputPanel run={ended} />)).toContain('kuch print nahi kiya');
    expect(textOf(<OutputPanel run={{ ...ended, status: 'running' }} />)).toContain('chal raha hai');
  });

  it('Output shows what was printed before a runtime error, then the error', () => {
    const span = { start: 0, end: 1, line: 2, column: 1 };
    const error = { code: 'E501', severity: 'error', phase: 'runtime', span, args: {} } as const;
    expect(textOf(<OutputPanel run={{ status: 'ended', output: '1\n', error }} />)).toBe(
      '1 ✕ Error E501 Line 2: Zero se divide nahi kar sakte.',
    );
  });

  it('Output says that a crash is the fault of Jugnu, with what was printed before it', () => {
    const text = textOf(<OutputPanel run={{ status: 'crashed', output: '1\n', error: null }} />);
    expect(text).toContain('1 ✕');
    expect(text).toContain('Jugnu ki apni ghalti');
  });

  it('Output is in the language of the page', () => {
    const show = (run: Run | null) =>
      textOf(
        <LanguageContext value="en">
          <OutputPanel run={run} />
        </LanguageContext>,
      );
    const empty = { output: '', error: null };
    expect(show(null)).toBe('Press Run to run the program.');
    expect(show({ status: 'running', ...empty })).toBe('The program is running…');
    expect(show({ status: 'ended', ...empty })).toContain('printed nothing');
    expect(show({ status: 'crashed', ...empty })).toContain('a fault in Jugnu itself');
    expect(show({ status: 'vm-only', ...empty })).toMatch(/too big for WebAssembly.*Choose VM/);
  });
});
