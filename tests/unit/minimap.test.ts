import { describe, expect, it } from "vitest";
import { drawMiniMap, miniMapToWorld, worldToMiniMap } from "../../src/render/minimap";
import { createWorld } from "../../src/core/world-generation";
import { createCamera } from "../../src/render/camera";

describe("minimap coordinates", () => {
  const world = { width: 128, height: 96 };
  const viewport = { width: 160, height: 120 };

  it("round-trips a world position through the minimap", () => {
    const point = { x: 32, y: 70 };
    const mini = worldToMiniMap(point, world, viewport);
    const restored = miniMapToWorld(mini, world, viewport);
    expect(restored.x).toBeCloseTo(point.x, 8);
    expect(restored.y).toBeCloseTo(point.y, 8);
  });

  it("maps the centre of the minimap to the centre of the world", () => {
    const point = miniMapToWorld({ x: 80, y: 60 }, world, viewport);
    expect(point.x).toBeCloseTo(64, 8);
    expect(point.y).toBeCloseTo(48, 8);
  });

  it("clamps clicks outside the minimap to valid world coordinates", () => {
    const point = miniMapToWorld({ x: -20, y: 200 }, world, viewport);
    expect(point.x).toBeGreaterThanOrEqual(0);
    expect(point.y).toBeGreaterThanOrEqual(0);
    expect(point.x).toBeLessThanOrEqual(world.width);
    expect(point.y).toBeLessThanOrEqual(world.height);
  });
});


describe("minimap symbols", () => {
  it("renders resource markers and profession-coloured circular people", () => {
    const world = createWorld(31, { width: 16, height: 16 });
    world.resources = [{ id: "wood-marker", kind: "wood", x: 4, y: 4, quantity: 2, maxQuantity: 3, regrowEveryTicks: null }];
    world.agents = [{
      id: "fisher", name: "Mira", ageYears: 25, x: 7, y: 7,
      traits: { curiosity: 0.5, diligence: 0.5, sociability: 0.5 },
      needs: { hunger: 0, thirst: 0, energy: 100, health: 100 },
      inventory: { food: 0, fish: 0, wood: 0, stone: 0 }, role: "fisher", currentGoal: "wait",
      perceptionRadius: 8, alive: true, homeId: null, buildingId: null
    }];
    const calls = { arc: 0 };
    const context = {
      canvas: { width: 160, height: 120 }, clearRect() {}, fillRect() {},
      beginPath() {}, arc() { calls.arc += 1; }, fill() {}, stroke() {}, strokeRect() {}
    } as unknown as CanvasRenderingContext2D;
    drawMiniMap(context, world, createCamera(world.width, world.height, 1));
    expect(calls.arc).toBeGreaterThan(1);
  });
});
