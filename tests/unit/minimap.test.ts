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

  
  it("rasterizes static terrain once and reuses it while minimap markers move", () => {
    const world = createWorld(63, { width: 16, height: 16 });
    let imageBuilds = 0;
    let terrainBlits = 0;
    const offscreenContext = {
      createImageData(width: number, height: number) {
        imageBuilds += 1;
        return { data: new Uint8ClampedArray(width * height * 4) } as ImageData;
      },
      putImageData() {}
    };
    const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: {
        createElement() {
          return {
            width: 0,
            height: 0,
            getContext() { return offscreenContext; }
          } as unknown as HTMLCanvasElement;
        }
      }
    });
    const context = {
      canvas: { width: 16, height: 16 },
      clearRect() {},
      fillRect() {},
      beginPath() {},
      arc() {},
      fill() {},
      stroke() {},
      strokeRect() {},
      drawImage() { terrainBlits += 1; }
    } as unknown as CanvasRenderingContext2D;

    try {
      const camera = createCamera(world.width, world.height, 1);
      drawMiniMap(context, world, camera);
      camera.centerX += 1;
      drawMiniMap(context, world, camera);

      expect(imageBuilds).toBe(1);
      expect(terrainBlits).toBe(2);
    } finally {
      if (previousDocument) {
        Object.defineProperty(globalThis, "document", previousDocument);
      } else {
        Reflect.deleteProperty(globalThis, "document");
      }
    }
  });
  });
});
