import * as fc from "fast-check";
import { describe, expect, it } from "vite-plus/test";
import { eucJp } from "../src/euc-jp";
import { convert, decode, encode, shiftJis } from "../src/index";
import { iso2022Jp } from "../src/iso-2022-jp";

const bytes = fc.uint8Array({ maxLength: 64 });
const text = fc.string({ unit: "binary", maxLength: 32 });

for (const codec of [shiftJis, eucJp, iso2022Jp]) {
  const representable = Array.from({ length: 0x10000 }, (_, codePoint) =>
    String.fromCharCode(codePoint),
  ).filter(
    (character) =>
      codec.decode(codec.encode(character, { onUnmappable: () => "" })) ===
      character,
  );
  const representableText = fc.string({
    unit: fc.constantFrom(...representable),
    maxLength: 32,
  });

  describe(`${codec.name} properties`, () => {
    it("round-trips every representable string", async () => {
      await fc.assert(
        fc.property(representableText, (input) => {
          expect(codec.decode(codec.encode(input))).toBe(input);
        }),
      );
    });

    it("always encodes to well-formed bytes", async () => {
      await fc.assert(
        fc.property(text, text, (input, replacement) => {
          for (const onUnmappable of [
            "replace" as const,
            () => "",
            () => replacement,
          ]) {
            expect(() =>
              codec.decode(codec.encode(input, { onUnmappable }), {
                onMalformed: "throw",
              }),
            ).not.toThrow();
          }
        }),
      );
    });

    it("throws on exactly the bytes that decode to U+FFFD", async () => {
      await fc.assert(
        fc.property(bytes, (input) => {
          const strict = () => codec.decode(input, { onMalformed: "throw" });
          const lenient = codec.decode(input);
          if (lenient.includes("\ufffd")) {
            expect(strict).toThrow(/Cannot decode/);
          } else {
            expect(strict()).toBe(lenient);
          }
        }),
      );
    });

    it("converts to UTF-8 like decoding and encoding in two steps", async () => {
      await fc.assert(
        fc.property(bytes, (input) => {
          expect(convert(input, codec, "utf-8")).toEqual(
            encode(decode(input, codec), "utf-8"),
          );
        }),
      );
    });
  });
}

describe("utf-8 properties", () => {
  it("keeps any bytes when adding and removing the BOM", async () => {
    await fc.assert(
      fc.property(bytes, (input) => {
        const withBom = convert(input, "utf-8", "utf-8-bom");
        expect(Array.from(convert(withBom, "utf-8-bom", "utf-8"))).toEqual(
          Array.from(convert(input, "utf-8", "utf-8")),
        );
      }),
    );
  });

  it("treats an ArrayBuffer like the bytes it holds", async () => {
    await fc.assert(
      fc.property(bytes, (input) => {
        const buffer = Uint8Array.from(input).buffer;
        for (const from of ["utf-8", shiftJis, eucJp, iso2022Jp]) {
          expect(decode(buffer, from)).toBe(decode(input, from));
        }
      }),
    );
  });
});
