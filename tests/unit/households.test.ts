import { describe, expect, it } from "vitest";
import { createWorld } from "../../src/core/world-generation";
import {
  assignHouseholdHome,
  findShelterForHousehold,
  getUnhousedHousingGroups,
  reconcileHouseholdHomes
} from "../../src/core/households";
import type { Agent, Building, Household, WorldState } from "../../src/core/types";

function makeAgent(
  id: string,
  x: number,
  y: number,
  householdId: string | null = null,
  homeId: string | null = null
): Agent {
  return {
    id,
    name: id,
    ageYears: 28,
    x,
    y,
    traits: { curiosity: 0.5, diligence: 0.5, sociability: 0.5 },
    needs: { hunger: 0, thirst: 0, energy: 90, health: 100 },
    inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
    role: "generalist",
    currentGoal: "wait",
    perceptionRadius: 8,
    alive: true,
    homeId,
    buildingId: null,
    householdId,
    parentIds: [],
    childIds: [],
    partnerId: null
  };
}

function makeBuilding(id: string, x: number, y: number, capacity = 5): Building {
  return {
    id,
    kind: "shelter",
    x,
    y,
    status: "complete",
    workDone: 12,
    workRequired: 12,
    builderId: "builder",
    capacity
  };
}

function makeHousehold(id: string, memberIds: string[], homeBuildingId: string | null = null): Household {
  return {
    id,
    memberIds,
    guardianIds: [...memberIds],
    homeBuildingId
  };
}

function makeWorld(): WorldState {
  return createWorld(1441, { width: 32, height: 24 });
}

