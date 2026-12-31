// ISO-2022-JP codec implemented to the WHATWG Encoding Standard.
// https://encoding.spec.whatwg.org/#iso-2022-jp-decoder
//
// ISO-2022-JP is stateful: escape sequences switch between ASCII, the JIS X
// 0201 Roman set, half-width katakana (decode only) and the jis0208 plane. It
// reuses the shared jis0208 index; the only table this module adds is the small
// one that maps half-width katakana to full-width when encoding.
import { unpackUint16Table } from "./base64";
import { toBytes } from "./bytes";
import type {
  Codec,
  DecodeOptions,
  EncodeOptions,
  OnUnmappable,
} from "./codec";
import { createTextWriter } from "./decode-util";
import { createByteWriter } from "./encode-util";
import {
  ISO_2022_JP_KATAKANA_BASE64,
  ISO_2022_JP_KATAKANA_LENGTH,
} from "./iso-2022-jp-katakana-table";
import { jis0208DecodeIndex, jis0208EncodeMap } from "./jis0208";

let katakanaIndex: Uint16Array | undefined;
function iso2022JpKatakanaIndex(): Uint16Array {
  katakanaIndex ??= unpackUint16Table(
    ISO_2022_JP_KATAKANA_BASE64,
    ISO_2022_JP_KATAKANA_LENGTH,
  );
  return katakanaIndex;
}

const EOF = -1;

// Decoder states.
const ASCII = 0;
const ROMAN = 1;
const KATAKANA = 2;
const LEAD = 3;
const TRAIL = 4;
const ESCAPE_START = 5;
const ESCAPE = 6;

/**
 * Decodes an ISO-2022-JP byte sequence into a string. Invalid sequences and
 * unmapped pointers become U+FFFD, matching the WHATWG decoder, unless
 * `onMalformed` is "throw".
 */
export function iso2022JpDecode(
  input: Uint8Array | ArrayBufferLike,
  options: DecodeOptions = {},
): string {
  const bytes = toBytes(input);
  const jis0208 = jis0208DecodeIndex();
  const units = createTextWriter("ISO-2022-JP", options);
  // `prepend` holds bytes pushed back for reprocessing, read before `bytes`.
  const prepend: number[] = [];
  let i = 0;
  const next = (): number => {
    if (prepend.length > 0) {
      return prepend.shift() as number;
    }
    return i < bytes.length ? bytes[i++] : EOF;
  };

  let state = ASCII;
  let outputState = ASCII;
  let lead = 0;
  let outputFlag = false;

  for (;;) {
    const byte = next();
    switch (state) {
      case ASCII:
        if (byte === 0x1b) {
          state = ESCAPE_START;
        } else if (
          byte >= 0x00 &&
          byte <= 0x7f &&
          byte !== 0x0e &&
          byte !== 0x0f
        ) {
          outputFlag = false;
          units.push(byte);
        } else if (byte === EOF) {
          return units.finish();
        } else {
          outputFlag = false;
          units.malformed();
        }
        break;
      case ROMAN:
        if (byte === 0x1b) {
          state = ESCAPE_START;
        } else if (byte === 0x5c) {
          outputFlag = false;
          units.push(0x00a5);
        } else if (byte === 0x7e) {
          outputFlag = false;
          units.push(0x203e);
        } else if (
          byte >= 0x00 &&
          byte <= 0x7f &&
          byte !== 0x0e &&
          byte !== 0x0f
        ) {
          outputFlag = false;
          units.push(byte);
        } else if (byte === EOF) {
          return units.finish();
        } else {
          outputFlag = false;
          units.malformed();
        }
        break;
      case KATAKANA:
        if (byte === 0x1b) {
          state = ESCAPE_START;
        } else if (byte >= 0x21 && byte <= 0x5f) {
          outputFlag = false;
          units.push(0xff61 - 0x21 + byte);
        } else if (byte === EOF) {
          return units.finish();
        } else {
          outputFlag = false;
          units.malformed();
        }
        break;
      case LEAD:
        if (byte === 0x1b) {
          state = ESCAPE_START;
        } else if (byte >= 0x21 && byte <= 0x7e) {
          outputFlag = false;
          lead = byte;
          state = TRAIL;
        } else if (byte === EOF) {
          return units.finish();
        } else {
          outputFlag = false;
          units.malformed();
        }
        break;
      case TRAIL:
        if (byte === 0x1b) {
          state = ESCAPE_START;
          units.malformed();
        } else if (byte >= 0x21 && byte <= 0x7e) {
          state = LEAD;
          const pointer = (lead - 0x21) * 94 + byte - 0x21;
          const codePoint = jis0208[pointer];
          if (codePoint === 0) {
            units.malformed();
          } else {
            units.push(codePoint);
          }
        } else if (byte === EOF) {
          // Re-read EOF in the lead-byte state, which finishes.
          state = LEAD;
          units.malformed();
        } else {
          state = LEAD;
          units.malformed();
        }
        break;
      case ESCAPE_START:
        if (byte === 0x24 || byte === 0x28) {
          lead = byte;
          state = ESCAPE;
        } else {
          if (byte !== EOF) {
            prepend.unshift(byte);
          }
          outputFlag = false;
          state = outputState;
          units.malformed();
        }
        break;
      case ESCAPE: {
        const escapeLead = lead;
        lead = 0;
        let nextState = -1;
        if (escapeLead === 0x28 && byte === 0x42) {
          nextState = ASCII;
        } else if (escapeLead === 0x28 && byte === 0x4a) {
          nextState = ROMAN;
        } else if (escapeLead === 0x28 && byte === 0x49) {
          nextState = KATAKANA;
        } else if (escapeLead === 0x24 && (byte === 0x40 || byte === 0x42)) {
          nextState = LEAD;
        }
        if (nextState !== -1) {
          state = nextState;
          outputState = nextState;
          const seenOutput = outputFlag;
          outputFlag = true;
          if (seenOutput) {
            units.malformed();
          }
        } else {
          // Reprocess the escape body (escapeLead, then byte) in the output state.
          prepend.unshift(
            ...(byte === EOF ? [escapeLead] : [escapeLead, byte]),
          );
          outputFlag = false;
          state = outputState;
          units.malformed();
        }
        break;
      }
    }
  }
}

