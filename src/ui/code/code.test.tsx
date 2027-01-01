import { describe, expect, it } from 'vitest';
import { textOf } from '../../../tests/support/markup';
import { compile } from '../../compiler/index';
import { CodePanel } from './CodePanel';

const good = compile('bol(2 + 3);');
if (!good.bytecode || !good.wasm) throw new Error('The sample program should compile');
const { bytecode, wasm } = good;

describe('Code', () => {
  it('Code shows the bytecode beside the WAT', () => {
    const text = textOf(<CodePanel bytecode={bytecode} wat={wasm.wat} />);
    expect(text).toContain('PUSH 5 PRINT 1 RETURN');
    expect(text).toContain('(module');
    expect(text).toContain('i32.const 5 call $host.printNumber');
  });

  it('Code shows the bytecode, and says so if the program runs only on the VM', () => {
    const text = textOf(<CodePanel bytecode={bytecode} wat={null} />);
    expect(text).toContain('PUSH 5 PRINT 1 RETURN');
    expect(text).toContain('WebAssembly ke liye bohat bara hai');
    expect(text).toContain('sirf VM par');
  });
});
