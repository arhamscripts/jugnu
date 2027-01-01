import { execute, type Job } from './execute';

// This file runs inside the worker. The page starts it through runProgram.
self.onmessage = ({ data }: MessageEvent<Job>) => {
  execute(data, (message) => self.postMessage(message));
};
