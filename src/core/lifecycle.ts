import type { LifeCycleRate, LifeStage, WorldState } from "./types";

/** Current GLOOMD calendar: 4 seasons × 30 days × 1,440 minutes. */
export const TICKS_PER_SIMULATED_YEAR = 4 * 30 * 1_440;
export const DEFAULT_LIFE_CYCLE_RATE: LifeCycleRate = 1;
export const LIFE_CYCLE_RATES = [0.5, 1, 2, 4] as const satisfies readonly LifeCycleRate[];

export function getLifeStage(ageYears: number): LifeStage {
  const age = Number.isFinite(ageYears) ? Math.max(0, ageYears) : 0;
  if (age < 2) return "infant";
  if (age < 12) return "child";
  if (age < 18) return "adolescent";
  if (age < 65) return "adult";
  return "elder";
}

export function isLifeCycleRate(value: unknown): value is LifeCycleRate {
  return LIFE_CYCLE_RATES.some(rate => rate === value);
}

export function setLifeCycleRate(world: WorldState, rate: LifeCycleRate): void {
  if (!isLifeCycleRate(rate)) {
    throw new RangeError("Life-cycle speed must be 0.5×, 1×, 2× or 4×.");
  }
  world.lifeCycleRate = rate;
}

/** Advances age only; ordinary needs, farming, resources and work use their normal tick rates. */
export function advanceAge(world: WorldState, ticks = 1): void {
  if (!Number.isSafeInteger(ticks) || ticks < 0) {
    throw new RangeError("Age advancement requires a non-negative whole number of simulation ticks.");
  }
  if (ticks === 0) return;

  const rate = isLifeCycleRate(world.lifeCycleRate)
    ? world.lifeCycleRate
    : DEFAULT_LIFE_CYCLE_RATE;
  const years = (ticks * rate) / TICKS_PER_SIMULATED_YEAR;
  if (years <= 0) return;

  for (const agent of world.agents) {
    if (!agent.alive) continue;
    const currentAge = Number.isFinite(agent.ageYears) ? Math.max(0, agent.ageYears) : 0;
    agent.ageYears = currentAge + years;
  }
}
