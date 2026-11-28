import { describe, expect, it } from "vitest";
import { createWorld } from "../../src/core/world-generation";
import { stepWorld } from "../../src/core/simulation";
import {
  DAYS_PER_SEASON,
  getDayOfSeasonForTick,
  getSeasonForTick,
  TICKS_PER_SEASON
} from "../../src/core/calendar";

describe("the seasonal calendar", () => {
  it("advances through four 30-day seasons and starts a new year in spring", () => {
    expect(DAYS_PER_SEASON).toBe(30);
    expect(getSeasonForTick(0)).toBe("spring");
    expect(getSeasonForTick(TICKS_PER_SEASON - 1)).toBe("spring");
    expect(getSeasonForTick(TICKS_PER_SEASON)).toBe("summer");
    expect(getSeasonForTick(TICKS_PER_SEASON * 2)).toBe("autumn");
    expect(getSeasonForTick(TICKS_PER_SEASON * 3)).toBe("winter");
    expect(getSeasonForTick(TICKS_PER_SEASON * 4)).toBe("spring");
    expect(getDayOfSeasonForTick(0)).toBe(1);
    expect(getDayOfSeasonForTick(TICKS_PER_SEASON - 1)).toBe(30);
  });

  it("records a season-change event when the world clock crosses a boundary", () => {
    const world = createWorld(8891, { width: 16, height: 16 });
    world.agents = [];
    world.resources = [];
    world.buildings = [];
    world.farmPlots = [];
    world.tick = TICKS_PER_SEASON - 1;

    const events = stepWorld(world);

    expect(world.tick).toBe(TICKS_PER_SEASON);
    expect(getSeasonForTick(world.tick)).toBe("summer");
    expect(events.some((event) =>
      event.kind === "season_changed" && event.message.toLowerCase().includes("summer")
    )).toBe(true);
  });
});
