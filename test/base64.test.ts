import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { unpackUint16Table } from "../src/base64";

const packed = "AjAMMA==";
const table = [0x3002, 0x300c];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("unpackUint16Table", () => {
  it("unpacks little-endian values with atob", () => {
    expect(Array.from(unpackUint16Table(packed, 2))).toEqual(table);
  });

  it("falls back to Buffer when atob is missing", () => {
    vi.stubGlobal("atob", undefined);
    expect(Array.from(unpackUint16Table(packed, 2))).toEqual(table);
  });

  it("throws when neither atob nor Buffer is available", () => {
    vi.stubGlobal("atob", undefined);
    vi.stubGlobal("Buffer", undefined);
    expect(() => unpackUint16Table(packed, 2)).toThrow(/No base64 decoder/);
  });
});
