import { describe, expect, it } from "vite-plus/test";
import { shiftJisDecode, shiftJisEncode } from "../src/index";

const samples = [
  "こんにちは、世界！",
  "ＡＢＣ１２３ｱｲｳ",
  "半角カナと全角カナ",
  "亜唖娃阿哀愛挨",
  "日本語のテスト文字列",
  "ひらがな　カタカナ　漢字",
];

describe("shift_jis round trip", () => {
  for (const sample of samples) {
    it(`re-decodes ${sample} to the original`, () => {
      const bytes = shiftJisEncode(sample);
      expect(shiftJisDecode(bytes)).toBe(sample);
    });
  }
});

describe("agreement with the platform Shift_JIS decoder", () => {
  for (const sample of samples) {
    it(`decodes ${sample} like TextDecoder`, () => {
      const bytes = shiftJisEncode(sample);
      const reference = new TextDecoder("shift_jis").decode(bytes);
      expect(shiftJisDecode(bytes)).toBe(reference);
    });
  }
});

describe("known byte sequences", () => {
  it("encodes あ as 0x82 0xA0", () => {
    expect(Array.from(shiftJisEncode("あ"))).toEqual([0x82, 0xa0]);
  });

  it("encodes 亜 as 0x88 0x9F", () => {
    expect(Array.from(shiftJisEncode("亜"))).toEqual([0x88, 0x9f]);
  });

  it("encodes U+6F3E with a lead byte above 0x9F as 0xE0 0x40", () => {
    expect(Array.from(shiftJisEncode("\u6f3e"))).toEqual([0xe0, 0x40]);
  });

  it("encodes half-width katakana ｱ as the single byte 0xB1", () => {
    expect(Array.from(shiftJisEncode("ｱ"))).toEqual([0xb1]);
  });

  it("maps U+00A5 to 0x5C and U+203E to 0x7E", () => {
    expect(Array.from(shiftJisEncode("¥‾"))).toEqual([0x5c, 0x7e]);
  });

  it("encodes U+2212 as the full-width hyphen-minus", () => {
    expect(Array.from(shiftJisEncode("\u2212"))).toEqual([0x81, 0x7c]);
  });

  it("decodes end-user-defined characters to the Private Use Area", () => {
    expect(shiftJisDecode(Uint8Array.of(0xf0, 0x40))).toBe("\ue000");
  });

  it("leaves ASCII untouched", () => {
    expect(Array.from(shiftJisEncode("Hello"))).toEqual([
      0x48, 0x65, 0x6c, 0x6c, 0x6f,
    ]);
  });
});

describe("unmappable characters", () => {
  it("replaces them with ? by default", () => {
    expect(Array.from(shiftJisEncode("A\u{1f600}B"))).toEqual([
      0x41, 0x3f, 0x42,
    ]);
  });

  it('throws when onUnmappable is "throw"', () => {
    expect(() =>
      shiftJisEncode("\u{1f600}", { onUnmappable: "throw" }),
    ).toThrow(/Cannot encode/);
  });

  it("encodes the string returned by an onUnmappable function", () => {
    expect(
      Array.from(shiftJisEncode("\u301c", { onUnmappable: () => "\uff5e" })),
    ).toEqual([0x81, 0x60]);
  });

  it("replaces unmappable characters of the returned string with ?", () => {
    expect(
      Array.from(
        shiftJisEncode("\u{1f600}", {
          onUnmappable: (character) => `[${character}]`,
        }),
      ),
    ).toEqual([0x5b, 0x3f, 0x5d]);
  });
});

describe("long input", () => {
  it("round-trips text longer than one decoding chunk", () => {
    const text = "\u3042a".repeat(0x8000);
    expect(shiftJisDecode(shiftJisEncode(text))).toBe(text);
  });
});

describe("malformed Shift_JIS input", () => {
  const cases: [name: string, bytes: number[], expected: string][] = [
    ["a byte that starts no character", [0xa0, 0xff], "\ufffd\ufffd"],
    ["an invalid trail byte", [0x82, 0xfd], "\ufffd"],
    ["an unmapped pointer", [0x85, 0x40], "\ufffd@"],
    ["a pointer past the index", [0xfc, 0xfc], "\ufffd"],
  ];
  for (const [name, bytes, expected] of cases) {
    it(`replaces ${name} with U+FFFD`, () => {
      expect(shiftJisDecode(Uint8Array.from(bytes))).toBe(expected);
    });
  }

  it("replaces a dangling lead byte with U+FFFD", () => {
    expect(shiftJisDecode(Uint8Array.of(0x82))).toBe("�");
  });

  it("reprocesses an ASCII trail byte after the replacement character", () => {
    expect(shiftJisDecode(Uint8Array.of(0x82, 0x20))).toBe("� ");
  });

  it('throws when onMalformed is "throw"', () => {
    expect(() =>
      shiftJisDecode(Uint8Array.of(0x82), { onMalformed: "throw" }),
    ).toThrow(/Cannot decode/);
  });
});
