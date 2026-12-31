// Small helpers shared by the index-table codecs (Shift_JIS, EUC-JP,
// ISO-2022-JP) that decode into BMP code units.
import type { DecodeOptions } from "./codec";

/** U+FFFD, emitted in place of bytes that have no mapping. */
const REPLACEMENT = 0xfffd;

const CHUNK = 0x8000;

export interface TextWriter {
  push(unit: number): void;
  malformed(): void;
  finish(): string;
}

/** Joins UTF-16 code units, chunked to stay under the fromCharCode arg limit. */
export function createTextWriter(
  encoding: string,
  options: DecodeOptions,
): TextWriter {
  const units: number[] = [];
  let text = "";
  const flush = (): void => {
    text += String.fromCharCode.apply(null, units);
    units.length = 0;
  };
  const push = (unit: number): void => {
    units.push(unit);
    if (units.length === CHUNK) {
      flush();
    }
  };
  return {
    push,
    malformed() {
      if (options.onMalformed === "throw") {
        throw new Error(`Cannot decode the input as ${encoding}`);
      }
      push(REPLACEMENT);
    },
    finish() {
      flush();
      return text;
    },
  };
}
