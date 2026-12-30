import { describe, expect, it } from "vitest";
import { createWorld } from "../../src/core/world-generation";
import {
  areCloseRelatives,
  getInitialReproductiveProfile,
  updateRelationships
} from "../../src/core/relationships";
import type { Agent } from "../../src/core/types";

function agent(id: string, x: number, y: number, ageYears = 28): Agent {
  return {
    id,
    name: id,
    ageYears,
    x,
    y,
    traits: { curiosity: 0.4, diligence: 0.5, sociability: 0.9 },
    needs: { hunger: 10, thirst: 10, energy: 90, health: 100 },
    inventory: { food: 2, fish: 0, wood: 0, stone: 0 },
    role: "generalist",
    currentGoal: "wait",
    perceptionRadius: 8,
    alive: true,
    homeId: null,
    buildingId: null,
    parentIds: [],
    childIds: [],
    partnerId: null,
    householdId: null
  };
}

function nearbyAdultPair() {
  const world = createWorld(901, { width: 64, height: 48 });
  const lowland = world.tiles.flatMap((row, y) => row.map((tile, x) => ({ tile, x, y })))
    .find(({ tile, x, y }) => tile.walkable && tile.terrain === "grassland" &&
      world.tiles[y]?.[x + 1]?.walkable && world.tiles[y]?.[x + 1]?.terrain === "grassland" &&
      (x !== world.stockpile.x || y !== world.stockpile.y) &&
      (x + 1 !== world.stockpile.x || y !== world.stockpile.y));
  if (!lowland) throw new Error("Test world does not contain adjacent lowland tiles");
  const first = agent("adult-a", lowland.x, lowland.y);
  const second = agent("adult-b", lowland.x + 1, lowland.y);
  world.agents = [first, second];
  world.relationships = [];
  world.households = [];
  return { world, first, second };
}

describe("relationship and household foundations", () => {
  it("derives a stable internal reproductive profile from seed and identity", () => {
    expect(getInitialReproductiveProfile(42, "agent-1"))
      .toBe(getInitialReproductiveProfile(42, "agent-1"));
    expect(["gestational", "fertilising", "none"])
      .toContain(getInitialReproductiveProfile(42, "agent-1"));
    expect(getInitialReproductiveProfile(42, "agent-1"))
      .not.toBe(getInitialReproductiveProfile(42, "agent-2"));
  });

  it("recognises direct parent-child and shared-parent sibling relationships", () => {
    const { world, first, second } = nearbyAdultPair();
    const parent = agent("parent", first.x, first.y);
    const child = agent("child", second.x, second.y, 12);
    parent.childIds = [child.id];
    child.parentIds = [parent.id];
    world.agents = [parent, child];
    expect(areCloseRelatives(world, parent.id, child.id)).toBe(true);

    const sibling = agent("sibling", second.x, second.y);
    sibling.parentIds = [parent.id];
    child.parentIds = [parent.id];
    world.agents.push(sibling);
    expect(areCloseRelatives(world, child.id, sibling.id)).toBe(true);
  });

  it("only builds bonds from repeated visible adult encounters", () => {
    const { world } = nearbyAdultPair();
    world.tick = 59;
    expect(updateRelationships(world)).toHaveLength(0);
    expect(world.relationships).toHaveLength(0);

    world.tick = 60;
    updateRelationships(world);
    expect((world.relationships ?? [])).toHaveLength(1);
    expect((world.relationships ?? [])[0]?.strength).toBeGreaterThan(0);
    expect((world.relationships ?? [])[0]?.kind).toBe("bond");

    world.tick = 120;
    updateRelationships(world);
    expect((world.relationships ?? [])[0]?.strength).toBeGreaterThan(5);
    expect((world.relationships ?? [])).toHaveLength(1);
  });

  it("forms one mutual partnership and household after enough encounters", () => {
    const { world, first, second } = nearbyAdultPair();
    const formed: string[] = [];
    for (let encounter = 1; encounter <= 24; encounter += 1) {
      world.tick = encounter * 60;
      for (const relationship of updateRelationships(world)) formed.push(relationship.id);
    }

    expect(first.partnerId).toBe(second.id);
    expect(second.partnerId).toBe(first.id);
    expect(formed).toHaveLength(1);
    expect(world.relationships?.filter(r => r.kind === "partner")).toHaveLength(1);
    expect(world.households).toHaveLength(1);
    expect(world.households?.[0]?.memberIds).toEqual(expect.arrayContaining([first.id, second.id]));
    expect(first.householdId).toBe(world.households?.[0]?.id);
    expect(second.householdId).toBe(world.households?.[0]?.id);
  });

  it("does not form romantic bonds with children, dead people or close relatives", () => {
    const { world, first, second } = nearbyAdultPair();
    second.ageYears = 12;
    world.tick = 60;
    updateRelationships(world);
    expect(world.relationships).toHaveLength(0);

    second.ageYears = 28;
    second.alive = false;
    world.tick = 120;
    updateRelationships(world);
    expect(world.relationships).toHaveLength(0);

    second.alive = true;
    first.childIds = [second.id];
    second.parentIds = [first.id];
    world.tick = 180;
    updateRelationships(world);
    expect(world.relationships).toHaveLength(0);
  });

  it("never assigns a second partner to an already partnered adult", () => {
    const { world, first, second } = nearbyAdultPair();
    const third = agent("adult-c", first.x, first.y + 1);
    world.agents.push(third);
    first.partnerId = second.id;
    second.partnerId = first.id;
    world.relationships = [{
      id: "partner-adult-a-adult-b",
      firstAgentId: first.id,
      secondAgentId: second.id,
      kind: "partner",
      strength: 100,
      formedAtTick: 60,
      lastContactTick: 60
    }];
    world.tick = 120;
    updateRelationships(world);
    expect(first.partnerId).toBe(second.id);
    expect(third.partnerId).toBeNull();
  });
});
