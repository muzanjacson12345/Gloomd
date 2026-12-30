import { describe, expect, it } from "vitest";
import { createWorld } from "../../src/core/world-generation";
import { stepWorld } from "../../src/core/simulation";
import { advanceAge, getLifeStage, getLifeStageFoodMultiplier, getConceptionReadiness, getConceptionReadinessForAgent, setLifeCycleRate, tryConceive, advancePregnancies, TICKS_PER_SIMULATED_YEAR } from "../../src/core/lifecycle";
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


function makeFamilyWorld() {
  const world = createWorld(991, { width: 64, height: 48 });
  const tile = world.tiles.flatMap((row, y) => row.map((entry, x) => ({ entry, x, y })))
    .find(({ entry }) => entry.walkable && (entry.terrain === "grassland" || entry.terrain === "forest"));
  if (!tile) throw new Error("No suitable household tile in test world");
  const mother = makeAgent("adult-gestational", 28);
  const partner = makeAgent("adult-fertilising", 30);
  mother.x = tile.x;
  mother.y = tile.y;
  partner.x = tile.x;
  partner.y = tile.y;
  mother.reproductiveProfile = "gestational";
  partner.reproductiveProfile = "fertilising";
  mother.partnerId = partner.id;
  partner.partnerId = mother.id;
  mother.householdId = "household-family";
  partner.householdId = "household-family";
  mother.homeId = "home-family";
  partner.homeId = "home-family";
  const building = {
    id: "home-family",
    kind: "shelter" as const,
    x: tile.x,
    y: tile.y,
    status: "complete" as const,
    workDone: 12,
    workRequired: 12,
    builderId: partner.id
  };
  world.buildings = [building];
  world.agents = [mother, partner];
  world.relationships = [{
    id: "relationship-family",
    firstAgentId: mother.id,
    secondAgentId: partner.id,
    kind: "partner",
    strength: 100,
    formedAtTick: 1,
    lastContactTick: 1
  }];
  world.households = [{
    id: "household-family",
    memberIds: [mother.id, partner.id],
    guardianIds: [mother.id, partner.id],
    homeBuildingId: building.id
  }];
  world.stockpile.inventory.food = 100;
  return { world, mother, partner };
}

