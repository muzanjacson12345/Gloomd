import { describe, expect, it } from "vitest";
import {
  assignWorkOrders,
  scoreWorkOrderCandidate,
  type WorkOrderCandidate
} from "../../src/core/work-orders";

function candidate(overrides: Partial<WorkOrderCandidate> = {}): WorkOrderCandidate {
  return {
    agentId: "agent-a",
    targetId: "resource-a",
    targetX: 10,
    targetY: 12,
    kind: "food",
    goal: "seek_food",
    priority: 50,
    requestedUnits: 2,
    reason: "The settlement food reserve is low.",
    distance: 8,
    skill: 20,
    diligence: 0.5,
    roleAffinity: 0.5,
    continuity: 0,
    ...overrides
  };
}

describe("target-based work-order matching", () => {
  it("gives a worker their highest-utility reachable task", () => {
    const assignments = assignWorkOrders([
      candidate({ targetId: "near-food", priority: 45, distance: 2 }),
      candidate({ targetId: "urgent-food", priority: 60, distance: 20 })
    ]);
    expect(assignments).toHaveLength(1);
    expect(assignments[0]?.targetId).toBe("urgent-food");
  });

  it("never assigns one exclusive target to two workers", () => {
    const assignments = assignWorkOrders([
      candidate({ agentId: "agent-a", targetId: "single-patch", skill: 10 }),
      candidate({ agentId: "agent-b", targetId: "single-patch", skill: 90 })
    ]);
    expect(assignments).toHaveLength(1);
    expect(assignments[0]?.agentId).toBe("agent-b");
  });

  it("never assigns two simultaneous orders to one worker", () => {
    const assignments = assignWorkOrders([
      candidate({ targetId: "food", priority: 70 }),
      candidate({ targetId: "wood", kind: "wood", goal: "gather_wood", priority: 60 })
    ]);
    expect(assignments).toHaveLength(1);
    expect(assignments[0]?.targetId).toBe("food");
  });

  it("lets higher urgency beat small skill and role differences", () => {
    const assignments = assignWorkOrders([
      candidate({ agentId: "expert", targetId: "low", priority: 50, skill: 100, roleAffinity: 1 }),
      candidate({ agentId: "generalist", targetId: "urgent", priority: 51, skill: 0, roleAffinity: 0 })
    ]);
    expect(assignments[0]?.targetId).toBe("urgent");
  });

  it("uses skill and role affinity to break comparable-priority ties", () => {
    const skilled = candidate({ agentId: "skilled", targetId: "same", skill: 90, roleAffinity: 1 });
    const unskilled = candidate({ agentId: "unskilled", targetId: "same", skill: 10, roleAffinity: 0 });
    const assignments = assignWorkOrders([unskilled, skilled]);
    expect(assignments[0]?.agentId).toBe("skilled");
  });

  it("penalises remote work when urgency and suitability are equal", () => {
    const near = candidate({ agentId: "near", targetId: "same", distance: 3 });
    const far = candidate({ agentId: "far", targetId: "same", distance: 40 });
    const assignments = assignWorkOrders([far, near]);
    expect(assignments[0]?.agentId).toBe("near");
  });

  it("uses successful work memories to prefer a worker with relevant experience", () => {
    const experienced = candidate({
      agentId: "experienced", targetId: "same",
      recentExperience: 80, recentRepetition: 0.25
    });
    const newcomer = candidate({
      agentId: "newcomer", targetId: "same",
      recentExperience: 0, recentRepetition: 0, curiosity: 0.5
    });
    expect(assignWorkOrders([newcomer, experienced])[0]?.agentId).toBe("experienced");
  });

  it("lets curiosity help a villager try unfamiliar work when urgency is equal", () => {
    const curious = candidate({
      agentId: "curious", targetId: "same",
      recentExperience: 0, recentRepetition: 0, curiosity: 1
    });
    const indifferent = candidate({
      agentId: "indifferent", targetId: "same",
      recentExperience: 0, recentRepetition: 0, curiosity: 0
    });
    expect(assignWorkOrders([indifferent, curious])[0]?.agentId).toBe("curious");
  });

  it("discourages repeating the same work when another worker is equally suitable", () => {
    const varied = candidate({
      agentId: "varied", targetId: "same",
      recentExperience: 20, recentRepetition: 0.1
    });
    const repetitive = candidate({
      agentId: "repetitive", targetId: "same",
      recentExperience: 20, recentRepetition: 1
    });
    expect(assignWorkOrders([repetitive, varied])[0]?.agentId).toBe("varied");
  });

  it("prefers a richer reachable patch when urgency and travel are equal", () => {
    const small = candidate({ targetId: "small", targetYield: 1 });
    const rich = candidate({ targetId: "rich", targetYield: 8 });
    expect(assignWorkOrders([small, rich])[0]?.targetId).toBe("rich");
  });

  it("keeps real settlement urgency above the learning and curiosity bonuses", () => {
    const experienced = candidate({
      agentId: "experienced", targetId: "routine",
      priority: 50, recentExperience: 100, curiosity: 0
    });
    const urgent = candidate({
      agentId: "urgent", targetId: "emergency",
      priority: 51, recentExperience: 0, curiosity: 0
    });
    expect(assignWorkOrders([experienced, urgent])[0]?.targetId).toBe("emergency");
  });

  it("uses continuity to prevent unnecessary reassignment", () => {
    const continuing = candidate({ agentId: "continuing", targetId: "same", continuity: 1 });
    const newWorker = candidate({ agentId: "new", targetId: "same", continuity: 0 });
    const assignments = assignWorkOrders([newWorker, continuing]);
    expect(assignments[0]?.agentId).toBe("continuing");
  });

  it("breaks equal-score ties deterministically by agent and target ID", () => {
    const assignments = assignWorkOrders([
      candidate({ agentId: "zeta", targetId: "z-target" }),
      candidate({ agentId: "alpha", targetId: "a-target" })
    ]);
    expect(assignments[0]?.agentId).toBe("alpha");
    expect(assignWorkOrders([
      candidate({ agentId: "zeta", targetId: "z-target" }),
      candidate({ agentId: "alpha", targetId: "a-target" })
    ])).toEqual(assignments);
  });

  it("clamps negative and non-finite numeric preferences safely", () => {
    const malformed = candidate({
      priority: Number.NaN,
      requestedUnits: -5,
      distance: -10,
      skill: Number.POSITIVE_INFINITY,
      diligence: -1,
      roleAffinity: 2,
      continuity: Number.NaN
    });
    expect(scoreWorkOrderCandidate(malformed)).toBe(100);
    expect(assignWorkOrders([malformed])).toEqual([]);
  });

  it("ignores candidates with blank identities or non-positive work quantities", () => {
    expect(assignWorkOrders([
      candidate({ agentId: " " }),
      candidate({ targetId: " " }),
      candidate({ requestedUnits: 0 }),
      candidate({ requestedUnits: -3 })
    ])).toEqual([]);
  });

  it("respects per-kind and total staffing limits", () => {
    const assignments = assignWorkOrders([
      candidate({ agentId: "food-a", targetId: "food-a", kind: "food", priority: 100 }),
      candidate({ agentId: "food-b", targetId: "food-b", kind: "food", priority: 99 }),
      candidate({ agentId: "fish-a", targetId: "fish-a", kind: "fish", goal: "seek_fish", priority: 98 }),
      candidate({ agentId: "wood-a", targetId: "wood-a", kind: "wood", goal: "gather_wood", priority: 97 })
    ], { byKind: { food: 1, fish: 1, wood: 2 }, maxTotal: 2 });
    expect(assignments).toHaveLength(2);
    expect(assignments.filter((order) => order.kind === "food")).toHaveLength(1);
    expect(assignments.filter((order) => order.kind === "fish")).toHaveLength(1);
  });

  it("preserves the target path in the assigned order", () => {
    const path = [{ x: 4, y: 5 }, { x: 5, y: 5 }];
    const assignments = assignWorkOrders([candidate({ path })]);
    expect(assignments[0]?.path).toEqual(path);
  });
});
