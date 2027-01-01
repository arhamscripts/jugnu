/** Collects bytes in the number formats that WebAssembly uses. */
export class ByteWriter {
  // A typed array that doubles when it is full. Copying a section is then one fast step.
  private buffer = new Uint8Array(64);
  private length = 0;

  get bytes(): Uint8Array<ArrayBuffer> {
    return this.buffer.slice(0, this.length);
  }

  get size(): number {
    return this.length;
  }

  byte(...values: number[]): this {
    let position = this.grow(values.length);
    for (const value of values) this.buffer[position++] = value;
    return this;
  }

  /**
   * LEB128: 7 bits per byte, lowest first. The top bit says that another byte follows, so small
   * numbers take one byte.
   */
  unsigned(value: number): this {
    let rest = value;
    while (rest >= 0x80) {
      this.byte((rest & 0x7f) | 0x80);
      rest >>>= 7;
    }
    this.byte(rest);
    return this;
  }

  /** LEB128 for a signed 32-bit number. The reader copies bit 6 of the last byte upwards. */
  signed(value: number): this {
    let rest = value | 0;
    for (;;) {
      const bits = rest & 0x7f;
      rest >>= 7; // keeps the sign, so a negative number ends as -1 and not 0
      const isNegative = (bits & 0x40) !== 0;
      if (rest === (isNegative ? -1 : 0)) {
        this.byte(bits);
        return this;
      }
      this.byte(bits | 0x80);
    }
  }

  float64(value: number): this {
    const start = this.grow(8);
    new DataView(this.buffer.buffer).setFloat64(start, value, true); // little-endian
    return this;
  }

  /** Names are ASCII, because both ours and Jugnu's identifiers are. */
  name(text: string): this {
    this.unsigned(text.length);
    for (let i = 0; i < text.length; i++) this.byte(text.charCodeAt(i));
    return this;
  }

  /** Adds another writer's bytes after their length, which is how WebAssembly marks sizes. */
  sized(content: ByteWriter): this {
    this.unsigned(content.length);
    const start = this.grow(content.length);
    this.buffer.set(content.buffer.subarray(0, content.length), start);
    return this;
  }

  /** Makes room for this many more bytes, and returns where they start. */
  private grow(count: number): number {
    const start = this.length;
    this.length += count;
    if (this.length > this.buffer.length) {
      const bigger = new Uint8Array(Math.max(this.length, this.buffer.length * 2));
      bigger.set(this.buffer);
      this.buffer = bigger;
    }
    return start;
  }
}