describe("capacity-safe household homes", () => {
  it("assigns every living household member to one completed shelter when the whole group fits", () => {
    const world = makeWorld();
    const members = [
      makeAgent("member-a", 2, 2, "family"),
      makeAgent("member-b", 3, 2, "family"),
      makeAgent("member-c", 4, 2, "family")
    ];
    const housemates = [
      makeAgent("housemate-a", 10, 10, "other", "home"),
      makeAgent("housemate-b", 11, 10, "other", "home")
    ];
    world.agents = [...members, ...housemates];
    world.buildings = [makeBuilding("home", 8, 8, 5)];
    world.households = [makeHousehold("family", members.map(agent => agent.id))];

    expect(assignHouseholdHome(world, "family", "home")).toBe(true);

    expect(world.households?.[0]?.homeBuildingId).toBe("home");
    expect(members.map(agent => agent.homeId)).toEqual(["home", "home", "home"]);
    expect(world.agents.filter(agent => agent.alive && agent.homeId === "home")).toHaveLength(5);
  });

  it("refuses to split a family across shelters when no single building has room", () => {
    const world = makeWorld();
    const members = [
      makeAgent("member-a", 2, 2, "family"),
      makeAgent("member-b", 3, 2, "family"),
      makeAgent("member-c", 4, 2, "family")
    ];
    const occupantsA = [
      makeAgent("occupant-a1", 8, 8, "other-a", "home-a"),
      makeAgent("occupant-a2", 9, 8, "other-a", "home-a")
    ];
    const occupantsB = [
      makeAgent("occupant-b1", 12, 12, "other-b", "home-b")
    ];
    world.agents = [...members, ...occupantsA, ...occupantsB];
    world.buildings = [makeBuilding("home-a", 8, 9, 4), makeBuilding("home-b", 12, 13, 3)];
    world.households = [makeHousehold("family", members.map(agent => agent.id))];

    expect(findShelterForHousehold(world, "family")).toBeNull();
    expect(assignHouseholdHome(world, "family", "home-a")).toBe(false);
    expect(members.every(agent => agent.homeId === null)).toBe(true);
    expect(world.households?.[0]?.homeBuildingId).toBeNull();
  });

  it("reuses spare completed shelter capacity before creating a new housing demand", () => {
    const world = makeWorld();
    const members = [
      makeAgent("member-a", 2, 2, "family"),
      makeAgent("member-b", 3, 2, "family")
    ];
    const housemate = makeAgent("housemate", 8, 8, "other", "existing-home");
    world.agents = [...members, housemate];
    world.buildings = [makeBuilding("existing-home", 8, 9, 5)];
    world.households = [makeHousehold("family", members.map(agent => agent.id))];

    expect(findShelterForHousehold(world, "family")?.id).toBe("existing-home");
    expect(assignHouseholdHome(world, "family", "existing-home")).toBe(true);
    expect(getUnhousedHousingGroups(world)).toHaveLength(0);
  });

  it("keeps separate household records when two families share one physical shelter", () => {
    const world = makeWorld();
    const familyA = [makeAgent("a1", 2, 2, "family-a"), makeAgent("a2", 3, 2, "family-a")];
    const familyB = [makeAgent("b1", 4, 2, "family-b"), makeAgent("b2", 5, 2, "family-b")];
    world.agents = [...familyA, ...familyB];
    world.buildings = [makeBuilding("shared-home", 8, 8, 5)];
    world.households = [
      makeHousehold("family-a", familyA.map(agent => agent.id)),
      makeHousehold("family-b", familyB.map(agent => agent.id))
    ];

    expect(assignHouseholdHome(world, "family-a", "shared-home")).toBe(true);
    expect(assignHouseholdHome(world, "family-b", "shared-home")).toBe(true);

    expect(world.households?.map(household => household.homeBuildingId)).toEqual(["shared-home", "shared-home"]);
    expect(world.households?.[0]?.memberIds).toEqual(["a1", "a2"]);
    expect(world.households?.[1]?.memberIds).toEqual(["b1", "b2"]);
    expect(getUnhousedHousingGroups(world)).toHaveLength(0);
  });

  it("repairs a missing household home link when all members already share one valid completed home", () => {
    const world = makeWorld();
    const members = [
      makeAgent("member-a", 2, 2, "family", "legacy-home"),
      makeAgent("member-b", 3, 2, "family", "legacy-home")
    ];
    world.agents = members;
    world.buildings = [makeBuilding("legacy-home", 8, 8, 5)];
    world.households = [makeHousehold("family", members.map(agent => agent.id))];

    reconcileHouseholdHomes(world);

    expect(world.households?.[0]?.homeBuildingId).toBe("legacy-home");
    expect(members.map(agent => agent.homeId)).toEqual(["legacy-home", "legacy-home"]);
    expect(getUnhousedHousingGroups(world)).toHaveLength(0);
  });

  it("does not guess between conflicting legacy homes and preserves their assignments", () => {
    const world = makeWorld();
    const members = [
      makeAgent("member-a", 2, 2, "family", "home-a"),
      makeAgent("member-b", 3, 2, "family", "home-b")
    ];
    world.agents = members;
    world.buildings = [makeBuilding("home-a", 8, 8, 5), makeBuilding("home-b", 12, 12, 5)];
    world.households = [makeHousehold("family", members.map(agent => agent.id))];

    reconcileHouseholdHomes(world);

    expect(world.households?.[0]?.homeBuildingId).toBeNull();
    expect(members.map(agent => agent.homeId)).toEqual(["home-a", "home-b"]);
    expect(getUnhousedHousingGroups(world).map(group => group.memberIds)).toEqual([["member-a", "member-b"]]);
  });

  it("keeps reconciliation deterministic and idempotent", () => {
    const world = makeWorld();
    const members = [
      makeAgent("member-a", 2, 2, "family"),
      makeAgent("member-b", 3, 2, "family")
    ];
    world.agents = members;
    world.buildings = [makeBuilding("home-z", 8, 8), makeBuilding("home-a", 12, 12)];
    world.households = [makeHousehold("family", members.map(agent => agent.id))];

    reconcileHouseholdHomes(world);
    const firstHome = world.households?.[0]?.homeBuildingId;
    const snapshot = members.map(agent => agent.homeId);
    reconcileHouseholdHomes(world);

    expect(world.households?.[0]?.homeBuildingId).toBe(firstHome);
    expect(members.map(agent => agent.homeId)).toEqual(snapshot);
  });

  it("returns one atomic housing group for a family and one for each unpartnered unhoused resident", () => {
    const world = makeWorld();
    const family = [
      makeAgent("parent-a", 2, 2, "family"),
      makeAgent("parent-b", 3, 2, "family"),
      makeAgent("child", 4, 2, "family")
    ];
    const single = makeAgent("single", 5, 2);
    world.agents = [...family, single];
    world.households = [makeHousehold("family", family.map(agent => agent.id))];

    const groups = getUnhousedHousingGroups(world);

    expect(groups).toHaveLength(2);
    expect(groups).toEqual([
      { id: "family", householdId: "family", memberIds: ["child", "parent-a", "parent-b"], requiredCapacity: 3 },
      { id: "single", householdId: null, memberIds: ["single"], requiredCapacity: 1 }
    ]);
  });
});
