import type { FoodFreshness, StoredFoodKind } from "./types";

export const FOOD_SHELF_LIFE_TICKS = 5 * 24 * 60;
export const FISH_SHELF_LIFE_TICKS = 2 * 24 * 60;
const FOOD_SPOILAGE_WARNING_TICKS = 24 * 60;

export interface FoodHolder {
  inventory: { food: number; fish: number };
  foodFreshness?: FoodFreshness;
}

export function createFoodFreshness(
  inventory: { food: number; fish: number },
  currentTick: number
): FoodFreshness {
  return {
    food: Array.from(
      { length: Math.max(0, Math.floor(inventory.food)) },
      () => currentTick + FOOD_SHELF_LIFE_TICKS
    ),
    fish: Array.from(
      { length: Math.max(0, Math.floor(inventory.fish)) },
      () => currentTick + FISH_SHELF_LIFE_TICKS
    )
  };
}

function ensureFoodFreshness(holder: FoodHolder, currentTick: number): FoodFreshness {
  const freshness = holder.foodFreshness ?? { food: [], fish: [] };
  for (const kind of ["food", "fish"] as const) {
    const expected = Math.max(0, Math.floor(holder.inventory[kind]));
    const timers = Array.isArray(freshness[kind]) ? [...freshness[kind]] : [];
    const defaultExpiry = currentTick + (kind === "food" ? FOOD_SHELF_LIFE_TICKS : FISH_SHELF_LIFE_TICKS);
    while (timers.length < expected) timers.push(defaultExpiry);
    timers.length = expected;
    timers.sort((a, b) => a - b);
    freshness[kind] = timers;
  }
  holder.foodFreshness = freshness;
  return freshness;
}

function requestedUnits(amount: number): number {
  return Number.isFinite(amount) && amount > 0 ? Math.floor(amount) : 0;
}

export function addFood(
  holder: FoodHolder,
  kind: StoredFoodKind,
  amount: number,
  currentTick: number,
  expiresAtTick?: number
): number {
  const added = requestedUnits(amount);
  if (added === 0) return 0;
  const freshness = ensureFoodFreshness(holder, currentTick);
  const life = kind === "food" ? FOOD_SHELF_LIFE_TICKS : FISH_SHELF_LIFE_TICKS;
  const expiry = expiresAtTick ?? currentTick + life;
  for (let i = 0; i < added; i += 1) freshness[kind].push(expiry);
  freshness[kind].sort((a, b) => a - b);
  holder.inventory[kind] += added;
  return added;
}

/** Transfers portions without resetting their original expiry timestamps. */
export function transferFood(
  source: FoodHolder,
  destination: FoodHolder,
  kind: StoredFoodKind,
  amount: number,
  currentTick: number,
  destinationCapacity = Number.POSITIVE_INFINITY
): number {
  const requested = requestedUnits(amount);
  if (requested === 0 || source === destination) return 0;
  const sourceFreshness = ensureFoodFreshness(source, currentTick);
  const destinationFreshness = ensureFoodFreshness(destination, currentTick);
  const freeCapacity = Math.max(0, Math.floor(destinationCapacity - destination.inventory[kind]));
  const moved = Math.min(requested, source.inventory[kind], freeCapacity);
  if (moved <= 0) return 0;

  const batch = sourceFreshness[kind].splice(0, moved);
  destinationFreshness[kind].push(...batch);
  destinationFreshness[kind].sort((a, b) => a - b);
  source.inventory[kind] -= moved;
  destination.inventory[kind] += moved;
  return moved;
}

export function oldestFoodKind(
  holder: FoodHolder,
  currentTick: number
): StoredFoodKind | null {
  const freshness = ensureFoodFreshness(holder, currentTick);
  const foodExpiry = freshness.food[0] ?? Number.POSITIVE_INFINITY;
  const fishExpiry = freshness.fish[0] ?? Number.POSITIVE_INFINITY;
  if (foodExpiry === Number.POSITIVE_INFINITY && fishExpiry === Number.POSITIVE_INFINITY) return null;
  return foodExpiry <= fishExpiry ? "food" : "fish";
}

/** Eats whichever carried meal expires first, limiting avoidable spoilage. */
export function consumeOldestMeal(holder: FoodHolder, currentTick: number): StoredFoodKind | null {
  const kind = oldestFoodKind(holder, currentTick);
  if (!kind) return null;
  const freshness = ensureFoodFreshness(holder, currentTick);
  freshness[kind].shift();
  holder.inventory[kind] = Math.max(0, holder.inventory[kind] - 1);
  return kind;
}

export function spoilExpiredFood(
  holder: FoodHolder,
  currentTick: number
): { food: number; fish: number } {
  const freshness = ensureFoodFreshness(holder, currentTick);
  const spoiled = { food: 0, fish: 0 };
  for (const kind of ["food", "fish"] as const) {
    const freshTimers = freshness[kind].filter((expiry) => expiry > currentTick);
    spoiled[kind] = freshness[kind].length - freshTimers.length;
    freshness[kind] = freshTimers;
    holder.inventory[kind] = Math.max(0, holder.inventory[kind] - spoiled[kind]);
  }
  return spoiled;
}

/** Remove and group every remaining carried meal by its expiry for death drops. */
export function removeFoodBatches(
  holder: FoodHolder,
  kind: StoredFoodKind,
  currentTick: number
): Array<{ quantity: number; expiresAtTick: number }> {
  const freshness = ensureFoodFreshness(holder, currentTick);
  const counts = new Map<number, number>();
  for (const expiry of freshness[kind]) counts.set(expiry, (counts.get(expiry) ?? 0) + 1);
  holder.inventory[kind] = 0;
  freshness[kind] = [];
  return [...counts.entries()]
    .sort(([left], [right]) => left - right)
    .map(([expiresAtTick, quantity]) => ({ quantity, expiresAtTick }));
}

export function foodExpiringWithin(
  holder: FoodHolder,
  kind: StoredFoodKind,
  currentTick: number,
  withinTicks = FOOD_SPOILAGE_WARNING_TICKS
): number {
  const freshness = ensureFoodFreshness(holder, currentTick);
  return freshness[kind].filter((expiry) =>
    expiry > currentTick && expiry <= currentTick + withinTicks
  ).length;
}
