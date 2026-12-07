import { describe, expect, it } from "vitest";
import { createWorld } from "../../src/core/world-generation";
import { createCamera } from "../../src/render/camera";
import { CanvasWorldRenderer } from "../../src/render/canvas-renderer";

describe("incremental exploration rendering", () => {
  it("paints newly explored tiles without rebuilding the full world image", () => {
    const previousDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
    let imageDataBuilds = 0;
    let incrementalPaints = 0;
    let incrementalClears = 0;
    const offscreenContext = {
      createImageData(width: number, height: number) {
        imageDataBuilds += 1;
        return { data: new Uint8ClampedArray(width * height * 4) } as ImageData;
      },
      putImageData() {},
      clearRect() { incrementalClears += 1; },
      fillRect() { incrementalPaints += 1; }
    };
    const fakeDocument = {
      createElement() {
        return {
          width: 0,
          height: 0,
          getContext() { return offscreenContext; }
        } as unknown as HTMLCanvasElement;
      }
    };

    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: fakeDocument
    });

    try {
      const world = createWorld(52, { width: 16, height: 16 });
      world.exploredTiles = [];
      world.agents = [{
        id: "memory-agent",
        name: "Mira",
        ageYears: 25,
        x: 4,
        y: 4,
        traits: { curiosity: 0.5, diligence: 0.5, sociability: 0.5 },
        needs: { hunger: 0, thirst: 0, energy: 100, health: 100 },
        inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
        role: "generalist",
        currentGoal: "wait",
        perceptionRadius: 8,
        alive: true,
        homeId: null,
        buildingId: null,
        exploredTiles: [4 * world.width + 4]
      }];

      const context = {
        canvas: { width: 64, height: 64 },
        save() {},
        restore() {},
        setTransform() {},
        translate() {},
        scale() {},
        clearRect() {},
        fillRect() {},
        beginPath() {},
        closePath() {},
        moveTo() {},
        lineTo() {},
        arc() {},
        ellipse() {},
        fill() {},
        stroke() {},
        strokeRect() {},
        fillText() {},
        setLineDash() {},
        drawImage() {}
      } as unknown as CanvasRenderingContext2D;
      const renderer = new CanvasWorldRenderer();
      const camera = createCamera(world.width, world.height, 4);
      const viewport = { width: 64, height: 64 };
      const layers = {
        terrain: false,
        resources: false,
        agents: false,
        buildings: false,
        stockpile: false,
        knowledge: true
      };

      renderer.render(world, camera, context, viewport, layers);
      expect(imageDataBuilds).toBe(1);
      expect(incrementalPaints).toBe(0);

      world.agents[0]!.exploredTiles!.push(5 * world.width + 4);
      renderer.render(world, camera, context, viewport, layers);
      expect(imageDataBuilds).toBe(1);
      expect(incrementalPaints).toBe(1);
      expect(incrementalClears).toBe(1);

      renderer.render(world, camera, context, viewport, layers);
      expect(imageDataBuilds).toBe(1);
      expect(incrementalPaints).toBe(1);
      expect(incrementalClears).toBe(1);
    } finally {
      if (previousDocument) {
        Object.defineProperty(globalThis, "document", previousDocument);
      } else {
        Reflect.deleteProperty(globalThis, "document");
      }
    }
  });
});
