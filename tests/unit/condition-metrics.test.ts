import { describe, expect, it } from "vitest";
import { getNeedCondition } from "../../src/ui/condition-metrics";

describe("shared need-condition thresholds", () => {
  it("classifies health at healthy, strained and critical boundaries", () => {
    expect(getNeedCondition("health", 70)).toBe("healthy");
    expect(getNeedCondition("health", 69)).toBe("strained");
    expect(getNeedCondition("health", 40)).toBe("strained");
    expect(getNeedCondition("health", 39)).toBe("critical");
  });

  it("classifies hunger and thirst as risk rises", () => {
    expect(getNeedCondition("hunger", 34)).toBe("healthy");
    expect(getNeedCondition("hunger", 35)).toBe("strained");
    expect(getNeedCondition("thirst", 64)).toBe("strained");
    expect(getNeedCondition("thirst", 65)).toBe("critical");
  });

  it("classifies energy in the opposite direction to deprivation needs", () => {
    expect(getNeedCondition("energy", 65)).toBe("healthy");
    expect(getNeedCondition("energy", 64)).toBe("strained");
    expect(getNeedCondition("energy", 30)).toBe("strained");
    expect(getNeedCondition("energy", 29)).toBe("critical");
  });

  it("clamps out-of-range and non-finite values safely", () => {
    expect(getNeedCondition("health", Number.NaN)).toBe("critical");
    expect(getNeedCondition("hunger", Number.NaN)).toBe("healthy");
    expect(getNeedCondition("health", 200)).toBe("healthy");
    expect(getNeedCondition("hunger", -10)).toBe("healthy");
  });
});
