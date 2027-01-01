import type { WasmProgram } from '../compiler/codegen/wasm/generateWasm';
import type { Diagnostic, NodeId, Span } from '../compiler/shared/types';
import { DEFAULT_LIMITS, type Limits } from './limits';
import { Printer } from './printer';
import { TextBudget } from './textBudget';
import { formatValue, type BaseValue } from './value';

/** Thrown to leave the WebAssembly code after a runtime error, which is already recorded. */
class Trap extends Error {}

/**
 * The JavaScript side of a WebAssembly program. WebAssembly only has numbers, so texts live in
 * a table here and the program holds their positions in it.
 */
export class WasmHost {
  error: Diagnostic | null = null;
  private readonly texts: string[];
  private readonly line: string[] = []; // the values of the `bolo` that is running
  private readonly limits: Limits;
  private readonly budget: TextBudget;
  private readonly printer: Printer;

  constructor(
    private readonly program: Pick<WasmProgram, 'texts' | 'blame'>,
    private readonly onCheckpoint: (at: Span) => void = () => undefined,
    limits: Partial<Limits> = {},
  ) {
    this.texts = [...program.texts];
    this.limits = { ...DEFAULT_LIMITS, ...limits };
    this.budget = new TextBudget(this.limits);
    this.printer = new Printer(this.limits);
  }

  get output(): string {
    return this.printer.output;
  }

  /** The functions the program calls. helpers.ts lists the types they have in WebAssembly. */
  readonly imports = {
    trap: (code: number, node: NodeId, a: number, b: number): void =>
      this.fail(`E${code}`, node, this.details(code, a, b)),
    checkpoint: (node: NodeId): void => this.onCheckpoint(this.spanOf(node)),

    printNumber: (value: number): void => this.addToLine({ type: 'number', value }),
    printDecimal: (value: number): void => this.addToLine({ type: 'decimal', value }),
    printText: (handle: number): void => this.addToLine(this.text(handle)),
    printYesno: (value: number): void => this.addToLine({ type: 'yesno', value: value === 1 }),
    printEnd: (node: NodeId): void => {
      const passed = this.printer.print(this.line.splice(0));
      if (passed) this.fail('E508', node, passed);
    },

    join: (left: number, right: number, node: NodeId): number =>
      this.addText(this.budget.join(this.text(left).value, this.text(right).value), node),
    textEqual: (left: number, right: number): number =>
      this.text(left).value === this.text(right).value ? 1 : 0,
    numberToText: (value: number, node: NodeId): number =>
      this.addText(this.budget.convert({ type: 'number', value }), node),
    decimalToText: (value: number, node: NodeId): number =>
      this.addText(this.budget.convert({ type: 'decimal', value }), node),
    textToText: (handle: number, node: NodeId): number =>
      this.addText(this.budget.convert(this.text(handle)), node),
    yesnoToText: (value: number, node: NodeId): number =>
      this.addText(this.budget.convert({ type: 'yesno', value: value === 1 }), node),
  };

  /**
   * Call this with whatever the program threw. It throws again if that was a bug in Jugnu.
   * `lastCall` is the node of the last function call, or 0. `depth` counts the calls still open.
   */
  handle(error: unknown, lastCall: NodeId, depth: number): void {
    if (error instanceof Trap) return;
    // Browsers report a full call stack in two ways. Ours ran out before 1,000 nested calls.
    const isFullStack =
      error instanceof RangeError || (error instanceof Error && error.name === 'InternalError');
    if (!isFullStack || lastCall === 0) throw error;
    // `depth` instead of `limit` gives this case its own sentence in the catalog (SPEC 7.7).
    this.record('E505', lastCall, { depth: String(depth) });
  }

  private details(code: number, a: number, b: number): Record<string, string> {
    switch (code) {
      case 502:
        return { index: String(a), length: String(b) };
      case 503:
        return { size: String(a) };
      case 504:
        return { value: formatValue({ type: 'decimal', value: a }) };
      case 505:
        return { limit: String(this.limits.callDepth) };
      default:
        return {};
    }
  }

  private addToLine(value: BaseValue): void {
    this.line.push(formatValue(value));
  }

  private text(handle: number): { type: 'text'; value: string } {
    if (!(handle in this.texts)) throw new Error(`Compiler bug: there is no text ${handle}`);
    return { type: 'text', value: this.texts[handle] };
  }

  /** Returns the new text's handle. `text` is null if it would have passed a limit. */
  private addText(text: string | null, node: NodeId): number {
    if (text === null) return this.fail('E509', node, {});
    return this.texts.push(text) - 1;
  }

  private fail(code: string, node: NodeId, args: Record<string, string>): never {
    this.record(code, node, args);
    throw new Trap(code);
  }

  private record(code: string, node: NodeId, args: Record<string, string>): void {
    this.error = { code, severity: 'error', phase: 'runtime', span: this.spanOf(node), args };
  }

  private spanOf(node: NodeId): Span {
    const span = this.program.blame.get(node);
    if (!span) throw new Error(`Compiler bug: node ${node} has no source position`);
    return span;
  }
}
