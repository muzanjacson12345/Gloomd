import type { ResourceNode, WorldState } from "./types";

/** A harvested root plant remains dormant for seven complete simulated days. */
export const ROOT_PATCH_RECOVERY_TICKS = 10_080;

export function uprootRootPatch(world: WorldState, resourceId: string): number {
  const patch = world.resources.find(resource => resource.id === resourceId && resource.kind === "roots");
  if (!patch || patch.quantity <= 0 || patch.rootGrowthStage === "recovering") return 0;

  const harvested = Math.max(0, Math.floor(patch.quantity));
  if (harvested <= 0) return 0;

  patch.quantity = 0;
  patch.rootGrowthStage = "recovering";
  patch.regrowEveryTicks = ROOT_PATCH_RECOVERY_TICKS;
  patch.nextRegrowTick = world.tick + ROOT_PATCH_RECOVERY_TICKS;
  return harvested;
}

/** Restore dormant root patches atomically; no edible units appear before maturity. */
export function advanceRootPatchRecovery(world: WorldState): ResourceNode[] {
  const recovered: ResourceNode[] = [];
  for (const patch of world.resources) {
    if (patch.kind !== "roots" || patch.rootGrowthStage !== "recovering" ||
        patch.nextRegrowTick === undefined || patch.nextRegrowTick === null ||
        world.tick < patch.nextRegrowTick) continue;

    patch.quantity = patch.maxQuantity;
    patch.rootGrowthStage = "mature";
    patch.nextRegrowTick = null;
    recovered.push(patch);
  }
  return recovered;
}
