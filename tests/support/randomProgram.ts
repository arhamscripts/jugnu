import type { BaseType } from '../../src/compiler/shared/types';

const BASE_TYPES: readonly BaseType[] = ['number', 'decimal', 'text', 'yesno'];
const MAX_LOOP_DEPTH = 2;

interface Variable {
  name: string;
  type: BaseType;
  isArray: boolean;
  isFixed?: boolean; // a loop counter, which must not be changed or the loop may never end
}
interface Func {
  name: string;
  params: Variable[];
  returns: BaseType;
}

/**
 * Writes a random program that compiles without errors and always ends. It may still hit a
 * runtime error, such as a division by zero. The same seed always gives the same program, so a
 * failing test can be repeated.
 */
export function randomProgram(seed: number): string {
  return new Generator(seed).program();
}

class Generator {
  private readonly lines: string[] = [];
  private readonly functions: Func[] = [];
  private variables: Variable[] = [];
  private nextName = 1;
  private loopDepth = 0;
  private returns: BaseType | null = null;

  constructor(private state: number) {}

  program(): string {
    // A function may only call the ones before it, so there is no endless recursion.
    for (let i = this.random(3); i > 0; i--) this.func();
    this.statements(8);
    for (const variable of this.variables) this.printVariable(variable);
    return `${this.lines.join('\n')}\n`;
  }

  private func(): void {
    const params = Array.from({ length: this.random(4) }, () => this.newVariable(this.random(4) === 0));
    const returns = this.pick(BASE_TYPES);
    const name = `f${this.functions.length + 1}`;
    const list = params.map((param) => `${param.name}: ${param.type}${param.isArray ? '[]' : ''}`);
    this.lines.push(`scene ${name}(${list.join(', ')}): ${returns} {`);
    this.variables = [...params];
    this.returns = returns;
    this.statements(4);
    this.lines.push(`yelo ${this.expression(returns, 2)};`, '}');
    this.returns = null;
    this.variables = [];
    this.functions.push({ name, params, returns });
  }

  private statements(count: number): void {
    for (let i = this.random(count) + 1; i > 0; i--) this.statement();
  }

  private block(header: string): void {
    const outer = this.variables;
    this.variables = [...outer];
    this.lines.push(`${header} {`);
    this.statements(3);
    this.variables = outer;
  }

  private statement(): void {
    switch (this.random(12)) {
      case 0:
      case 1:
        return this.declaration(this.random(4) === 0);
      case 2:
      case 3:
      case 4:
        return this.assignment();
      case 5:
        this.block(`agar (${this.expression('yesno', 2)})`);
        if (this.random(2) === 0) this.block('} warna');
        this.lines.push('}');
        return;
      case 6:
        return this.loop();
      case 7:
        if (this.loopDepth > 0) {
          const keyword = this.pick(['bas', 'choro']);
          this.lines.push(`agar (${this.expression('yesno', 1)}) { ${keyword}; }`);
        } else if (this.returns) {
          const value = this.expression(this.returns, 1);
          this.lines.push(`agar (${this.expression('yesno', 1)}) { yelo ${value}; }`);
        }
        return;
      case 8:
      case 9:
        return this.copyThenChange();
      default: {
        const args = Array.from({ length: this.random(3) + 1 }, () =>
          this.expression(this.pick(BASE_TYPES), 2),
        );
        this.lines.push(`bolo(${args.join(', ')});`);
      }
    }
  }

  private declaration(isArray: boolean): void {
    const variable = this.newVariable(isArray);
    const value = isArray ? this.array(variable.type) : this.expression(variable.type, 3);
    this.lines.push(`rakho ${variable.name} = ${value};`);
    this.variables.push(variable);
  }

  private assignment(): void {
    const options = this.variables.filter((variable) => !variable.isFixed);
    if (options.length === 0) return this.declaration(false);
    const { name, type, isArray } = this.pick(options);
    const target = isArray && this.random(3) > 0 ? `${name}[${this.index(name)}]` : name;
    const value = isArray && target === name ? this.array(type) : this.expression(type, 3);
    this.lines.push(`${target} = ${value};`);
  }

  /**
   * Copies a variable, changes one of the two and prints both. Optimizers often get this wrong,
   * and it would rarely come up by chance. Copied arrays are the same array.
   */
  private copyThenChange(): void {
    const options = this.variables.filter((variable) => !variable.isFixed);
    if (options.length === 0) return this.declaration(false);
    const original = this.pick(options);
    const { type, isArray } = original;
    const copy = { ...original, name: `v${this.nextName++}` };
    const places = [original, copy].map(({ name }) => (isArray ? `${name}[0]` : name));
    this.lines.push(
      `rakho ${copy.name} = ${original.name};`,
      `bolo(${places.join(', ')});`,
      `${this.pick(places)} = ${this.expression(type, 2)};`,
      `bolo(${places.join(', ')});`,
    );
    this.variables.push(copy);
  }

