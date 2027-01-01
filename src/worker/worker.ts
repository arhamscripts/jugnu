import type { BytecodeProgram } from '../compiler/codegen/vm/bytecode';
import { execute } from './execute';

// This file runs inside the worker. The page starts it through runProgram.
self.onmessage = ({ data }: MessageEvent<BytecodeProgram>) => {
  execute(data, (message) => self.postMessage(message));
};
