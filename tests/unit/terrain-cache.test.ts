import { describe, expect, it } from "vitest";
import { getChangedTerrainDetailChunkKeys } from "../../src/render/terrain-cache";

describe("terrain detail cache invalidation", () => {
  it("keeps unrelated chunks cached when one forest tile changes", () => {
    const previous = new Map([
      ["3:4", 5],
      ["20:4", 8],
      ["31:20", 2]
    ]);
    const next = new Map([
      ["3:4", 4],
      ["20:4", 8],
      ["31:20", 2]
    ]);

    expect(getChangedTerrainDetailChunkKeys(previous, next)).toEqual(["0:0"]);
  });

  it("invalidates chunks for newly added and removed wood tiles", () => {
    const previous = new Map([
      ["20:4", 8],
      ["31:20", 2]
    ]);
    const next = new Map([
      ["20:4", 8],
      ["18:19", 1]
    ]);

    expect(getChangedTerrainDetailChunkKeys(previous, next)).toEqual(["1:1", "1:0"]);
  });

  it("does not invalidate anything when forest quantities are unchanged", () => {
    const quantities = new Map([["1:1", 2], ["17:17", 4]]);
    expect(getChangedTerrainDetailChunkKeys(quantities, new Map(quantities))).toEqual([]);
  });

  it("rejects an invalid chunk size", () => {
    expect(() => getChangedTerrainDetailChunkKeys(new Map(), new Map(), 0)).toThrow(RangeError);
  });
});