  private loop(): void {
    if (this.loopDepth >= MAX_LOOP_DEPTH) return;
    this.loopDepth++;
    const counter: Variable = { ...this.newVariable(false), type: 'number', isFixed: true };
    const outer = this.variables;
    this.variables = [...outer, counter];
    const { name } = counter;
    this.block(`phirse (rakho ${name} = 0; ${name} < ${this.random(4)}; ${name} = ${name} + 1)`);
    this.lines.push('}');
    this.variables = outer;
    this.loopDepth--;
  }

  private printVariable({ name, isArray }: Variable): void {
    this.lines.push(isArray ? `bolo(kitne(${name}));` : `bolo(${name});`);
  }

  // ---- Expressions ----

  private expression(type: BaseType, depth: number): string {
    if (depth === 0 || this.random(5) === 0) return this.simple(type);
    const inner = (innerType: BaseType) => this.expression(innerType, depth - 1);
    const binary = (operators: string[], left: BaseType, right = left) =>
      `(${inner(left)} ${this.pick(operators)} ${inner(right)})`;

    if (this.random(6) === 0) {
      const call = this.call(type);
      if (call) return call;
    }
    switch (type) {
      case 'number':
        return this.pick([
          () => binary(['+', '-', '*'], 'number'),
          () => binary(['+', '-', '*'], 'number'),
          () => binary(['/', '%'], 'number'),
          () => `(-${inner('number')})`,
          () => `number(${inner('decimal')})`,
        ])();
      case 'decimal':
        return this.pick([
          () => binary(['+', '-', '*', '/'], 'decimal'),
          () => binary(['+', '-', '*', '/'], 'decimal', 'number'),
          () => `(-${inner('decimal')})`,
          () => `decimal(${inner('number')})`,
        ])();
      case 'text':
        return this.pick([
          () => binary(['+'], 'text'),
          () => `text(${inner(this.pick(BASE_TYPES))})`,
        ])();
      case 'yesno':
        return this.pick([
          () => binary(['aur', 'ya'], 'yesno'),
          () => binary(['<', '<=', '>', '>=', '==', '!='], 'number'),
          () => binary(['<', '<=', '>', '>=', '==', '!='], 'decimal', 'number'),
          () => binary(['==', '!='], this.pick(BASE_TYPES)),
          () => `(nahi ${inner('yesno')})`,
        ])();
    }
  }

  private simple(type: BaseType): string {
    const options = this.variables.filter((variable) => variable.type === type);
    if (options.length > 0 && this.random(4) > 0) {
      const { name, isArray } = this.pick(options);
      return isArray ? `${name}[${this.index(name)}]` : name;
    }
    switch (type) {
      case 'number':
        // 0 and 1 are common because the optimizer treats them specially.
        return this.pick(['0', '1', '1', '2', '3', '7', '100', '2147483647']);
      case 'decimal':
        return this.pick(['0.0', '1.0', '1.0', '0.5', '2.5', '1000000000000.0']);
      case 'text':
        return this.pick(['""', '"a"', '"Ali"', '"1"']);
      case 'yesno':
        return this.pick(['sahi', 'galat']);
    }
  }

  /** Usually inside the array, but sometimes outside, which is E502. */
  private index(array: string): string {
    if (this.random(12) === 0) return this.simple('number');
    return this.pick(['0', `kitne(${array}) - 1`]); // arrays are never empty
  }

  private array(type: BaseType): string {
    if (this.random(3) === 0) return `bharo(${this.random(3) + 1}, ${this.simple(type)})`;
    const elements = Array.from({ length: this.random(3) + 1 }, () => this.expression(type, 1));
    return `[${elements.join(', ')}]`;
  }

  private call(type: BaseType): string | null {
    const options = this.functions.filter((fn) => fn.returns === type);
    if (options.length === 0) return null;
    const { name, params } = this.pick(options);
    const args = params.map((param) => {
      if (!param.isArray) return this.expression(param.type, 1);
      const arrays = this.variables.filter((v) => v.isArray && v.type === param.type);
      return arrays.length > 0 ? this.pick(arrays).name : this.array(param.type);
    });
    return `${name}(${args.join(', ')})`;
  }

  // ---- Helpers ----

  private newVariable(isArray: boolean): Variable {
    return { name: `v${this.nextName++}`, type: this.pick(BASE_TYPES), isArray };
  }

  private pick<Item>(items: readonly Item[]): Item {
    return items[this.random(items.length)];
  }

  /** A whole number from 0 up to, but not including, `limit` (the mulberry32 generator). */
  private random(limit: number): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) % limit;
  }
}
