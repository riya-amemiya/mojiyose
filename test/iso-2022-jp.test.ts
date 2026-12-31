import { describe, expect, it } from "vite-plus/test";
import {
  iso2022Jp,
  iso2022JpDecode,
  iso2022JpEncode,
} from "../src/iso-2022-jp";

const samples = [
  "こんにちは、世界！",
  "亜唖娃阿哀愛挨",
  "日本語のテスト文字列",
  "ひらがな　カタカナ　漢字",
  "Mixed ASCII と日本語 123",
  "改行\nを含む\tテキスト",
];

describe("iso-2022-jp round trip", () => {
  for (const sample of samples) {
    it(`re-decodes ${sample} to the original`, () => {
      expect(iso2022JpDecode(iso2022JpEncode(sample))).toBe(sample);
    });
  }
});

describe("agreement with the platform ISO-2022-JP decoder", () => {
  for (const sample of samples) {
    it(`decodes ${sample} like TextDecoder`, () => {
      const bytes = iso2022JpEncode(sample);
      const reference = new TextDecoder("iso-2022-jp").decode(bytes);
      expect(iso2022JpDecode(bytes)).toBe(reference);
    });
  }
});

describe("known byte sequences", () => {
  it("wraps あ in the jis0208 escape and returns to ASCII", () => {
    expect(Array.from(iso2022JpEncode("あ"))).toEqual([
      0x1b, 0x24, 0x42, 0x24, 0x22, 0x1b, 0x28, 0x42,
    ]);
  });

  it("only switches state around the kanji in mixed text", () => {
    expect(Array.from(iso2022JpEncode("Aあ"))).toEqual([
      0x41, 0x1b, 0x24, 0x42, 0x24, 0x22, 0x1b, 0x28, 0x42,
    ]);
  });

  it("uses the Roman escape for U+00A5", () => {
    expect(Array.from(iso2022JpEncode("¥"))).toEqual([
      0x1b, 0x28, 0x4a, 0x5c, 0x1b, 0x28, 0x42,
    ]);
  });

  it("encodes half-width katakana as full-width", () => {
    expect(Array.from(iso2022JpEncode("\uff71"))).toEqual([
      0x1b, 0x24, 0x42, 0x25, 0x22, 0x1b, 0x28, 0x42,
    ]);
  });

  it("encodes a half-width voiced mark as its own full-width mark", () => {
    expect(iso2022JpDecode(iso2022JpEncode("\uff8a\uff9f"))).toBe(
      "\u30cf\u309c",
    );
  });

  it("stays in the Roman set for U+203E and shared ASCII", () => {
    expect(Array.from(iso2022JpEncode("\u203eA\\"))).toEqual([
      0x1b, 0x28, 0x4a, 0x7e, 0x41, 0x1b, 0x28, 0x42, 0x5c,
    ]);
  });

  it("encodes U+2212 as the full-width hyphen-minus", () => {
    expect(iso2022JpDecode(iso2022JpEncode("\u2212"))).toBe("\uff0d");
  });

  it("leaves pure ASCII untouched", () => {
    expect(Array.from(iso2022JpEncode("Hello"))).toEqual([
      0x48, 0x65, 0x6c, 0x6c, 0x6f,
    ]);
  });

  it("decodes an explicit escape sequence", () => {
    const bytes = Uint8Array.of(0x1b, 0x24, 0x42, 0x24, 0x22, 0x1b, 0x28, 0x42);
    expect(iso2022JpDecode(bytes)).toBe("あ");
  });
});

