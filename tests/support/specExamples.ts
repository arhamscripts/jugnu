export interface SpecExample {
  line: number; // where the block starts in SPEC.md, for test names
  source: string;
  expectedOutput: string;
}

interface FencedBlock {
  language: string;
  line: number;
  text: string;
}

function readFencedBlocks(markdown: string): FencedBlock[] {
  const blocks: FencedBlock[] = [];
  let open: FencedBlock | null = null;

  for (const [index, line] of markdown.split('\n').entries()) {
    if (open === null) {
      if (line.startsWith('```')) {
        open = { language: line.slice(3).trim(), line: index + 1, text: '' };
      }
    } else if (line.trimEnd() === '```') {
      blocks.push(open);
      open = null;
    } else {
      open.text += `${line}\n`;
    }
  }

  if (open !== null) throw new Error(`The block at line ${open.line} is never closed`);
  return blocks;
}

/** Finds every `jugnu` block and the `output` block that belongs to it. */
export function extractSpecExamples(markdown: string): SpecExample[] {
  const examples: SpecExample[] = [];
  let program: FencedBlock | null = null;

  // A program without an output block would silently go untested, so it is an error.
  const requireNoPendingProgram = () => {
    if (program !== null) {
      throw new Error(`The jugnu block at line ${program.line} has no output block`);
    }
  };

  for (const block of readFencedBlocks(markdown)) {
    if (block.language === 'jugnu') {
      requireNoPendingProgram();
      program = block;
    } else if (block.language === 'output' && program !== null) {
      examples.push({ line: program.line, source: program.text, expectedOutput: block.text });
      program = null;
    }
  }

  requireNoPendingProgram();
  return examples;
}
