import { describe, expect, it } from "vitest";
import { createWorld } from "../../src/core/world-generation";
import {
  assignHouseholdHome,
  findShelterForHousehold,
  getShelterOccupancy,
  getUnhousedHousingGroups,
  processAdultHouseholdTransitions,
  reconcileHouseholdHomes
} from "../../src/core/households";
import type { Agent, Building, Household, WorldState } from "../../src/core/types";

function makeAgent(
  id: string,
  x: number,
  y: number,
  householdId: string | null = null,
  homeId: string | null = null,
  ageYears = 28
): Agent {
  return {
    id,
    name: id,
    ageYears,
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

function makeBuilding(id: string, x: number, y: number, capacity = 2, dependentCapacity = 1): Building {
  return {
    id,
    kind: "shelter",
    x,
    y,
    status: "complete",
    workDone: 12,
    workRequired: 12,
    builderId: "builder",
    capacity,
    dependentCapacity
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
      makeAgent("parent-a", 2, 2, "family"),
      makeAgent("parent-b", 3, 2, "family"),
      makeAgent("child", 4, 2, "family", null, 14)
    ];
    world.agents = members;
    world.buildings = [makeBuilding("home", 8, 8)];
    world.households = [makeHousehold("family", members.map(agent => agent.id))];

    expect(assignHouseholdHome(world, "family", "home")).toBe(true);

    expect(world.households?.[0]?.homeBuildingId).toBe("home");
    expect(members.map(agent => agent.homeId)).toEqual(["home", "home", "home"]);
    expect(getShelterOccupancy(world, "home")).toMatchObject({
      adults: 2, dependants: 1, adultNames: ["parent-a", "parent-b"], dependentNames: ["child"]
    });
  });

  it("refuses to split a family across shelters when no single building has room", () => {
    const world = makeWorld();
    const members = [
      makeAgent("member-a", 2, 2, "family"),
      makeAgent("member-b", 3, 2, "family"),
      makeAgent("member-c", 4, 2, "family", null, 12)
    ];
    const occupantsA = [makeAgent("occupant-a1", 8, 8, "other-a", "home-a")];
    const occupantsB = [makeAgent("occupant-b1", 12, 12, "other-b", "home-b")];
    world.agents = [...members, ...occupantsA, ...occupantsB];
    world.buildings = [makeBuilding("home-a", 8, 9), makeBuilding("home-b", 12, 13, 2, 0)];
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
      makeAgent("dependent", 3, 2, "family", null, 8)
    ];
    const housemate = makeAgent("housemate", 8, 8, "other", "existing-home");
    world.agents = [...members, housemate];
    world.buildings = [makeBuilding("existing-home", 8, 9)];
    world.households = [makeHousehold("family", members.map(agent => agent.id))];

    expect(findShelterForHousehold(world, "family")?.id).toBe("existing-home");
    expect(assignHouseholdHome(world, "family", "existing-home")).toBe(true);
    expect(getUnhousedHousingGroups(world)).toHaveLength(0);
  });

  it("keeps separate household records when two families share one physical shelter", () => {
    const world = makeWorld();
    const familyA = [makeAgent("a1", 2, 2, "family-a")];
    const familyB = [makeAgent("b1", 4, 2, "family-b")];
    world.agents = [...familyA, ...familyB];
    world.buildings = [makeBuilding("shared-home", 8, 8)];
    world.households = [
      makeHousehold("family-a", familyA.map(agent => agent.id)),
      makeHousehold("family-b", familyB.map(agent => agent.id))
    ];

    expect(assignHouseholdHome(world, "family-a", "shared-home")).toBe(true);
    expect(assignHouseholdHome(world, "family-b", "shared-home")).toBe(true);

    expect(world.households?.map(household => household.homeBuildingId)).toEqual(["shared-home", "shared-home"]);
    expect(world.households?.[0]?.memberIds).toEqual(["a1"]);
    expect(world.households?.[1]?.memberIds).toEqual(["b1"]);
    expect(getUnhousedHousingGroups(world)).toHaveLength(0);
  });

  it("repairs a missing household home link when all members already share one valid completed home", () => {
    const world = makeWorld();
    const members = [
      makeAgent("member-a", 2, 2, "family", "legacy-home"),
      makeAgent("member-b", 3, 2, "family", "legacy-home")
    ];
    world.agents = members;
    world.buildings = [makeBuilding("legacy-home", 8, 8)];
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
    world.buildings = [makeBuilding("home-a", 8, 8), makeBuilding("home-b", 12, 12)];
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
      makeAgent("child", 4, 2, "family", null, 8)
    ];
    const single = makeAgent("single", 5, 2);
    world.agents = [...family, single];
    world.households = [makeHousehold("family", family.map(agent => agent.id))];

    const groups = getUnhousedHousingGroups(world);

    expect(groups).toHaveLength(2);
    expect(groups).toEqual([
      { id: "family", householdId: "family", memberIds: ["child", "parent-a", "parent-b"], adultCount: 2, dependentCount: 1, requiredCapacity: 3 },
      { id: "single", householdId: null, memberIds: ["single"], adultCount: 1, dependentCount: 0, requiredCapacity: 1 }
    ]);
  });
  it("moves a child out of the parental shelter at exactly 18 and preserves parent links", () => {
    const world = makeWorld();
    const parents = [
      makeAgent("mother", 2, 2, "family", "home"),
      makeAgent("father", 3, 2, "family", "home")
    ];
    const child = makeAgent("grown-child", 4, 2, "family", "home", 18);
    child.parentIds = ["mother", "father"];
    parents[0]!.childIds = [child.id];
    parents[1]!.childIds = [child.id];
    world.agents = [...parents, child];
    world.buildings = [makeBuilding("home", 8, 8)];
    world.households = [makeHousehold("family", ["mother", "father", child.id], "home")];

    processAdultHouseholdTransitions(world);

    expect(world.households?.find(item => item.id === "family")?.memberIds).toEqual(["father", "mother"]);
    expect(child.householdId).toBe("household-adult-grown-child");
    expect(world.households?.find(item => item.id === child.householdId)?.memberIds).toEqual([child.id]);
    expect(child.homeId).toBeNull();
    expect(child.parentIds).toEqual(["mother", "father"]);
    expect(parents.every(parent => parent.homeId === "home")).toBe(true);
  });

  it("keeps an adult who is already in their own household from being moved repeatedly", () => {
    const world = makeWorld();
    const parent = makeAgent("parent", 2, 2, "family", "home");
    const adult = makeAgent("adult", 3, 2, "adult-home", null, 22);
    adult.parentIds = [parent.id];
    world.agents = [parent, adult];
    world.buildings = [makeBuilding("home", 8, 8)];
    world.households = [
      makeHousehold("family", [parent.id], "home"),
      makeHousehold("adult-home", [adult.id])
    ];

    processAdultHouseholdTransitions(world);

    expect(adult.householdId).toBe("adult-home");
    expect(world.households).toHaveLength(2);
  });

});
