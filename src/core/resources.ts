import type { ResourceNode, WorldState } from "./types";

export function isResourceHarvestable(resource: ResourceNode): boolean {
  if (resource.quantity <= 0) return false;
  if (resource.kind === "roots" && resource.rootGrowthStage === "recovering") return false;
  return !(
    resource.kind === "wood" &&
    resource.forestRegrowth === true &&
    resource.forestGrowthStage === "sapling"
  );
}

export function takeResource(world: WorldState, resourceId: string, amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;

  const resource = world.resources.find((node) => node.id === resourceId);
  // Root plants must be uprooted as one destructive harvest, never partially picked.
  if (!resource || resource.kind === "roots" || !isResourceHarvestable(resource)) return 0;

  const requested = Math.floor(amount);
  if (requested <= 0) return 0;

  const taken = Math.min(resource.quantity, requested);
  resource.quantity -= taken;

  if (taken > 0 && resource.kind === "wood" &&
      resource.forestRegrowth === true && resource.quantity === 0) {
    resource.forestGrowthStage = "clearcut";
  }
  if (taken > 0 && resource.regrowEveryTicks !== null && resource.regrowEveryTicks > 0) {
    resource.nextRegrowTick = world.tick + resource.regrowEveryTicks;
  }
  return taken;
}
