export interface ByteWriter {
  push(...values: number[]): void;
  finish(): Uint8Array<ArrayBuffer>;
}

export function createByteWriter(capacity: number): ByteWriter {
  let bytes = new Uint8Array(capacity);
  let length = 0;
  return {
    push(...values) {
      if (length + values.length > bytes.length) {
        const grown = new Uint8Array((length + values.length) * 2);
        grown.set(bytes);
        bytes = grown;
      }
      for (const value of values) {
        bytes[length++] = value;
      }
    },
    finish() {
      return bytes.slice(0, length);
    },
  };
}
