import type { GridPoint, WorldState } from "./types";

interface OpenNode {
  index: number;
  cost: number;
  estimate: number;
  priority: number;
}

export type PathStepCost = (from: GridPoint, to: GridPoint) => number;
function gridStepCost(from: GridPoint, to: GridPoint): number {
  return from.x !== to.x && from.y !== to.y ? Math.SQRT2 : 1;
}

class MinHeap {
  private readonly values: OpenNode[] = [];

  get size(): number {
    return this.values.length;
  }

  push(value: OpenNode): void {
    this.values.push(value);
    let index = this.values.length - 1;

    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      const parentValue = this.values[parent];
      if (!parentValue || compare(parentValue, value) <= 0) break;
      this.values[index] = parentValue;
      index = parent;
    }

    this.values[index] = value;
  }

  pop(): OpenNode | undefined {
    const first = this.values[0];
    const last = this.values.pop();
    if (!first || !last || this.values.length === 0) return first;

    let index = 0;
    while (true) {
      const left = index * 2 + 1;
      const right = left + 1;
      if (left >= this.values.length) break;

      let child = left;
      const leftValue = this.values[left];
      const rightValue = this.values[right];

      if (rightValue && leftValue && compare(rightValue, leftValue) < 0) {
        child = right;
      }

      const childValue = this.values[child];
      if (!childValue || compare(last, childValue) <= 0) break;

      this.values[index] = childValue;
      index = child;
    }

    this.values[index] = last;
    return first;
  }
}

function compare(left: OpenNode, right: OpenNode): number {
  return (
    left.priority - right.priority ||
    left.estimate - right.estimate ||
    left.index - right.index
  );
}

function isInside(world: WorldState, point: GridPoint): boolean {
  return (
    Number.isInteger(point.x) &&
    Number.isInteger(point.y) &&
    point.x >= 0 &&
    point.y >= 0 &&
    point.x < world.width &&
    point.y < world.height
  );
}

export function isWalkableTile(world: WorldState, point: GridPoint): boolean {
  if (!isInside(world, point) || !world.tiles[point.y]?.[point.x]?.walkable) {
    return false;
  }

  if (world.stockpile.x === point.x && world.stockpile.y === point.y) return false;
  return !world.buildings.some(
    (building) => building.x === point.x && building.y === point.y
  );
}

/** True when another living inhabitant currently occupies this tile. */
export function isOccupiedByOtherAgent(
  world: WorldState,
  agentId: string,
  point: GridPoint
): boolean {
  return world.agents.some((agent) =>
    agent.alive && agent.id !== agentId && agent.x === point.x && agent.y === point.y
  );
}

function canStepBetweenTiles(
  world: WorldState,
  from: GridPoint,
  to: GridPoint,
  canTraverse?: (point: GridPoint) => boolean,
  allowDestinationOutsideTraversal = false
): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) return false;
  if (Math.max(Math.abs(dx), Math.abs(dy)) !== 1) return false;
  if (!isWalkableTile(world, to) ||
      (!allowDestinationOutsideTraversal && canTraverse && !canTraverse(to))) return false;

  if (dx !== 0 && dy !== 0) {
    const horizontal = { x: from.x + dx, y: from.y };
    const vertical = { x: from.x, y: from.y + dy };
    if (!isWalkableTile(world, horizontal) || !isWalkableTile(world, vertical)) return false;
    if (canTraverse && (!canTraverse(horizontal) || !canTraverse(vertical))) return false;
  }
  return true;
}

/** Validate one legal eight-direction transition, including diagonal side tiles. */
export function canStepBetweenWalkableTiles(
  world: WorldState,
  from: GridPoint,
  to: GridPoint,
  canTraverse?: (point: GridPoint) => boolean
): boolean {
  return canStepBetweenTiles(world, from, to, canTraverse);
}

function heuristic(a: GridPoint, b: GridPoint): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/**
 * Find the closest reachable tile from a set of candidate targets in one
 * breadth-first traversal. Each legal neighbouring step has equal
 * simulation-time cost. Target tiles may be exempt from the knowledge
 * predicate, while diagonal side tiles and intermediate tiles must pass it.
 */
/**
 * Dijkstra search returns the reachable target with the lowest accumulated travel cost.
 * A target may be outside canTraverse (for example, the first unknown frontier tile).
 */
