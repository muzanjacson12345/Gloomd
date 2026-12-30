import { describe, expect, it } from "vitest";
import type { Agent, Building, Household } from "../../src/core/types";
import { createWorld } from "../../src/core/world-generation";
import { getConceptionReadinessForAgent, GESTATION_YEARS } from "../../src/core/lifecycle";
import { buildFamilyInspectorModel } from "../../src/ui/family-inspector";

function makeAgent(
  id: string,
  options: Partial<Agent> = {}
): Agent {
  return {
    id,
    name: id,
    ageYears: 24,
    x: 1,
    y: 1,
    traits: { curiosity: 0.5, diligence: 0.5, sociability: 0.5 },
    needs: { hunger: 20, thirst: 20, energy: 80, health: 90 },
    inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
    role: "generalist",
    currentGoal: "wait",
    perceptionRadius: 12,
    alive: true,
    homeId: null,
    buildingId: null,
    ...options
  };
}

function makeBuilding(options: Partial<Building> = {}): Building {
  return {
    id: "home",
    kind: "shelter",
    x: 2,
    y: 2,
    status: "complete",
    workDone: 100,
    workRequired: 100,
    builderId: "parent-id",
    ...options
  };
}

function makeHousehold(options: Partial<Household> = {}): Household {
  return {
    id: "family",
    memberIds: ["parent-id", "partner-id", "child-id"],
    guardianIds: ["parent-id", "partner-id"],
    homeBuildingId: "home",
    ...options
  };
}

describe("family inspector model", () => {
  it("resolves a selected inhabitant's life stage and family names without showing internal IDs", () => {
    const child = makeAgent("child-id", {
      name: "Mira",
      ageYears: 7,
      parentIds: ["parent-id", "missing-parent-id"],
      partnerId: "partner-id",
      childIds: ["grandchild-id", "dead-child-id"]
    });
    const worldAgents = [
      child,
      makeAgent("parent-id", { name: "Ari", alive: false }),
      makeAgent("partner-id", { name: "Sena" }),
      makeAgent("grandchild-id", { name: "Nilo", ageYears: 1 }),
      makeAgent("dead-child-id", { name: "Esi", alive: false })
    ];

    const model = buildFamilyInspectorModel(child, {
      agents: worldAgents,
      households: [],
      buildings: []
    });

    expect(model.lifeStage).toBe("child");
    expect(model.ageLabel).toBe("7 YEARS");
    expect(model.partner).toBe("Sena");
    expect(model.parents).toEqual(["Ari (DECEASED)", "UNKNOWN"]);
    expect(model.children).toEqual(["Nilo", "Esi (DECEASED)"]);
    expect(JSON.stringify(model)).not.toContain("partner-id");
    expect(JSON.stringify(model)).not.toContain("grandchild-id");
  });

  it("counts only living household members and uses the shelter's real capacity", () => {
    const selected = makeAgent("parent-id", { householdId: "family" });
    const agents = [
      selected,
      makeAgent("partner-id", { alive: true }),
      makeAgent("child-id", { ageYears: 4 }),
      makeAgent("deceased-id", { alive: false })
    ];
    const model = buildFamilyInspectorModel(selected, {
      agents,
      households: [makeHousehold({ memberIds: ["parent-id", "partner-id", "child-id", "deceased-id"] })],
      buildings: [makeBuilding({ capacity: 4 })]
    });

    expect(model.household).toMatchObject({
      livingMembers: 3,
      capacity: 5,
      adultMembers: 2,
      dependentMembers: 1,
      adultCapacity: 4,
      dependentCapacity: 1,
      shelterStatus: "shared shelter",
      label: "2 / 4 ADULTS · 1 / 1 DEPENDANTS · SHARED SHELTER"
    });
  });

  it("uses the legacy shelter capacity when a building has no capacity field", () => {
    const selected = makeAgent("parent-id", { householdId: "family" });
    const model = buildFamilyInspectorModel(selected, {
      agents: [selected, makeAgent("partner-id")],
      households: [makeHousehold({ memberIds: ["parent-id", "partner-id"] })],
      buildings: [makeBuilding({ capacity: undefined })]
    });

    expect(model.household).toMatchObject({
      livingMembers: 2,
      capacity: 3,
      adultMembers: 2,
      dependentMembers: 0,
      adultCapacity: 2,
      dependentCapacity: 1,
      shelterStatus: "shared shelter",
      label: "2 / 2 ADULTS · 0 / 1 DEPENDANTS · SHARED SHELTER"
    });
  });

  it("shows pregnancy progress and the recorded co-parent, clamped to gestation bounds", () => {
    const selected = makeAgent("parent-id", {
      partnerId: "partner-id",
      pregnancy: { partnerId: "partner-id", conceivedAtTick: 10, progressYears: GESTATION_YEARS / 2 }
    });
    const agents = [selected, makeAgent("partner-id", { name: "Tavi" })];
    const context = { agents, households: [], buildings: [] };

    expect(buildFamilyInspectorModel(selected, context).pregnancy).toEqual({
      progressPercent: 50,
      partner: "Tavi"
    });

    selected.pregnancy = { partnerId: "partner-id", conceivedAtTick: 10, progressYears: 999 };
    expect(buildFamilyInspectorModel(selected, context).pregnancy?.progressPercent).toBe(100);

    selected.pregnancy = { partnerId: "partner-id", conceivedAtTick: 10, progressYears: -1 };
    expect(buildFamilyInspectorModel(selected, context).pregnancy?.progressPercent).toBe(0);
  });

  it("shows the same first conception blocker as the simulation without exposing internal reproductive data", () => {
    const world = createWorld(1092, { width: 32, height: 24 });
    const selected = makeAgent("parent-id", {
      householdId: "family",
      partnerId: "partner-id",
      reproductiveProfile: "gestational"
    });
    const partner = makeAgent("partner-id", {
      householdId: "family",
      partnerId: "parent-id",
      reproductiveProfile: "fertilising"
    });
    world.agents = [selected, partner];
    world.relationships = [{
      id: "family-partnership",
      firstAgentId: selected.id,
      secondAgentId: partner.id,
      kind: "partner",
      strength: 100,
      formedAtTick: 60,
      lastContactTick: 120
    }];
    world.households = [makeHousehold({
      memberIds: [selected.id, partner.id],
      guardianIds: [selected.id, partner.id],
      homeBuildingId: null
    })];
    world.stockpile.inventory.food = 100;

    const readiness = getConceptionReadinessForAgent(world, selected.id);
    const model = buildFamilyInspectorModel(selected, world);

    expect(readiness.blocker).toBe("no-shared-home");
    expect(model.conception).toMatchObject({
      eligible: readiness.eligible,
      blocker: readiness.blocker,
      message: readiness.message
    });
    expect(JSON.stringify(model)).not.toContain("gestational");
    expect(JSON.stringify(model)).not.toContain("fertilising");
  });

  it("handles legacy inhabitants with no saved family data without inventing relationships", () => {
    const selected = makeAgent("legacy");
    const model = buildFamilyInspectorModel(selected, {
      agents: [selected],
      households: [],
      buildings: []
    });

    expect(model).toMatchObject({
      lifeStage: "adult",
      partner: "NONE RECORDED",
      parents: [],
      children: [],
      household: {
        livingMembers: 0,
        capacity: null,
        shelterStatus: "not recorded",
        label: "NO FAMILY RECORD"
      },
      pregnancy: null
    });
  });
});
