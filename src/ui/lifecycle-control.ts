import { isLifeCycleRate } from "../core/lifecycle";
import type { LifeCycleRate } from "../core/types";

/** Returns null for invalid values; never coerce an unrelated playback speed into this setting. */
export function parseLifeCycleRateSelection(value: string): LifeCycleRate | null {
  const parsed = Number(value);
  return isLifeCycleRate(parsed) ? parsed : null;
}

export function formatLifeCycleRate(rate: LifeCycleRate): string {
  return `${rate}×`;
}
