export function toBytes<T extends ArrayBufferLike>(
  input: Uint8Array<T> | T,
): Uint8Array<T> {
  return input instanceof Uint8Array ? input : new Uint8Array(input);
}
