/** Collects bytes in the number formats that WebAssembly uses. */
export class ByteWriter {
  readonly bytes: number[] = [];

  byte(...values: number[]): this {
    this.bytes.push(...values);
    return this;
  }

  /**
   * LEB128: 7 bits per byte, lowest first. The top bit says that another byte follows, so small
   * numbers take one byte.
   */
  unsigned(value: number): this {
    let rest = value;
    while (rest >= 0x80) {
      this.bytes.push((rest & 0x7f) | 0x80);
      rest >>>= 7;
    }
    this.bytes.push(rest);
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
        this.bytes.push(bits);
        return this;
      }
      this.bytes.push(bits | 0x80);
    }
  }

  float64(value: number): this {
    const view = new DataView(new ArrayBuffer(8));
    view.setFloat64(0, value, true); // little-endian
    for (let i = 0; i < 8; i++) this.bytes.push(view.getUint8(i));
    return this;
  }

  /** Names are ASCII, because both ours and Jugnu's identifiers are. */
  name(text: string): this {
    this.unsigned(text.length);
    for (let i = 0; i < text.length; i++) this.bytes.push(text.charCodeAt(i));
    return this;
  }

  /** Adds another writer's bytes after their length, which is how WebAssembly marks sizes. */
  sized(content: ByteWriter): this {
    this.unsigned(content.bytes.length);
    // Not push(...bytes): a big program has more bytes than a call can have arguments.
    for (const byte of content.bytes) this.bytes.push(byte);
    return this;
  }
}
