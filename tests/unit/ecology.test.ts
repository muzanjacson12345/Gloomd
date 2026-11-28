import { describe, expect, it } from "vitest";
import { takeResource, isResourceHarvestable } from "../../src/core/resources";
import { createWorld, fishRegrowthTicksForHabitat } from "../../src/core/world-generation";
import { stepWorld } from "../../src/core/simulation";

describe("resource ecology", () => {
  it("recovers fish faster where a bank has more freshwater habitat", () => {
    expect(fishRegrowthTicksForHabitat(1)).toBe(2_880);
    expect(fishRegrowthTicksForHabitat(2)).toBe(2_160);
    expect(fishRegrowthTicksForHabitat(3)).toBe(1_440);
    expect(fishRegrowthTicksForHabitat(4)).toBe(720);
    expect(fishRegrowthTicksForHabitat(0)).toBe(2_880);
  });

  it("assigns generated fish patches a recovery interval from actual water adjacency", () => {
    const world = createWorld(20261128);
    const fish = world.resources.filter((resource) => resource.kind === "fish");
    expect(fish.length).toBeGreaterThan(0);
    for (const patch of fish) {
      const adjacentWater = [
        world.tiles[patch.y - 1]?.[patch.x],
        world.tiles[patch.y + 1]?.[patch.x],
        world.tiles[patch.y]?.[patch.x - 1],
        world.tiles[patch.y]?.[patch.x + 1]
      ].filter((tile) => tile?.waterKind === "freshwater").length;
      expect(patch.regrowEveryTicks).toBe(fishRegrowthTicksForHabitat(adjacentWater));
    }
  });

  it("keeps a harvested timber stand clearcut, protects its sapling, then restores harvestable forest", () => {
    const world = createWorld(424242, { width: 32, height: 24 });
    world.agents = [];
    world.resources = [{
      id: "forest-stand",
      kind: "wood",
      x: 5,
      y: 5,
      quantity: 2,
      maxQuantity: 2,
      regrowEveryTicks: 7_200,
      forestRegrowth: true,
      forestGrowthStage: "mature"
    }];
    world.tiles[5]![5]!.terrain = "forest";

    expect(takeResource(world, "forest-stand", 2)).toBe(2);
    const stand = world.resources[0]!;
    expect(stand.quantity).toBe(0);
    expect(stand.forestGrowthStage).toBe("clearcut");
    expect(isResourceHarvestable(stand)).toBe(false);

    stepWorld(world, 7_199);
    expect(stand.quantity).toBe(0);
    stepWorld(world);
    expect(stand.quantity).toBe(1);
    expect(stand.forestGrowthStage).toBe("sapling");
    expect(isResourceHarvestable(stand)).toBe(false);
    expect(takeResource(world, stand.id, 1)).toBe(0);
    expect(stand.quantity).toBe(1);
    expect(world.events.some((event) => event.kind === "forest_sapling")).toBe(true);

    stepWorld(world, 7_200);
    expect(stand.quantity).toBe(2);
    expect(stand.forestGrowthStage).toBe("mature");
    expect(isResourceHarvestable(stand)).toBe(true);
    expect(world.events.some((event) => event.kind === "forest_regrown")).toBe(true);
  });
});
