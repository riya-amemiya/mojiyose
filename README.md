# mojiyose

A tiny, dependency-free TypeScript library that converts byte sequences between
Japanese legacy encodings and UTF-8.

The base import handles Shift_JIS, UTF-8, and UTF-8 without a byte order mark.
EUC-JP and ISO-2022-JP ship as separate imports so the default bundle never
pays for codecs it does not use, and any number of further encodings can be
added through the same plugin model.

The UTF-8 side uses the platform `TextEncoder` / `TextDecoder`. The legacy side
is implemented from the WHATWG Encoding Standard's indexes, with the same table
driving both encoding and decoding, so the mapping is identical in every runtime
rather than depending on the host's ICU build. Shift_JIS, EUC-JP and ISO-2022-JP
all share the single jis0208 index, so adding the latter two costs almost no
extra table data. There are no runtime dependencies, and each import ships only
the tables it needs.

## Install

```sh
npm install mojiyose
```

The type declarations support TypeScript 6.0 and later.

## Encodings

The base import registers three encodings, referenced by string literal:

**`"shift_jis"`**：Shift_JIS (JIS X 0208), the byte mapping defined by the
WHATWG Encoding Standard.

**`"utf-8"`**：UTF-8 without a byte order mark. This is the canonical meaning of
"UTF-8".

**`"utf-8-bom"`**：UTF-8 prefixed with the `EF BB BF` byte order mark.

Two more Japanese encodings ship as their own imports and are added through the
plugin model described below:

**`"euc-jp"`** (`mojiyose/euc-jp`)：EUC-JP, including the three-byte JIS X 0212
plane on the decode side.

**`"iso-2022-jp"`** (`mojiyose/iso-2022-jp`)：the stateful, escape-based
ISO-2022-JP.

Every encoding can also be referenced by the labels that the WHATWG Encoding
Standard lists for it, such as `"sjis"` or `"windows-31j"` for Shift_JIS and
`"utf8"` for UTF-8. Names and labels ignore case and surrounding whitespace.

## Usage

```ts
import { convert, decode, encode } from "mojiyose";

// Shift_JIS bytes -> UTF-8 bytes (no BOM)
const utf8 = convert(shiftJisBytes, "shift_jis", "utf-8");

// UTF-8 bytes -> Shift_JIS bytes
const sjis = convert(utf8Bytes, "utf-8", "shift_jis");

// Add or strip the BOM without touching the rest of the bytes
const withBom = convert(utf8Bytes, "utf-8", "utf-8-bom");
const withoutBom = convert(bomBytes, "utf-8-bom", "utf-8");

// Bytes <-> string directly
const text = decode(shiftJisBytes, "shift_jis");
const bytes = encode("日本語", "shift_jis");
```

`convert`, `decode`, and `encode` all operate on `Uint8Array`, so they work the
same in Node.js and the browser.

## Extra encodings

Encodings beyond the three built-ins are **codecs**: small modules that export a
`Codec` object and are imported on their own. Importing `mojiyose` never loads
them, so the default bundle stays limited to Shift_JIS and UTF-8.

A codec can be used in two ways. Pass the codec object straight to `convert`,
`encode`, or `decode`:

```ts
import { convert } from "mojiyose";
import { eucJp } from "mojiyose/euc-jp";

const utf8 = convert(eucJpBytes, eucJp, "utf-8");
```

Or register it once and refer to it by name everywhere afterwards:

```ts
import { convert, registerCodec } from "mojiyose";
import { iso2022Jp } from "mojiyose/iso-2022-jp";

registerCodec(iso2022Jp);
const utf8 = convert(isoBytes, "iso-2022-jp", "utf-8");
```

Registration is an explicit call rather than an import side effect, so the
codecs stay tree-shakeable. Each module also exports its lower-level functions:
`eucJpEncode` / `eucJpDecode` and `iso2022JpEncode` / `iso2022JpDecode`.

### Writing a codec

A `Codec` is a name plus the two directions, with optional `labels` for other
names, so a custom encoding is just an object:

