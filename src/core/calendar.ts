export const MINUTES_PER_DAY = 1_440;
export const DAYS_PER_SEASON = 30;
export const TICKS_PER_SEASON = MINUTES_PER_DAY * DAYS_PER_SEASON;

export const SEASONS = ["spring", "summer", "autumn", "winter"] as const;
export type Season = (typeof SEASONS)[number];

function safeTick(tick: number): number {
  return Number.isFinite(tick) && tick > 0 ? Math.floor(tick) : 0;
}

export function getSeasonForTick(tick: number): Season {
  const seasonIndex = Math.floor(safeTick(tick) / TICKS_PER_SEASON) % SEASONS.length;
  return SEASONS[seasonIndex] ?? "spring";
}

export function getDayOfSeasonForTick(tick: number): number {
  return Math.floor((safeTick(tick) % TICKS_PER_SEASON) / MINUTES_PER_DAY) + 1;
}

/** Relative natural growth conditions; moisture still modifies the final rate. */
export function getSeasonGrowthMultiplier(season: Season): number {
  switch (season) {
    case "spring": return 1.25;
    case "summer": return 0.9;
    case "autumn": return 0.75;
    case "winter": return 0.25;
  }
}
