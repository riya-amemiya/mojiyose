// The codec contract and the registry that backs the plugin model. A codec is
// just a name plus the two byte<->string directions; extra encodings ship as
// their own modules exporting a Codec and are pulled in only when imported,
// so the base bundle stays limited to what `index.ts` registers by default.

/** Controls how an encoder handles characters the target cannot represent. */
export type OnUnmappable =
  | "replace"
  | "throw"
  | ((character: string) => string);

export interface EncodeOptions {
  /**
   * Behaviour for a character with no mapping in the target encoding.
   * "replace" (the default) emits "?" (0x3F); "throw" raises an error; a
   * function returns the string to encode in place of the character, and any
   * character of that string with no mapping becomes "?".
   * Ignored by encodings, such as UTF-8, that can represent every character.
   */
  onUnmappable?: OnUnmappable;
}

/** Controls how a decoder handles bytes that are not valid in the source. */
export type OnMalformed = "replace" | "throw";

export interface DecodeOptions {
  /**
   * Behaviour for bytes that are not valid in the source encoding.
   * "replace" (the default) emits U+FFFD; "throw" raises an error.
   */
  onMalformed?: OnMalformed;
}

/** A reversible mapping between a string and bytes in one encoding. */
export interface Codec {
  /** The lookup name, e.g. `"shift_jis"`. Its lower case is the registry key. */
  readonly name: string;
  /** Other names that resolve to this codec, ignoring case. */
  readonly labels?: readonly string[];
  /** Encodes a string into bytes in this encoding. */
  encode(text: string, options?: EncodeOptions): Uint8Array<ArrayBuffer>;
  /** Decodes bytes in this encoding into a string. */
  decode(input: Uint8Array, options?: DecodeOptions): string;
  /**
   * Scores how well `input` fits this encoding, from 0 (not at all) to 1. For
   * bytes that are not non-ASCII UTF-8, the top-level `detect` reports the
   * registered codec with the highest score.
   */
  detect?(input: Uint8Array): number;
}

const registry = new Map<string, Codec>();
const labels = new Map<string, string>();

function normalizeLabel(label: string): string {
  return label.trim().toLowerCase();
}

/**
 * Registers a codec so it can be referenced by its name or any of its labels in
 * `convert`, `encode` and `decode`. Re-registering a name replaces the previous
 * codec.
 */
export function registerCodec(codec: Codec): void {
  const key = normalizeLabel(codec.name);
  registry.set(key, codec);
  for (const label of codec.labels ?? []) {
    labels.set(normalizeLabel(label), key);
  }
}

/**
 * Returns the codec registered under the name or label `name`, ignoring case
 * and surrounding whitespace, or `undefined` if none is.
 */
export function getCodec(name: string): Codec | undefined {
  const key = normalizeLabel(name);
  return registry.get(key) ?? registry.get(labels.get(key) ?? key);
}

export function registeredCodecs(): Codec[] {
  return [...registry.values()];
}

/** Returns the names of every currently registered codec. */
export function listCodecs(): string[] {
  return registeredCodecs().map((codec) => codec.name);
}

/**
 * Resolves an encoding argument that is either a codec or a registered name.
 * Throws a directed error when a name has not been registered, since the most
 * common cause is forgetting to import and register an optional codec.
 */
export function resolveCodec(encoding: string | Codec): Codec {
  if (typeof encoding !== "string") {
    return encoding;
  }
  const codec = getCodec(encoding);
  if (codec === undefined) {
    throw new Error(
      `Unknown encoding "${encoding}". Register its codec with registerCodec(), ` +
        `or pass the codec object directly. Registered: ${listCodecs().join(", ")}`,
    );
  }
  return codec;
}