```ts
import { type Codec, registerCodec } from "mojiyose";

const myCodec: Codec = {
  name: "my-encoding",
  labels: ["my-enc"],
  encode(text, options) {
    /* string -> Uint8Array */
  },
  decode(input, options) {
    /* Uint8Array -> string */
  },
};

registerCodec(myCodec);
```

`registerCodec(codec)` adds it, `getCodec(name)` returns the codec registered
under a name or label, and `listCodecs()` lists the registered names.

## API

### `convert(input, from, to, options?)`

Converts `input` (`Uint8Array`) from the `from` encoding to the `to` encoding
and returns a new `Uint8Array` that never shares memory with `input`.
Conversions between the two UTF-8 forms only add or remove the BOM and leave the
remaining bytes untouched, so they are lossless even when the input is not valid
UTF-8. `options` takes both `onMalformed` and `onUnmappable`, described below.

### `decode(input, from, options?)`

Decodes a `Uint8Array` in the `from` encoding into a string. A leading BOM is
ignored for both UTF-8 forms.

### `encode(text, to, options?)`

Encodes a string into a `Uint8Array` in the `to` encoding.

### `detect(input)`

Best-effort detection limited to these three encodings. A leading BOM is
reported as `"utf-8-bom"`; otherwise valid UTF-8 is reported as `"utf-8"`, and
any remaining byte sequence is assumed to be `"shift_jis"`. Pure ASCII is valid
UTF-8 and is reported as `"utf-8"`.

```ts
import { detect } from "mojiyose";

detect(bytes); // "shift_jis" | "utf-8" | "utf-8-bom"
```

### BOM helpers

`hasUtf8Bom(input)` returns whether `input` starts with the UTF-8 BOM.
`addUtf8Bom(input)` returns the bytes with a BOM, adding one only if absent.
`removeUtf8Bom(input)` returns the bytes without a leading BOM.

### Malformed input

The `options.onMalformed` setting controls what `decode` and `convert` do with
bytes that are not valid in the source encoding:

```ts
decode(bytes, "shift_jis"); // default "replace" -> U+FFFD
decode(bytes, "shift_jis", { onMalformed: "throw" }); // throws instead
```

With `"throw"`, `convert` also rejects invalid UTF-8 between the two UTF-8
forms.

### Unmappable characters

The legacy encodings cannot represent every character. The `options.onUnmappable`
setting controls what `encode` and `convert` do when a target encoding hits one;
it is ignored for UTF-8, which represents everything:

```ts
encode("😀", "shift_jis"); // default "replace" -> a "?" (0x3F) byte
encode("😀", "shift_jis", { onUnmappable: "throw" }); // throws instead
```

A function receives the character and returns the string to encode in its place.
Characters of that string with no mapping become `"?"`. The WHATWG tables have
no entry for the wave dash U+301C, for example, but map the full-width tilde
U+FF5E:

```ts
encode("10\u301c20", "shift_jis", {
  onUnmappable: (character) => (character === "\u301c" ? "\uff5e" : "?"),
});
```

ISO-2022-JP has no half-width katakana on the encode side, so its encoder writes
those characters as full-width katakana, as the WHATWG Encoding Standard
specifies. A half-width voiced sound mark becomes a separate full-width mark. On
`"replace"` the encoder first returns to the ASCII state so the `"?"` byte stays
unambiguous.

### Lower-level Shift_JIS access

`shiftJisEncode(text, options?)` and `shiftJisDecode(input, options?)` are
exported for callers that only need the Shift_JIS codec.

## How the tables are built

The `src/*-table.ts` modules are generated from the canonical WHATWG
`index-jis0208.txt`, `index-jis0212.txt` and `index-iso-2022-jp-katakana.txt` by
`scripts/generate-table.ts`. Each generated module embeds its index as a
base64-encoded little-endian `Uint16` array keyed by pointer, and the runtime
builds the decode array and encode map from it at first use. jis0208 is shared
by the Shift_JIS, EUC-JP and ISO-2022-JP codecs; jis0212 is loaded only by
`mojiyose/euc-jp`, and the katakana index only by `mojiyose/iso-2022-jp`.
Regenerate them with:

```sh
bun run generate:table
```

## License

MIT
