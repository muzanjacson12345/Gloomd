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
  first.reproductiveProfile = "gestational";
  second.reproductiveProfile = "fertilising";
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
  it("forms a couple household without absorbing either partner's parents or siblings", () => {
    const { world, first, second } = nearbyAdultPair();
    const parentA = agent("parent-a", 2, 2, 58);
    const siblingA = agent("sibling-a", 3, 2, 30);
    const parentB = agent("parent-b", 58, 42, 60);
    const siblingB = agent("sibling-b", 57, 42, 31);
    for (const relative of [parentA, siblingA, parentB, siblingB]) relative.alive = false;

    first.parentIds = [parentA.id];
    parentA.childIds = [first.id, siblingA.id];
    siblingA.parentIds = [parentA.id];
    second.parentIds = [parentB.id];
    parentB.childIds = [second.id, siblingB.id];
    siblingB.parentIds = [parentB.id];
    first.householdId = "household-a";
    second.householdId = "household-b";
    parentA.householdId = "household-a";
    siblingA.householdId = "household-a";
    parentB.householdId = "household-b";
    siblingB.householdId = "household-b";
    world.agents = [first, second, parentA, siblingA, parentB, siblingB];
    world.households = [
      { id: "household-a", memberIds: [first.id, parentA.id, siblingA.id], guardianIds: [parentA.id, first.id], homeBuildingId: null },
      { id: "household-b", memberIds: [second.id, parentB.id, siblingB.id], guardianIds: [parentB.id, second.id], homeBuildingId: null }
    ];

    for (let encounter = 1; encounter <= 24; encounter += 1) {
      world.tick = encounter * 60;
      updateRelationships(world);
    }

    const couple = world.households?.find(item => item.id === first.householdId);
    expect(couple).toBeDefined();
    expect(new Set(couple?.memberIds)).toEqual(new Set([first.id, second.id]));
    expect(world.households?.find(item => item.id === "household-a")?.memberIds)
      .toEqual(expect.arrayContaining([parentA.id, siblingA.id]));
    expect(world.households?.find(item => item.id === "household-b")?.memberIds)
      .toEqual(expect.arrayContaining([parentB.id, siblingB.id]));
    expect(parentA.householdId).toBe("household-a");
    expect(parentB.householdId).toBe("household-b");
  });

  it("moves linked dependent children into the couple household but keeps co-parents as guardians", () => {
    const { world, first, second } = nearbyAdultPair();
    const childA = agent("child-a", first.x, first.y, 8);
    const childB = agent("child-b", first.x, first.y, 14);
    const coParentA = agent("co-parent-a", 55, 40, 29);
    const coParentB = agent("co-parent-b", 54, 40, 29);
    first.parentIds = [];
    first.childIds = [childA.id];
    second.childIds = [childB.id];
    childA.parentIds = [first.id, coParentA.id];
    childB.parentIds = [second.id, coParentB.id];
    first.householdId = "household-first";
    second.householdId = "household-second";
    childA.householdId = "household-first";
    childB.householdId = "household-second";
    world.agents = [first, second, childA, childB, coParentA, coParentB];
    world.households = [
      { id: "household-first", memberIds: [first.id, childA.id], guardianIds: [first.id, coParentA.id], homeBuildingId: null },
      { id: "household-second", memberIds: [second.id, childB.id], guardianIds: [second.id, coParentB.id], homeBuildingId: null }
    ];

    for (let encounter = 1; encounter <= 24; encounter += 1) {
      world.tick = encounter * 60;
      updateRelationships(world);
    }

    const couple = world.households?.find(item => item.id === first.householdId);
    expect(new Set(couple?.memberIds)).toEqual(new Set([first.id, second.id, childA.id, childB.id]));
    expect(couple?.guardianIds).toEqual(expect.arrayContaining([first.id, second.id, coParentA.id, coParentB.id]));
    expect(couple?.memberIds).not.toContain(coParentA.id);
    expect(couple?.memberIds).not.toContain(coParentB.id);
    expect(childA.parentIds).toEqual([first.id, coParentA.id]);
    expect(childB.parentIds).toEqual([second.id, coParentB.id]);
  });

  it("does not promote biologically incompatible adults into a reproductive partnership", () => {
    const { world, first, second } = nearbyAdultPair();
    first.reproductiveProfile = "gestational";
    second.reproductiveProfile = "gestational";
    for (let encounter = 1; encounter <= 40; encounter += 1) {
      world.tick = encounter * 60;
      updateRelationships(world);
    }
    expect(world.relationships?.[0]?.kind).toBe("bond");
    expect(first.partnerId).toBeNull();
    expect(second.partnerId).toBeNull();
    expect(world.households).toHaveLength(0);
  });

});
