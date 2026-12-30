import { describe, expect, it } from "vitest";
import { parseLifeCycleRateSelection, formatLifeCycleRate } from "../../src/ui/lifecycle-control";

describe("life-cycle setting control", () => {
  it("accepts only the four supported independent life-cycle rates", () => {
    expect(parseLifeCycleRateSelection("0.5")).toBe(0.5);
    expect(parseLifeCycleRateSelection("1")).toBe(1);
    expect(parseLifeCycleRateSelection("2")).toBe(2);
    expect(parseLifeCycleRateSelection("4")).toBe(4);
  });

  it("rejects invalid, non-finite and unrelated playback speed values", () => {
    expect(parseLifeCycleRateSelection("3")).toBeNull();
    expect(parseLifeCycleRateSelection("")).toBeNull();
    expect(parseLifeCycleRateSelection("NaN")).toBeNull();
    expect(parseLifeCycleRateSelection("Infinity")).toBeNull();
    expect(parseLifeCycleRateSelection("8")).toBeNull();
  });

  it("formats the rate as an explicitly separate life-cycle setting", () => {
    expect(formatLifeCycleRate(0.5)).toBe("0.5×");
    expect(formatLifeCycleRate(1)).toBe("1×");
    expect(formatLifeCycleRate(2)).toBe("2×");
    expect(formatLifeCycleRate(4)).toBe("4×");
  });
});
