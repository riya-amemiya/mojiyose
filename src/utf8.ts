// The two UTF-8 forms. These lean on the platform TextEncoder/TextDecoder and
// carry no index table, so they cost almost nothing in the bundle.
import { toBytes } from "./bytes";
import type { Codec, DecodeOptions } from "./codec";

const UTF8_BOM_BYTES = [0xef, 0xbb, 0xbf] as const;

let utf8Decoder: TextDecoder | undefined;
let utf8Encoder: TextEncoder | undefined;

function utf8Decode(input: Uint8Array, options: DecodeOptions = {}): string {
  if (options.onMalformed === "throw") {
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(input);
    } catch {
      throw new Error("Cannot decode the input as UTF-8");
    }
  }
  utf8Decoder ??= new TextDecoder("utf-8");
  return utf8Decoder.decode(input);
}

function utf8Encode(text: string): Uint8Array<ArrayBuffer> {
  utf8Encoder ??= new TextEncoder();
  return utf8Encoder.encode(text);
}

/** Returns true if `input` starts with the UTF-8 byte order mark. */
export function hasUtf8Bom(input: Uint8Array | ArrayBufferLike): boolean {
  const bytes = toBytes(input);
  return UTF8_BOM_BYTES.every((byte, i) => bytes[i] === byte);
}

/** Returns `input` without a leading UTF-8 BOM (a view; the input is unchanged). */
export function removeUtf8Bom<T extends ArrayBufferLike>(
  input: Uint8Array<T> | T,
): Uint8Array<T> {
  const bytes = toBytes(input);
  return hasUtf8Bom(bytes) ? bytes.subarray(3) : bytes;
}

export function prependUtf8Bom(input: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(input.length + 3);
  out[0] = UTF8_BOM_BYTES[0];
  out[1] = UTF8_BOM_BYTES[1];
  out[2] = UTF8_BOM_BYTES[2];
  out.set(input, 3);
  return out;
}

/** Returns `input` with a leading UTF-8 BOM, adding one only if absent. */
export function addUtf8Bom<T extends ArrayBufferLike>(
  input: Uint8Array<T> | T,
): Uint8Array<T | ArrayBuffer> {
  const bytes = toBytes(input);
  return hasUtf8Bom(bytes) ? bytes : prependUtf8Bom(bytes);
}

/** UTF-8 without a byte order mark. A leading BOM is ignored when decoding. */
export const utf8: Codec = {
  name: "utf-8",
  labels: [
    "unicode-1-1-utf-8",
    "unicode11utf8",
    "unicode20utf8",
    "utf8",
    "x-unicode20utf8",
  ],
  encode(text) {
    return utf8Encode(text);
  },
  decode(input, options) {
    return utf8Decode(input, options);
  },
};

/** UTF-8 prefixed with the EF BB BF byte order mark. */
export const utf8Bom: Codec = {
  name: "utf-8-bom",
  encode(text) {
    return addUtf8Bom(utf8Encode(text));
  },
  decode(input, options) {
    return utf8Decode(input, options);
  },
};