export function findNearestPathToAnyTile(
  world: WorldState,
  start: GridPoint,
  targetTileIndices: ReadonlySet<number>,
  canTraverse?: (point: GridPoint) => boolean,
  compareTargets?: (leftTileIndex: number, rightTileIndex: number) => number,
  getStepCost?: PathStepCost
): { point: GridPoint; path: GridPoint[] } | null {
  if (!isWalkableTile(world, start) || targetTileIndices.size === 0) return null;
  const total = world.width * world.height;
  const startIndex = start.y * world.width + start.x;
  if (targetTileIndices.has(startIndex)) return { point: { ...start }, path: [] };
  const costs = new Float64Array(total);
  costs.fill(Number.POSITIVE_INFINITY);
  costs[startIndex] = 0;
  const parents = new Int32Array(total);
  parents.fill(-1);
  const closed = new Uint8Array(total);
  const open = new MinHeap();
  open.push({ index: startIndex, cost: 0, estimate: 0, priority: 0 });
  const directions: readonly GridPoint[] = [
    { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }, { x: -1, y: 1 },
    { x: -1, y: 0 }, { x: -1, y: -1 }, { x: 0, y: -1 }, { x: 1, y: -1 }
  ];
  let bestTargetIndex = -1, bestCost = Number.POSITIVE_INFINITY;
  while (open.size > 0) {
    const current = open.pop();
    if (!current) break;
    if (current.cost !== costs[current.index] || closed[current.index] === 1) continue;
    if (current.cost > bestCost + 1e-9) break;
    if (targetTileIndices.has(current.index)) {
      if (bestTargetIndex < 0 ||
          (compareTargets
            ? compareTargets(current.index, bestTargetIndex)
            : current.index - bestTargetIndex) < 0) {
        bestTargetIndex = current.index;
        bestCost = current.cost;
      }
      continue;
    }
    if (current.cost >= bestCost) continue;
    closed[current.index] = 1;
    const currentPoint = { x: current.index % world.width, y: Math.floor(current.index / world.width) };
    for (const direction of directions) {
      const point = { x: currentPoint.x + direction.x, y: currentPoint.y + direction.y };
      const nextIndex = point.y * world.width + point.x;
      if (closed[nextIndex] === 1) continue;
      const isTarget = targetTileIndices.has(nextIndex);
      if (!canStepBetweenTiles(world, currentPoint, point, canTraverse, isTarget)) continue;
      const stepCost = getStepCost?.(currentPoint, point) ?? gridStepCost(currentPoint, point);
      if (!Number.isFinite(stepCost) || stepCost <= 0) continue;
      const nextCost = current.cost + stepCost;
      if (nextCost + 1e-9 >= costs[nextIndex]!) continue;
      costs[nextIndex] = nextCost;
      parents[nextIndex] = current.index;
      open.push({ index: nextIndex, cost: nextCost, estimate: 0, priority: nextCost });
    }
  }
  if (bestTargetIndex < 0) return null;
  const reversedPath: GridPoint[] = [];
  let cursor = bestTargetIndex;
  while (cursor !== startIndex) {
    reversedPath.push({ x: cursor % world.width, y: Math.floor(cursor / world.width) });
    cursor = parents[cursor] ?? -1;
    if (cursor < 0) return null;
  }
  reversedPath.reverse();
  return { point: { x: bestTargetIndex % world.width, y: Math.floor(bestTargetIndex / world.width) }, path: reversedPath };
}
function octileHeuristic(a: GridPoint, b: GridPoint): number {
  const dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y);
  const diagonal = Math.min(dx, dy);
  return diagonal * Math.SQRT2 + Math.max(dx, dy) - diagonal;
}

export function findPath(
  world: WorldState,
  start: GridPoint,
  goal: GridPoint,
  canTraverse?: (point: GridPoint) => boolean,
  getStepCost?: PathStepCost
): GridPoint[] | null {
  if (!isWalkableTile(world, start) || !isWalkableTile(world, goal) ||
      (canTraverse && !canTraverse(goal))) return null;
  if (start.x === goal.x && start.y === goal.y) return [];

  const total = world.width * world.height;
  const startIndex = start.y * world.width + start.x;
  const goalIndex = goal.y * world.width + goal.x;
  const costs = new Float64Array(total);
  costs.fill(Number.POSITIVE_INFINITY);
  costs[startIndex] = 0;

  const parents = new Int32Array(total);
  parents.fill(-1);

  const closed = new Uint8Array(total);
  const open = new MinHeap();
  const startEstimate = octileHeuristic(start, goal);

  open.push({
    index: startIndex,
    cost: 0,
    estimate: startEstimate,
    priority: startEstimate
  });

  // A fixed right/down/left/up order keeps equally good routes reproducible.
  const directions: readonly GridPoint[] = [
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
    { x: -1, y: 1 },
    { x: -1, y: 0 },
    { x: -1, y: -1 },
    { x: 0, y: -1 },
    { x: 1, y: -1 }
  ];

  while (open.size > 0) {
    const current = open.pop();
    if (!current) break;

    if (current.cost !== costs[current.index] || closed[current.index] === 1) {
      continue;
    }

    if (current.index === goalIndex) {
      const reversed: GridPoint[] = [];
      let cursor = goalIndex;

      while (cursor !== startIndex) {
        reversed.push({
          x: cursor % world.width,
          y: Math.floor(cursor / world.width)
        });
        cursor = parents[cursor] ?? -1;
        if (cursor < 0) return null;
      }

      reversed.reverse();
      return reversed;
    }

    closed[current.index] = 1;
    const currentPoint = {
      x: current.index % world.width,
      y: Math.floor(current.index / world.width)
    };

    for (const direction of directions) {
      const point = {
        x: currentPoint.x + direction.x,
        y: currentPoint.y + direction.y
      };
      if (!canStepBetweenWalkableTiles(world, currentPoint, point, canTraverse)) continue;

      const neighborIndex = point.y * world.width + point.x;
      if (closed[neighborIndex] === 1) continue;

      const stepCost = getStepCost?.(currentPoint, point) ?? gridStepCost(currentPoint, point);
      if (!Number.isFinite(stepCost) || stepCost <= 0) continue;
      const nextCost = current.cost + stepCost;
      if (nextCost >= costs[neighborIndex]!) continue;

      costs[neighborIndex] = nextCost;
      parents[neighborIndex] = current.index;

      const estimate = octileHeuristic(point, goal);
      open.push({
        index: neighborIndex,
        cost: nextCost,
        estimate,
        priority: nextCost + estimate
      });
    }
  }

  return null;
}
