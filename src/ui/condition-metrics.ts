export type NeedKind = "health" | "hunger" | "thirst" | "energy";
export type ConditionLevel = "healthy" | "strained" | "critical";

function boundedNeed(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

/**
 * Shared presentation thresholds. Health/energy are higher-is-better;
 * hunger/thirst are higher-is-worse. These are display bands, not diagnoses.
 */
export function getNeedCondition(need: NeedKind, value: number): ConditionLevel {
  const level = boundedNeed(value);
  switch (need) {
    case "health":
      return level >= 70 ? "healthy" : level >= 40 ? "strained" : "critical";
    case "energy":
      return level >= 65 ? "healthy" : level >= 30 ? "strained" : "critical";
    case "hunger":
    case "thirst":
      return level < 35 ? "healthy" : level < 65 ? "strained" : "critical";
  }
}
