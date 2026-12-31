import { beforeAll, describe, expect, it } from "vite-plus/test";
import { eucJp, eucJpEncode } from "../src/euc-jp";
import { detect, registerCodec, shiftJis, shiftJisEncode } from "../src/index";
import { iso2022Jp, iso2022JpEncode } from "../src/iso-2022-jp";

const text = "\u65e5\u672c\u8a9e\u306e\u30c6\u30b9\u30c8";

describe("detect with only the default codecs", () => {
  it("reports legacy bytes as shift_jis", () => {
    expect(detect(shiftJisEncode(text))).toBe("shift_jis");
    expect(detect(eucJpEncode(text))).toBe("shift_jis");
  });

  it("reports ISO-2022-JP bytes as utf-8", () => {
    expect(detect(iso2022JpEncode(text))).toBe("utf-8");
  });

  it("falls back to shift_jis when no codec claims the bytes", () => {
    expect(detect(Uint8Array.of(0xff, 0xff))).toBe("shift_jis");
  });
});

describe("detect with EUC-JP and ISO-2022-JP registered", () => {
  beforeAll(() => {
    registerCodec(eucJp);
    registerCodec(iso2022Jp);
  });

  it("tells the encodings apart", () => {
    expect(detect(shiftJisEncode(text))).toBe("shift_jis");
    expect(detect(eucJpEncode(text))).toBe("euc-jp");
    expect(detect(iso2022JpEncode(text))).toBe("iso-2022-jp");
    expect(detect(new TextEncoder().encode(text))).toBe("utf-8");
  });

  it("accepts bytes that end inside a character", () => {
    expect(detect(shiftJisEncode(text).subarray(0, -1))).toBe("shift_jis");
    expect(detect(eucJpEncode(text).subarray(0, -1))).toBe("euc-jp");
  });

  it("reports half-width katakana as shift_jis", () => {
    expect(detect(shiftJisEncode("\uff94\uff8f\uff80\uff9e"))).toBe(
      "shift_jis",
    );
  });

  it("reports ASCII as utf-8", () => {
    expect(detect(new TextEncoder().encode("plain ascii"))).toBe("utf-8");
  });

  it("reports ASCII with terminal escapes as utf-8", () => {
    expect(detect(new TextEncoder().encode("\u001b[31mred\u001b(B"))).toBe(
      "utf-8",
    );
  });
});

describe("codec scores", () => {
  it("rules out ASCII for the 8-bit encodings", () => {
    const ascii = new TextEncoder().encode("plain ascii");
    expect(shiftJis.detect?.(ascii)).toBe(0);
    expect(eucJp.detect?.(ascii)).toBe(0);
  });

  it("scores level 1 characters above level 2 and unlisted ones", () => {
    expect(eucJp.detect?.(eucJpEncode("\u4e9c"))).toBe(1);
    expect(eucJp.detect?.(eucJpEncode("\u9f4b"))).toBe(0);
    expect(eucJp.detect?.(Uint8Array.of(0x8f, 0xa2, 0xaf))).toBe(0);
  });

  it("recognizes every escape that switches to Japanese", () => {
    for (const escape of [
      [0x24, 0x40],
      [0x24, 0x42],
      [0x28, 0x49],
      [0x28, 0x4a],
    ]) {
      expect(iso2022Jp.detect?.(Uint8Array.of(0x1b, ...escape))).toBe(1);
    }
  });

  it("rules out ISO-2022-JP for bytes above 0x7F", () => {
    expect(iso2022Jp.detect?.(Uint8Array.of(0x1b, 0x24, 0x42, 0xff))).toBe(0);
  });
});

describe("custom codecs", () => {
  it("are never reported without a detect method", () => {
    registerCodec({ ...shiftJis, name: "silent", detect: undefined });
    expect(detect(shiftJisEncode(text))).toBe("shift_jis");
  });

  it("are reported when they score highest", () => {
    registerCodec({ ...shiftJis, name: "custom", detect: () => 2 });
    expect(detect(shiftJisEncode(text))).toBe("custom");
  });
});
