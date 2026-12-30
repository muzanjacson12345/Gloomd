import { describe, expect, it } from "vitest";
import { createWorld } from "../../src/core/world-generation";
import { isResourceHarvestable } from "../../src/core/resources";
import {
  ROOT_PATCH_RECOVERY_TICKS,
  advanceRootPatchRecovery,
  uprootRootPatch
} from "../../src/core/root-foraging";
import type { ResourceNode, ResourceKind } from "../../src/core/types";

function worldWithRootPatch() {
  const world = createWorld(404, { width: 16, height: 16 });
  const point = world.tiles.flatMap((row, y) => row.map((tile, x) => ({ tile, x, y })))
    .find(({ tile }) => tile.walkable);
  if (!point) throw new Error("Test world has no walkable tile");
  const root = {
    id: "root-patch-a",
    kind: "roots" as ResourceKind,
    x: point.x,
    y: point.y,
    quantity: 3,
    maxQuantity: 3,
    regrowEveryTicks: ROOT_PATCH_RECOVERY_TICKS,
    rootGrowthStage: "mature" as const
  } as ResourceNode;
  world.resources = [root];
  return { world, root };
}

describe("destructive root foraging", () => {
  it("uproots the full edible patch and protects it for a long recovery period", () => {
    const { world, root } = worldWithRootPatch();
    const food = uprootRootPatch(world, root.id);

    expect(food).toBe(3);
    expect(root.quantity).toBe(0);
    expect(root.rootGrowthStage).toBe("recovering");
    expect(root.nextRegrowTick).toBe(world.tick + ROOT_PATCH_RECOVERY_TICKS);
    expect(isResourceHarvestable(root)).toBe(false);
  });

  it("does not allow partial or repeated harvesting while the plant recovers", () => {
    const { world, root } = worldWithRootPatch();
    expect(uprootRootPatch(world, root.id)).toBe(3);
    expect(uprootRootPatch(world, root.id)).toBe(0);
    expect(root.quantity).toBe(0);
    expect(root.rootGrowthStage).toBe("recovering");
  });

  it("keeps the patch dormant until the full recovery interval has elapsed", () => {
    const { world, root } = worldWithRootPatch();
    expect(uprootRootPatch(world, root.id)).toBe(3);

    world.tick += ROOT_PATCH_RECOVERY_TICKS - 1;
    expect(advanceRootPatchRecovery(world)).toHaveLength(0);
    expect(root.quantity).toBe(0);
    expect(isResourceHarvestable(root)).toBe(false);

    world.tick += 1;
    expect(advanceRootPatchRecovery(world)).toContain(root);
    expect(root.quantity).toBe(root.maxQuantity);
    expect(root.rootGrowthStage).toBe("mature");
    expect(root.nextRegrowTick).toBeNull();
    expect(isResourceHarvestable(root)).toBe(true);
  });

  it("returns zero for missing and non-root resource IDs", () => {
    const { world } = worldWithRootPatch();
    expect(uprootRootPatch(world, "missing")).toBe(0);
    world.resources[0]!.kind = "wood";
    expect(uprootRootPatch(world, world.resources[0]!.id)).toBe(0);
  });
});