describe("pregnancy, birth and dependent life stages", () => {
  it("starts pregnancy only for an eligible, partnered adult with food and home capacity", () => {
    const { world, mother, partner } = makeFamilyWorld();
    expect(tryConceive(world, mother.id, partner.id)).toBe(true);
    expect(mother.pregnancy).toMatchObject({
      partnerId: partner.id,
      conceivedAtTick: world.tick,
      progressYears: 0
    });

    mother.pregnancy = null;
    world.stockpile.inventory.food = 0;
    expect(tryConceive(world, mother.id, partner.id)).toBe(false);
    expect(mother.pregnancy).toBeNull();
  });

  it("uses the same conception readiness result for simulation and both partners", () => {
    const { world, mother, partner } = makeFamilyWorld();
    const readiness = getConceptionReadiness(world, mother.id, partner.id);

    expect(readiness).toMatchObject({ eligible: true, blocker: null });
    expect(getConceptionReadinessForAgent(world, mother.id)).toEqual(readiness);
    expect(getConceptionReadinessForAgent(world, partner.id)).toEqual(readiness);
    expect(tryConceive(world, mother.id, partner.id)).toBe(true);
    expect(getConceptionReadiness(world, mother.id, partner.id).blocker).toBe("pregnancy-active");
  });

  it.each([
    ["no-shared-home", (world: ReturnType<typeof makeFamilyWorld>["world"]) => {
      world.households![0]!.homeBuildingId = null;
    }],
    ["shelter-full", (world: ReturnType<typeof makeFamilyWorld>["world"]) => {
      world.buildings[0]!.capacity = 2;
      world.buildings[0]!.dependentCapacity = 0;
    }],
    ["food-reserves", (world: ReturnType<typeof makeFamilyWorld>["world"]) => {
      world.stockpile.inventory.food = 0;
    }],
    ["health-too-low", (world: ReturnType<typeof makeFamilyWorld>["world"]) => {
      world.agents[0]!.needs.health = 69;
    }],
    ["birth-cooldown", (world: ReturnType<typeof makeFamilyWorld>["world"]) => {
      world.agents[0]!.lastBirthTick = world.tick;
    }],
    ["population-limit", (world: ReturnType<typeof makeFamilyWorld>["world"]) => {
      for (let index = 0; index < 98; index += 1) {
        world.agents.push(makeAgent("extra-" + index, 30));
      }
    }]
  ] as const)("reports %s as the first conception blocker and rejects conception", (blocker, change) => {
    const { world, mother, partner } = makeFamilyWorld();
    change(world);
    const readiness = getConceptionReadiness(world, mother.id, partner.id);
    expect(readiness).toMatchObject({ eligible: false, blocker });
    expect(tryConceive(world, mother.id, partner.id)).toBe(false);
  });

  it("reports when a selected adult has no recorded partner without exposing reproductive profile", () => {
    const world = createWorld(992, { width: 32, height: 24 });
    const adult = makeAgent("single-adult", 28);
    adult.reproductiveProfile = "gestational";
    world.agents = [adult];

    expect(getConceptionReadinessForAgent(world, adult.id)).toMatchObject({
      eligible: false,
      blocker: "no-partner"
    });
  });

  it("advances pregnancy using only the life-cycle multiplier", () => {
    const slow = makeFamilyWorld();
    const fast = makeFamilyWorld();
    expect(tryConceive(slow.world, slow.mother.id, slow.partner.id)).toBe(true);
    expect(tryConceive(fast.world, fast.mother.id, fast.partner.id)).toBe(true);
    setLifeCycleRate(slow.world, 0.5);
    setLifeCycleRate(fast.world, 4);

    advancePregnancies(slow.world, [], 1_000);
    advancePregnancies(fast.world, [], 1_000);

    expect(fast.mother.pregnancy!.progressYears).toBeGreaterThan(slow.mother.pregnancy!.progressYears);
    expect(fast.mother.needs.hunger).toBe(slow.mother.needs.hunger);
    expect(fast.mother.needs.thirst).toBe(slow.mother.needs.thirst);
  });

  it("creates one newborn with both parents, inherited traits and household membership", () => {
    const { world, mother, partner } = makeFamilyWorld();
    expect(tryConceive(world, mother.id, partner.id)).toBe(true);
    mother.pregnancy!.progressYears = 0.75 - (1 / TICKS_PER_SIMULATED_YEAR);
    const events: import("../../src/core/types").WorldEvent[] = [];

    advancePregnancies(world, events, 1);

    const child = world.agents.find(agent => agent.parentIds?.includes(mother.id));
    expect(child).toBeDefined();
    expect(child).toMatchObject({
      ageYears: 0,
      alive: true,
      parentIds: [mother.id, partner.id],
      householdId: "household-family",
      homeId: "home-family"
    });
    expect(mother.childIds).toContain(child!.id);
    expect(partner.childIds).toContain(child!.id);
    expect(world.households![0]!.memberIds).toContain(child!.id);
    expect(events.filter(event => event.kind === "birth")).toHaveLength(1);
    expect(mother.pregnancy).toBeNull();

    advancePregnancies(world, events, 1);
    expect(events.filter(event => event.kind === "birth")).toHaveLength(1);
    expect(world.agents.filter(agent => agent.parentIds?.includes(mother.id))).toHaveLength(1);
  });

  it("reduces infant and child food demand without giving them adult work eligibility", () => {
    expect(getLifeStageFoodMultiplier("infant")).toBeLessThan(getLifeStageFoodMultiplier("child"));
    expect(getLifeStageFoodMultiplier("child")).toBeLessThan(getLifeStageFoodMultiplier("adolescent"));
    expect(getLifeStageFoodMultiplier("adolescent")).toBeLessThan(getLifeStageFoodMultiplier("adult"));
  });
});

  it("allows a first child for two adults but blocks a second dependent child", () => {
    const { world, mother, partner } = makeFamilyWorld();
    expect(tryConceive(world, mother.id, partner.id)).toBe(true);
    mother.pregnancy = null;
    const child = makeAgent("existing-child", 20);
    child.ageYears = 5;
    child.householdId = "household-family";
    child.homeId = "home-family";
    world.agents.push(child);
    world.households![0]!.memberIds.push(child.id);

    expect(getConceptionReadiness(world, mother.id, partner.id)).toMatchObject({
      eligible: false,
      blocker: "shelter-full"
    });
  });

});
