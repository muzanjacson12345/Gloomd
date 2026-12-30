import { describe, expect, it } from "vitest";
import { createWorld } from "../../src/core/world-generation";
import { stepWorld } from "../../src/core/simulation";
import { advanceAge, getLifeStage, setLifeCycleRate, TICKS_PER_SIMULATED_YEAR } from "../../src/core/lifecycle";
import type { Agent } from "../../src/core/types";

function makeAgent(id: string, ageYears: number, alive = true): Agent {
  return {
    id,
    name: id,
    ageYears,
    x: 1,
    y: 1,
    traits: { curiosity: 0.5, diligence: 0.5, sociability: 0.5 },
    needs: { hunger: 20, thirst: 20, energy: 100, health: 100 },
    inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
    role: "generalist",
    currentGoal: "wait",
    perceptionRadius: 8,
    alive,
    homeId: null,
    buildingId: null
  };
}

describe("individual ageing and life stages", () => {
  it("uses the agreed age boundaries", () => {
    expect(getLifeStage(0)).toBe("infant");
    expect(getLifeStage(1.99)).toBe("infant");
    expect(getLifeStage(2)).toBe("child");
    expect(getLifeStage(11.99)).toBe("child");
    expect(getLifeStage(12)).toBe("adolescent");
    expect(getLifeStage(18)).toBe("adult");
    expect(getLifeStage(64.99)).toBe("adult");
    expect(getLifeStage(65)).toBe("elder");
  });

  it("advances one simulated year in 120 days at each life-cycle rate", () => {
    for (const rate of [0.5, 1, 2, 4] as const) {
      const world = createWorld(801, { width: 16, height: 16 });
      world.agents = [makeAgent("living", 30)];
      setLifeCycleRate(world, rate);
      advanceAge(world, TICKS_PER_SIMULATED_YEAR);
      expect(world.agents[0]!.ageYears).toBeCloseTo(30 + rate, 8);
    }
  });

  it("does not age dead inhabitants or advance when zero ticks are requested", () => {
    const world = createWorld(802, { width: 16, height: 16 });
    world.agents = [makeAgent("living", 30), makeAgent("dead", 40, false)];
    advanceAge(world, 0);
    expect(world.agents.map(agent => agent.ageYears)).toEqual([30, 40]);
    advanceAge(world, TICKS_PER_SIMULATED_YEAR);
    expect(world.agents[0]!.ageYears).toBeCloseTo(31, 8);
    expect(world.agents[1]!.ageYears).toBe(40);
  });

  it("rejects invalid life-cycle speeds and invalid tick counts", () => {
    const world = createWorld(803, { width: 16, height: 16 });
    expect(() => setLifeCycleRate(world, 3 as never)).toThrow(RangeError);
    expect(() => advanceAge(world, -1)).toThrow(RangeError);
  });

  it("advances age only from simulation ticks and leaves needs independent of life-cycle speed", () => {
    const slow = createWorld(804, { width: 16, height: 16 });
    const fast = createWorld(804, { width: 16, height: 16 });
    slow.agents = [makeAgent("same", 30)];
    fast.agents = [makeAgent("same", 30)];
    setLifeCycleRate(slow, 0.5);
    setLifeCycleRate(fast, 4);

    stepWorld(slow, 1);
    stepWorld(fast, 1);

    expect(fast.agents[0]!.ageYears).toBeGreaterThan(slow.agents[0]!.ageYears);
    expect(fast.agents[0]!.needs.hunger).toBeCloseTo(slow.agents[0]!.needs.hunger, 10);
    expect(fast.agents[0]!.needs.thirst).toBeCloseTo(slow.agents[0]!.needs.thirst, 10);
  });
});