describe("characters the encoder cannot represent", () => {
  it("replaces them with ? by default", () => {
    expect(Array.from(iso2022JpEncode("\u{1f600}"))).toEqual([0x3f]);
  });

  it('throws when onUnmappable is "throw"', () => {
    expect(() =>
      iso2022JpEncode("\u{1f600}", { onUnmappable: "throw" }),
    ).toThrow(/Cannot encode/);
  });

  it("returns to ASCII before emitting the replacement", () => {
    // A kanji puts the encoder in the jis0208 state; the unmappable emoji must
    // first reset to ASCII so the "?" decodes unambiguously.
    const bytes = iso2022JpEncode("漢\u{1f600}");
    expect(iso2022JpDecode(bytes)).toBe("漢?");
    expect(new TextDecoder("iso-2022-jp").decode(bytes)).toBe("漢?");
  });

  it("encodes the string returned by an onUnmappable function", () => {
    const bytes = iso2022JpEncode("\u6f22\u301c\u6f22", {
      onUnmappable: () => "\uff5e",
    });
    expect(iso2022JpDecode(bytes, { onMalformed: "throw" })).toBe(
      "\u6f22\uff5e\u6f22",
    );
  });

  it("drops the character when an onUnmappable function returns an empty string", () => {
    const bytes = iso2022JpEncode("\u6f22\u001b\u6f22", {
      onUnmappable: () => "",
    });
    expect(iso2022JpDecode(bytes, { onMalformed: "throw" })).toBe(
      "\u6f22\u6f22",
    );
  });

  it("replaces unmappable characters of the returned string with ?", () => {
    const bytes = iso2022JpEncode("\u{1f600}", {
      onUnmappable: (character) => `[${character}]`,
    });
    expect(iso2022JpDecode(bytes)).toBe("[?]");
  });
});

describe("decoder states", () => {
  const cases: [name: string, bytes: number[], expected: string][] = [
    [
      "decodes the Roman set",
      [0x1b, 0x28, 0x4a, 0x5c, 0x7e, 0x41, 0x1b, 0x28, 0x42],
      "\u00a5\u203eA",
    ],
    [
      "decodes half-width katakana",
      [0x1b, 0x28, 0x49, 0x21, 0x5f, 0x1b, 0x28, 0x42],
      "\uff61\uff9f",
    ],
    [
      "decodes the older jis0208 escape",
      [0x1b, 0x24, 0x40, 0x24, 0x22],
      "\u3042",
    ],
  ];
  for (const [name, bytes, expected] of cases) {
    it(name, () => {
      expect(iso2022JpDecode(Uint8Array.from(bytes))).toBe(expected);
    });
  }
});

describe("malformed input", () => {
  const cases: [name: string, bytes: number[], expected: string][] = [
    ["an unknown escape sequence", [0x1b, 0x41], "\ufffdA"],
    ["an unknown escape body", [0x1b, 0x28, 0x41], "\ufffd(A"],
    ["an escape at the end", [0x1b], "\ufffd"],
    ["an escape cut after its first byte", [0x1b, 0x28], "\ufffd("],
    ["shift codes and 8-bit bytes in ASCII", [0x0e, 0x80], "\ufffd\ufffd"],
    ["a shift code in the Roman set", [0x1b, 0x28, 0x4a, 0x0f], "\ufffd"],
    [
      "a byte outside the katakana range",
      [0x1b, 0x28, 0x49, 0x60, 0x21],
      "\ufffd\uff61",
    ],
    ["an invalid lead byte", [0x1b, 0x24, 0x42, 0x20], "\ufffd"],
    ["an invalid trail byte", [0x1b, 0x24, 0x42, 0x24, 0x20], "\ufffd"],
    ["an unmapped pointer", [0x1b, 0x24, 0x42, 0x29, 0x21], "\ufffd"],
    ["a dangling lead byte", [0x1b, 0x24, 0x42, 0x24], "\ufffd"],
    [
      "an escape inside a character",
      [0x1b, 0x24, 0x42, 0x24, 0x1b, 0x28, 0x42, 0x41],
      "\ufffdA",
    ],
    [
      "two escapes without output between them",
      [0x1b, 0x24, 0x42, 0x1b, 0x28, 0x42, 0x41],
      "\ufffdA",
    ],
  ];
  for (const [name, bytes, expected] of cases) {
    it(`replaces ${name} with U+FFFD`, () => {
      expect(iso2022JpDecode(Uint8Array.from(bytes))).toBe(expected);
    });
  }

  it('throws when onMalformed is "throw"', () => {
    expect(() =>
      iso2022JpDecode(Uint8Array.of(0x1b, 0x41), { onMalformed: "throw" }),
    ).toThrow(/Cannot decode/);
  });
});

describe("codec object", () => {
  it("exposes the same functions under the iso-2022-jp name", () => {
    expect(iso2022Jp.name).toBe("iso-2022-jp");
    expect(iso2022Jp.decode(iso2022Jp.encode("漢字"))).toBe("漢字");
  });
});
