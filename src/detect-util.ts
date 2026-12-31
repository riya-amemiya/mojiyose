import { jis0208EncodeMap } from "./jis0208";

const LEVEL_2_KANJI_POINTER = 47 * 94;

export function scoreJapanese(
  input: Uint8Array,
  decode: (input: Uint8Array) => string,
): number {
  if (input.every((byte) => byte <= 0x7f)) {
    return 0;
  }
  const encodeIndex = jis0208EncodeMap();
  let score = 0;
  let total = 0;
  for (const character of decode(input)) {
    const codePoint = character.codePointAt(0) as number;
    if (codePoint <= 0x7f) {
      continue;
    }
    total++;
    if (codePoint === 0xfffd) {
      score--;
    } else if (codePoint >= 0xff61 && codePoint <= 0xff9f) {
      score += 0.8;
    } else if (
      (encodeIndex.get(codePoint) ?? LEVEL_2_KANJI_POINTER) <
      LEVEL_2_KANJI_POINTER
    ) {
      score++;
    }
  }
  return Math.max(0, score / total);
}