// Encoder states.
const ENC_ASCII = 0;
const ENC_ROMAN = 1;
const ENC_JIS0208 = 2;

const ENC_ESCAPES = [
  [0x1b, 0x28, 0x42],
  [0x1b, 0x28, 0x4a],
  [0x1b, 0x24, 0x42],
];

/**
 * Encodes a string into ISO-2022-JP bytes following the WHATWG encoder, which
 * has no katakana state and so writes half-width katakana as full-width. On
 * `"replace"` the encoder first returns to the ASCII state, then emits "?"
 * (0x3F), so the output stays valid.
 */
export function iso2022JpEncode(
  text: string,
  options: EncodeOptions = {},
): Uint8Array<ArrayBuffer> {
  const encodeIndex = jis0208EncodeMap();
  const katakana = iso2022JpKatakanaIndex();
  const out = createByteWriter(text.length);
  let state = ENC_ASCII;
  const switchTo = (nextState: number): void => {
    if (state !== nextState) {
      out.push(...ENC_ESCAPES[nextState]);
      state = nextState;
    }
  };

  const write = (chunk: string, onUnmappable: OnUnmappable): void => {
    for (const character of chunk) {
      let codePoint = character.codePointAt(0) as number;
      if (
        codePoint <= 0x7f &&
        codePoint !== 0x0e &&
        codePoint !== 0x0f &&
        codePoint !== 0x1b
      ) {
        if (state === ENC_JIS0208 || codePoint === 0x5c || codePoint === 0x7e) {
          switchTo(ENC_ASCII);
        }
        out.push(codePoint);
        continue;
      }
      if (codePoint === 0x00a5) {
        switchTo(ENC_ROMAN);
        out.push(0x5c);
        continue;
      }
      if (codePoint === 0x203e) {
        switchTo(ENC_ROMAN);
        out.push(0x7e);
        continue;
      }
      if (codePoint === 0x2212) {
        codePoint = 0xff0d;
      }
      if (codePoint >= 0xff61 && codePoint <= 0xff9f) {
        codePoint = katakana[codePoint - 0xff61];
      }
      const pointer = encodeIndex.get(codePoint);
      if (pointer === undefined) {
        if (typeof onUnmappable === "function") {
          write(onUnmappable(character), "replace");
          continue;
        }
        if (onUnmappable === "throw") {
          const hex = codePoint.toString(16).toUpperCase().padStart(4, "0");
          throw new Error(`Cannot encode U+${hex} in ISO-2022-JP`);
        }
        switchTo(ENC_ASCII);
        out.push(0x3f); // "?"
        continue;
      }
      switchTo(ENC_JIS0208);
      out.push(Math.floor(pointer / 94) + 0x21, (pointer % 94) + 0x21);
    }
  };

  write(text, options.onUnmappable ?? "replace");
  switchTo(ENC_ASCII);
  return out.finish();
}

const JAPANESE_ESCAPES = [
  [0x24, 0x40],
  [0x24, 0x42],
  [0x28, 0x49],
  [0x28, 0x4a],
];

/** ISO-2022-JP (JIS X 0208) per the WHATWG Encoding Standard. */
export const iso2022Jp: Codec = {
  name: "iso-2022-jp",
  labels: ["csiso2022jp"],
  encode: iso2022JpEncode,
  decode: iso2022JpDecode,
  detect(input) {
    const hasJapaneseEscape = input.some(
      (byte, i) =>
        byte === 0x1b &&
        JAPANESE_ESCAPES.some(
          ([intermediate, final]) =>
            input[i + 1] === intermediate && input[i + 2] === final,
        ),
    );
    return hasJapaneseEscape && input.every((byte) => byte <= 0x7f) ? 1 : 0;
  },
};
