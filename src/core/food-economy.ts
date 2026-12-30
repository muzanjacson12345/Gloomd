import type { Agent, WorldState } from "./types";

/** One simulation tick is one world minute. These constants match live need/meal execution. */
export const FOOD_HUNGER_GAIN_PER_MINUTE = 0.08;
export const FOOD_HUNGER_RESTORE = 35;
export const WORLD_MINUTES_PER_DAY = 1_440;

export function estimateDailyFoodDemand(agents: readonly Agent[]): number {
  const livingCount = agents.filter(agent => agent.alive).length;
  if (livingCount === 0) return 0;
  return livingCount *
    (FOOD_HUNGER_GAIN_PER_MINUTE * WORLD_MINUTES_PER_DAY) /
    FOOD_HUNGER_RESTORE;
}

/**
 * Food cover includes only edible units already in storage or carried by
 * living inhabitants. Natural patches and unharvested crops are potential
 * supply, not food that can be eaten today.
 */
export function getFoodDaysOfCover(world: WorldState): number {
  const dailyDemand = estimateDailyFoodDemand(world.agents);
  if (dailyDemand <= 0) return 0;
  const stored = Math.max(0, world.stockpile.inventory.food) +
    Math.max(0, world.stockpile.inventory.fish);
  const carried = world.agents.reduce((total, agent) => agent.alive
    ? total + Math.max(0, agent.inventory.food) + Math.max(0, agent.inventory.fish)
    : total, 0);
  return (stored + carried) / dailyDemand;
}
