import { describe, expect, it } from "vitest";
import { findNearestPathToAnyTile, findPath } from "../../src/core/pathfinding";
import type { Tile, WorldState } from "../../src/core/types";

function makeWorld(rows: string[]): WorldState {
  const tiles: Tile[][] = rows.map((row) =>
    Array.from(row, (cell) => ({
      terrain: cell === "#" ? "mountain" : cell === "~" ? "water" : "grassland",
      elevation: cell === "#" ? 0.9 : 0.4,
      moisture: 0.4,
      waterKind: cell === "~" ? "freshwater" : "none",
      walkable: cell === "."
    }))
  );

  return {
    seed: 1,
    randomState: 1,
    width: rows[0]?.length ?? 0,
    height: rows.length,
    tiles,
    resources: [],
    stockpile: { id: "test-stockpile", x: -1, y: -1, inventory: { wood: 0, stone: 0, food: 0, fish: 0 }, capacityPerResource: 120 },
    buildings: [],
    agents: [],
    tick: 0,
    events: []
  };
}

describe("grid pathfinding", () => {
  it("finds a walkable four-way route around an obstacle wall", () => {
    const world = makeWorld([".....", ".###.", "....."]);
    const path = findPath(world, { x: 0, y: 1 }, { x: 4, y: 1 });

    expect(path).not.toBeNull();
    expect(path?.[0]).not.toEqual({ x: 0, y: 1 });
    expect(path?.at(-1)).toEqual({ x: 4, y: 1 });

    let previous = { x: 0, y: 1 };
    for (const point of path ?? []) {
      expect(world.tiles[point.y]?.[point.x]?.walkable).toBe(true);
      const dx = Math.abs(point.x - previous.x);
      const dy = Math.abs(point.y - previous.y);
      expect(Math.max(dx, dy)).toBe(1);
      if (dx === 1 && dy === 1) {
        expect(world.tiles[previous.y]?.[point.x]?.walkable).toBe(true);
        expect(world.tiles[point.y]?.[previous.x]?.walkable).toBe(true);
      }
      previous = point;
    }
  });

  it("returns null when the destination is blocked, outside the map or unreachable", () => {
    const world = makeWorld(["...", "###", "..."]);

    expect(findPath(world, { x: 0, y: 0 }, { x: 2, y: 2 })).toBeNull();
    expect(findPath(world, { x: 0, y: 0 }, { x: 1, y: 1 })).toBeNull();
    expect(findPath(world, { x: 0, y: 0 }, { x: 3, y: 0 })).toBeNull();
  });

  it("routes around construction sites and rejects both unfinished and completed building tiles", () => {
    const world = makeWorld([".....", ".....", "....."]);
    world.buildings.push({
      id: "shelter-site-1",
      kind: "shelter",
      x: 2,
      y: 1,
      status: "under_construction",
      workDone: 3,
      workRequired: 12,
      builderId: "builder-1"
    });

    const route = findPath(world, { x: 1, y: 1 }, { x: 3, y: 1 });
    expect(route).not.toBeNull();
    expect(route).toHaveLength(4);
    expect(route).not.toContainEqual({ x: 2, y: 1 });
    expect(findPath(world, { x: 1, y: 1 }, { x: 2, y: 1 })).toBeNull();

    const site = world.buildings[0];
    if (!site) throw new Error("Test building was not created");
    site.status = "complete";
    expect(findPath(world, { x: 1, y: 1 }, { x: 2, y: 1 })).toBeNull();
  });

  it("treats the communal stockpile as a blocked map tile", () => {
    const world = makeWorld([".....", ".....", "....."]);
    world.stockpile.x = 2;
    world.stockpile.y = 1;

    const route = findPath(world, { x: 1, y: 1 }, { x: 3, y: 1 });
    expect(route).not.toBeNull();
    expect(route).toHaveLength(4);
    expect(route).not.toContainEqual({ x: 2, y: 1 });
    expect(findPath(world, { x: 1, y: 1 }, { x: 2, y: 1 })).toBeNull();
  });

  it("returns an empty path when already at the destination", () => {
    const world = makeWorld(["..."]);

    expect(findPath(world, { x: 1, y: 0 }, { x: 1, y: 0 })).toEqual([]);
  });

  it("can restrict a route to tiles the traveller is allowed to use", () => {
    const world = makeWorld(["......."]);
    const partiallyKnown = new Set([1, 5, 6]);
    expect(findPath(
      world,
      { x: 0, y: 0 },
      { x: 6, y: 0 },
      (point) => partiallyKnown.has(point.x)
    )).toBeNull();

    const fullyKnown = new Set([1, 2, 3, 4, 5, 6]);
    expect(findPath(
      world,
      { x: 0, y: 0 },
      { x: 6, y: 0 },
      (point) => fullyKnown.has(point.x)
    )).toEqual([
      { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 },
      { x: 4, y: 0 }, { x: 5, y: 0 }, { x: 6, y: 0 }
    ]);
  });


  it("finds the nearest reachable target in one breadth-first traversal", () => {
    const world = makeWorld([".....", ".###.", "....."]);
    const nearIndex = 2;
    const farIndex = world.width + 4;
    const route = findNearestPathToAnyTile(
      world,
      { x: 0, y: 1 },
      new Set([farIndex, nearIndex])
    );

    expect(route?.point).toEqual({ x: 2, y: 0 });
    expect(route?.path).toHaveLength(3);
    expect(route?.path.at(-1)).toEqual({ x: 2, y: 0 });
  });

  it("uses a stable target comparator when candidates are equally close", () => {
    const world = makeWorld(["....", "....", "...."]);
    const targetIds = new Map([
      [world.width + 2, "z-resource"],
      [world.width, "a-resource"]
    ]);
    const route = findNearestPathToAnyTile(
      world,
      { x: 1, y: 1 },
      new Set(targetIds.keys()),
      undefined,
      (left, right) => targetIds.get(left)!.localeCompare(targetIds.get(right)!)
    );

    expect(route?.point).toEqual({ x: 0, y: 1 });
    expect(route?.path).toHaveLength(1);
  });

  it("keeps intermediate routes constrained while allowing a sensed target tile", () => {
    const world = makeWorld(["......."]);
    const target = new Set([6]);
    const partiallyKnown = new Set([1, 5, 6]);
    expect(findNearestPathToAnyTile(
      world,
      { x: 0, y: 0 },
      target,
      (point) => partiallyKnown.has(point.x)
    )).toBeNull();

    const knownRoute = findNearestPathToAnyTile(
      world,
      { x: 0, y: 0 },
      target,
      (point) => point.x >= 1 && point.x <= 5
    );
    expect(knownRoute?.path).toEqual([
      { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 },
      { x: 4, y: 0 }, { x: 5, y: 0 }, { x: 6, y: 0 }
    ]);
  });

  it("returns an empty path when the agent already occupies a target tile", () => {
    const world = makeWorld(["..."]);
    expect(findNearestPathToAnyTile(
      world,
      { x: 1, y: 0 },
      new Set([1])
    )).toEqual({ point: { x: 1, y: 0 }, path: [] });
  });

  it("uses direct diagonal steps across open ground", () => {
    const world = makeWorld([".....", ".....", ".....", ".....", "....."]);
    const path = findPath(world, { x: 0, y: 0 }, { x: 4, y: 4 });

    expect(path).toEqual([
      { x: 1, y: 1 },
      { x: 2, y: 2 },
      { x: 3, y: 3 },
      { x: 4, y: 4 }
    ]);
  });

  it("never cuts diagonally between two blocked side tiles", () => {
    const world = makeWorld([".#", "#."]);
    expect(findPath(world, { x: 0, y: 0 }, { x: 1, y: 1 })).toBeNull();
  });

  it("routes around a tile marked as a dynamic obstacle", () => {
    const world = makeWorld([".....", ".....", "....."]);
    const occupied = { x: 2, y: 1 };
    const route = findPath(
      world,
      { x: 1, y: 1 },
      { x: 3, y: 1 },
      (point) => point.x !== occupied.x || point.y !== occupied.y
    );

    expect(route).not.toBeNull();
    expect(route).not.toContainEqual(occupied);
  });


  it("prefers a longer grass route when a direct route crosses costly terrain", () => {
    const world = makeWorld([".....", ".....", "....."]);
    for (const x of [1, 2, 3]) world.tiles[1]![x]!.terrain = "hill";
    const route = findPath(world, { x: 0, y: 1 }, { x: 4, y: 1 }, undefined,
      (from, to) => (from.x !== to.x && from.y !== to.y ? Math.SQRT2 : 1) *
        (world.tiles[to.y]?.[to.x]?.terrain === "hill" ? 5 : 1));
    expect(route).not.toBeNull();
    expect(route?.some((point) => point.y === 1 && point.x >= 1 && point.x <= 3)).toBe(false);
  });
  it("uses weighted travel time rather than tile count to choose a target", () => {
    const world = makeWorld(["...", "...", "..."]);
    world.tiles[0]![1]!.terrain = "hill";
    const route = findNearestPathToAnyTile(world, { x: 0, y: 0 },
      new Set([1, world.width * 2]), undefined, undefined,
      (_from, to) => to.x === 1 && to.y === 0 ? 5 : 1);
    expect(route?.point).toEqual({ x: 0, y: 2 });
  });
});