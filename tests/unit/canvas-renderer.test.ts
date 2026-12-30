import { describe, expect, it } from "vitest";
import { createWorld } from "../../src/core/world-generation";
import { createCamera } from "../../src/render/camera";
import { CanvasWorldRenderer, getAgentActivityMapLabel } from "../../src/render/canvas-renderer";
import { AgentMotionAnimator } from "../../src/render/motion";
import { getBuildingAppearance } from "../../src/render/appearance";

describe("Canvas world renderer", () => {
  it("can independently show and hide cultivated farm plots", () => {
    const world = createWorld(42, { width: 16, height: 16 });
    world.farmPlots = [{ id: "plot-1", x: 8, y: 8, stage: "ready", growthProgress: 1, lastTendedTick: 0 }];
    const calls = { fillRect: 0 };
    const context = {
      canvas: { width: 96, height: 96 },
      save() {}, restore() {}, setTransform() {}, translate() {}, scale() {}, clearRect() {},
      fillRect() { calls.fillRect += 1; },
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, bezierCurveTo() {}, arc() {}, ellipse() {},
      fill() {}, stroke() {}, strokeRect() {}, fillText() {}, setLineDash() {}
    } as unknown as CanvasRenderingContext2D;
    const camera = createCamera(world.width, world.height, 12);
    const viewport = { width: 96, height: 96 };
    const renderer = new CanvasWorldRenderer();
    const layers = { terrain: false, resources: false, agents: false, buildings: false, stockpile: false };
    renderer.render(world, camera, context, viewport, { ...layers, farms: false });
    const hiddenCalls = calls.fillRect;
    calls.fillRect = 0;
    renderer.render(world, camera, context, viewport, { ...layers, farms: true });
    expect(hiddenCalls).toBe(1);
    expect(calls.fillRect).toBeGreaterThan(1);
  });


  it("provides concise map labels for a villager's current task", () => {
    expect(getAgentActivityMapLabel("gather_wood")).toBe("CUTTING WOOD");
    expect(getAgentActivityMapLabel("plant_crop")).toBe("PLANTING CROPS");
    expect(getAgentActivityMapLabel("build_shelter")).toBe("BUILDING SHELTER");
    expect(getAgentActivityMapLabel("deliver_resources")).toBe("HAULING MATERIALS");
    expect(getAgentActivityMapLabel("wait")).toBe("NO REACHABLE WORK");
  });

  it("keeps a singleton inhabitant's facing eyes visible in the distant map view", () => {
    const world = createWorld(42, { width: 16, height: 16 });
    world.agents = [{
      id: "distant-inhabitant",
      name: "Kemi",
      ageYears: 24,
      x: 8,
      y: 8,
      traits: { curiosity: 0.5, diligence: 0.5, sociability: 0.5 },
      needs: { hunger: 20, thirst: 20, energy: 100, health: 100 },
      inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
      role: "generalist",
      currentGoal: "wait",
      perceptionRadius: 12,
      alive: true,
      homeId: null,
      buildingId: null
    }];

    const calls = { rotations: [] as number[], ellipses: 0 };
    const context = {
      canvas: { width: 96, height: 96 },
      save() {}, restore() {}, setTransform() {}, translate() {}, rotate(angle: number) { calls.rotations.push(angle); },
      scale() {}, clearRect() {}, fillRect() {}, beginPath() {}, closePath() {},
      moveTo() {}, lineTo() {}, bezierCurveTo() {}, arc() {},
      ellipse() { calls.ellipses += 1; }, fill() {}, stroke() {}, strokeRect() {},
      fillText() {}, setLineDash() {}
    } as unknown as CanvasRenderingContext2D;
    const motion = new AgentMotionAnimator(100);
    motion.enqueue("distant-inhabitant", { x: 7, y: 8 }, { x: 8, y: 8 }, 100);
    motion.advance(100);

    new CanvasWorldRenderer().render(
      world,
      createCamera(world.width, world.height, 3),
      context,
      { width: 96, height: 96 },
      { terrain: false, resources: false, buildings: false, stockpile: false, agents: true, motion }
    );

    expect(calls.rotations.some((angle) => Math.abs(angle - Math.PI / 2) < 0.001)).toBe(true);
    expect(calls.ellipses).toBe(4);
  });

  it("draws only visible tiles and does not mutate simulation state", () => {
    const world = createWorld(42, { width: 16, height: 16 });
    const before = structuredClone(world);
    const calls = { fillRect: 0 };

    const context = {
      canvas: { width: 48, height: 48 },
      save() {},
      restore() {},
      setTransform() {},
      translate() {},
      scale() {},
      clearRect() {},
      fillRect() {
        calls.fillRect += 1;
      },
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {}, bezierCurveTo() {},
      arc() {},
      ellipse() {},
      fill() {},
      stroke() {},
      strokeRect() {},
      fillText() {},
      setLineDash() {}
    } as unknown as CanvasRenderingContext2D;

    const camera = createCamera(world.width, world.height, 12);
    const viewport = { width: 48, height: 48 };
    const renderer = new CanvasWorldRenderer();

    renderer.render(world, camera, context, viewport, {
      terrain: true,
      resources: false,
      agents: false
    });

    expect(calls.fillRect).toBeGreaterThan(1);
    expect(calls.fillRect).toBeLessThan(world.width * world.height);
    expect(world).toEqual(before);
  });

  it("draws construction sites and completed shelters only when the Homes layer is enabled", () => {
    const world = createWorld(42, { width: 16, height: 16 });
    world.buildings.push(
      {
        id: "site-1",
        kind: "shelter",
        x: 7,
        y: 8,
        status: "under_construction",
        workDone: 4,
        workRequired: 12,
        builderId: "builder-1"
      },
      {
        id: "home-1",
        kind: "shelter",
        x: 8,
        y: 8,
        status: "complete",
        workDone: 12,
        workRequired: 12,
        builderId: "builder-2"
      }
    );
    const before = structuredClone(world);
    const calls = { fillRect: 0, fill: 0, clips: 0, saves: 0, restores: 0, clipRects: [] as Array<[number, number, number, number]>, fillRects: [] as Array<[number, number, number, number]> };
    const context = {
      canvas: { width: 96, height: 96 },
      save() { calls.saves += 1; },
      restore() { calls.restores += 1; },
      setTransform() {},
      translate() {},
      scale() {},
      clearRect() {},
      fillRect(x: number, y: number, width: number, height: number) { calls.fillRect += 1; calls.fillRects.push([x, y, width, height]); },
      beginPath() {},
      closePath() {},
      rect(x: number, y: number, width: number, height: number) { calls.clipRects.push([x, y, width, height]); },
      clip() { calls.clips += 1; },
      moveTo() {},
      lineTo() {}, bezierCurveTo() {},
      arc() {},
      ellipse() {},
      fill() { calls.fill += 1; },
      stroke() {},
      strokeRect() {},
      fillText() {},
      setLineDash() {}
    } as unknown as CanvasRenderingContext2D;
    const camera = createCamera(world.width, world.height, 12);
    const viewport = { width: 96, height: 96 };
    const renderer = new CanvasWorldRenderer();

    renderer.render(world, camera, context, viewport, {
      terrain: false,
      resources: false,
      agents: false,
      buildings: true,
      stockpile: false
    });
    expect(calls.fillRect + calls.fill).toBeGreaterThan(1);
    expect(calls.clips).toBe(2);
    expect(calls.clipRects).toEqual([[7, 8, 1, 1], [8, 8, 1, 1]]);
    expect(calls.saves).toBe(calls.restores);
    const distantCamera = createCamera(world.width, world.height, 3);
    calls.clips = 0;
    calls.clipRects.length = 0;
    renderer.render(world, distantCamera, context, viewport, {
      terrain: false,
      resources: false,
      agents: false,
      buildings: true,
      stockpile: false
    });
    expect(calls.clips).toBe(2);
    expect(calls.clipRects).toEqual([[7, 8, 1, 1], [8, 8, 1, 1]]);
    expect(calls.saves).toBe(calls.restores);

    calls.fillRect = 0;
    calls.fill = 0;
    renderer.render(world, camera, context, viewport, {
      terrain: false,
      resources: false,
      agents: false,
      buildings: false,
      stockpile: false
    });
    expect(calls.fillRect + calls.fill).toBe(1);
    expect(world).toEqual(before);
  });


  it("draws the communal stockpile only when its layer is enabled and it is visible", () => {
    const world = createWorld(42, { width: 16, height: 16 });
    const before = structuredClone(world);
    const calls = { fillRect: 0, fill: 0 };
    const context = {
      canvas: { width: 96, height: 96 },
      save() {},
      restore() {},
      setTransform() {},
      translate() {},
      scale() {},
      clearRect() {},
      fillRect() { calls.fillRect += 1; },
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {}, bezierCurveTo() {},
      arc() {},
      ellipse() {},
      fill() { calls.fill += 1; },
      stroke() {},
      strokeRect() {},
      fillText() {},
      setLineDash() {}
    } as unknown as CanvasRenderingContext2D;
    const camera = createCamera(world.width, world.height, 6);
    const viewport = { width: 96, height: 96 };
    const renderer = new CanvasWorldRenderer();

    renderer.render(world, camera, context, viewport, {
      terrain: false,
      resources: false,
      buildings: false,
      agents: false,
      stockpile: true
    });
    expect(calls.fillRect + calls.fill).toBeGreaterThan(1);

    calls.fillRect = 0;
    calls.fill = 0;
    renderer.render(world, camera, context, viewport, {
      terrain: false,
      resources: false,
      buildings: false,
      agents: false,
      stockpile: false
    });
    expect(calls.fillRect + calls.fill).toBe(1);

    calls.fillRect = 0;
    calls.fill = 0;
    camera.zoom = 48;
    camera.centerX = 0.5;
    camera.centerY = 0.5;
    renderer.render(world, camera, context, viewport, {
      terrain: false,
      resources: false,
      buildings: false,
      agents: false,
      stockpile: true
    });
    expect(calls.fillRect + calls.fill).toBe(1);
    expect(world).toEqual(before);
  });

  it("draws the selected starting-area marker only when one is provided", () => {
    const world = createWorld(42, { width: 16, height: 16 });
    const calls = { arc: 0 };
    const context = {
      canvas: { width: 96, height: 96 },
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
      lineTo() {}, bezierCurveTo() {},
      arc() { calls.arc += 1; },
      ellipse() {},
      fill() {},
      stroke() {},
      strokeRect() {},
      fillText() {},
      setLineDash() {}
    } as unknown as CanvasRenderingContext2D;
    const camera = createCamera(world.width, world.height, 6);
    const viewport = { width: 96, height: 96 };
    const renderer = new CanvasWorldRenderer();

    renderer.render(world, camera, context, viewport, {
      terrain: false,
      resources: false,
      buildings: false,
      agents: false,
      stockpile: false,
      startingPoint: { x: 8, y: 8 }
    });
    expect(calls.arc).toBeGreaterThan(0);

    calls.arc = 0;
    renderer.render(world, camera, context, viewport, {
      terrain: false,
      resources: false,
      buildings: false,
      agents: false,
      stockpile: false
    });
    expect(calls.arc).toBe(0);
  });


  it("shows remaining resource quantities only when the resource-density layer is enabled", () => {
    const world = createWorld(42, { width: 16, height: 16 });
    world.resources = [{
      id: "visible-food",
      kind: "wild_food",
      x: 8,
      y: 8,
      quantity: 3,
      maxQuantity: 4,
      regrowEveryTicks: 240
    }];
    const calls = { fillRect: 0 };
    const context = {
      canvas: { width: 96, height: 96 },
      save() {}, restore() {}, setTransform() {}, translate() {}, scale() {},
      clearRect() {},
      fillRect() { calls.fillRect += 1; },
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, bezierCurveTo() {}, arc() {},
      ellipse() {}, fill() {}, stroke() {}, strokeRect() {}, fillText() {},
      setLineDash() {}
    } as unknown as CanvasRenderingContext2D;
    const camera = createCamera(world.width, world.height, 6);
    const renderer = new CanvasWorldRenderer();

    renderer.render(world, camera, context, { width: 96, height: 96 }, {
      terrain: false, resources: false, agents: false, buildings: false,
      stockpile: false, resourceDensity: true
    });
    expect(calls.fillRect).toBeGreaterThan(1);

    calls.fillRect = 0;
    renderer.render(world, camera, context, { width: 96, height: 96 }, {
      terrain: false, resources: false, agents: false, buildings: false,
      stockpile: false, resourceDensity: false
    });
    expect(calls.fillRect).toBe(1);
  });

  it("shows the current activity of inhabitants only when the activity layer is enabled", () => {
    const world = createWorld(42, { width: 16, height: 16 });
    world.agents.push({
      id: "worker",
      name: "Kemi",
      ageYears: 24,
      x: 8,
      y: 8,
      traits: { curiosity: 0.5, diligence: 0.5, sociability: 0.5 },
      needs: { hunger: 20, thirst: 20, energy: 100, health: 100 },
      inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
      role: "hauler",
      currentGoal: "gather_wood",
      perceptionRadius: 12,
      alive: true,
      homeId: null,
      buildingId: null
    });
    const calls = { arc: 0 };
    const context = {
      canvas: { width: 96, height: 96 },
      save() {}, restore() {}, setTransform() {}, translate() {}, scale() {},
      clearRect() {}, fillRect() {}, beginPath() {}, closePath() {},
      moveTo() {}, lineTo() {}, bezierCurveTo() {}, arc() { calls.arc += 1; }, ellipse() {},
      fill() {}, stroke() {}, strokeRect() {}, fillText() {}, setLineDash() {}
    } as unknown as CanvasRenderingContext2D;
    const camera = createCamera(world.width, world.height, 6);
    const renderer = new CanvasWorldRenderer();

    renderer.render(world, camera, context, { width: 96, height: 96 }, {
      terrain: false, resources: false, agents: false, buildings: false,
      stockpile: false, activities: true
    });
    expect(calls.arc).toBeGreaterThan(0);

    calls.arc = 0;
    renderer.render(world, camera, context, { width: 96, height: 96 }, {
      terrain: false, resources: false, agents: false, buildings: false,
      stockpile: false, activities: false
    });
    expect(calls.arc).toBe(0);
  });
  it("labels only selected inhabitants at close zoom instead of covering the map", () => {
    const world = createWorld(922, { width: 16, height: 16 });
    const makeWorker = (id: string, x: number) => ({
      id,
      name: id,
      ageYears: 24,
      x,
      y: 8,
      traits: { curiosity: 0.5, diligence: 0.5, sociability: 0.5 },
      needs: { hunger: 20, thirst: 20, energy: 100, health: 100 },
      inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
      role: "hauler" as const,
      currentGoal: "gather_wood" as const,
      perceptionRadius: 12,
      alive: true,
      homeId: null,
      buildingId: null
    });
    world.agents = [makeWorker("worker-a", 7), makeWorker("worker-b", 9)];
    const calls = { fillText: 0 };
    const context = {
      canvas: { width: 160, height: 120 },
      save() {}, restore() {}, setTransform() {}, translate() {}, scale() {},
      clearRect() {}, fillRect() {}, beginPath() {}, closePath() {},
      moveTo() {}, lineTo() {}, bezierCurveTo() {}, arc() {}, ellipse() {},
      fill() {}, stroke() {}, strokeRect() {}, fillText() { calls.fillText += 1; }, setLineDash() {}
    } as unknown as CanvasRenderingContext2D;
    const renderer = new CanvasWorldRenderer();
    const camera = createCamera(world.width, world.height, 12);
    const viewport = { width: 160, height: 120 };
    const layers = {
      terrain: false, resources: false, agents: false, buildings: false,
      stockpile: false, activities: true
    };

    renderer.render(world, camera, context, viewport, layers);
    expect(calls.fillText).toBe(0);

    renderer.render(world, camera, context, viewport, {
      ...layers,
      selectedAgentIds: ["worker-a"]
    });
    expect(calls.fillText).toBe(1);
  });

  it("marks actual stored food and fish at the communal stockpile", () => {
    const world = createWorld(42, { width: 16, height: 16 });
    world.stockpile.inventory.food = 5;
    world.stockpile.inventory.fish = 3;
    const calls = { fillRect: 0 };
    const context = {
      canvas: { width: 96, height: 96 },
      save() {}, restore() {}, setTransform() {}, translate() {}, scale() {},
      clearRect() {}, fillRect() { calls.fillRect += 1; },
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, bezierCurveTo() {}, arc() {}, ellipse() {},
      fill() {}, stroke() {}, strokeRect() {}, fillText() {}, setLineDash() {}
    } as unknown as CanvasRenderingContext2D;
    const camera = createCamera(world.width, world.height, 6);
    const renderer = new CanvasWorldRenderer();
    const viewport = { width: 96, height: 96 };
    const layers = { terrain: false, resources: false, agents: false, buildings: false, stockpile: true };

    renderer.render(world, camera, context, viewport, layers);
    const withMeals = calls.fillRect;

    world.stockpile.inventory.food = 0;
    world.stockpile.inventory.fish = 0;
    calls.fillRect = 0;
    renderer.render(world, camera, context, viewport, layers);

    expect(withMeals).toBeGreaterThan(calls.fillRect);
  });

  it("draws shoreline edges and deterministic terrain detail at close map zoom", () => {
    const world = createWorld(42, { width: 16, height: 16 });
    for (const row of world.tiles) {
      for (const tile of row) {
        tile.terrain = "grassland";
        tile.waterKind = "none";
        tile.walkable = true;
        tile.moisture = 0.5;
        tile.elevation = 0.45;
      }
    }
    world.tiles[8]![8] = {
      terrain: "water",
      elevation: 0.2,
      moisture: 0.8,
      waterKind: "freshwater",
      walkable: false
    };
    const calls = { stroke: 0, moveTo: 0 };
    const context = {
      canvas: { width: 96, height: 96 },
      globalAlpha: 1,
      save() {}, restore() {}, setTransform() {}, translate() {}, scale() {},
      clearRect() {}, fillRect() {}, beginPath() {}, closePath() {},
      moveTo() { calls.moveTo += 1; }, lineTo() {}, bezierCurveTo() {}, arc() {}, ellipse() {},
      fill() {}, stroke() { calls.stroke += 1; }, strokeRect() {},
      fillText() {}, setLineDash() {}
    } as unknown as CanvasRenderingContext2D;
    const camera = createCamera(world.width, world.height, 12);
    const renderer = new CanvasWorldRenderer();

    renderer.render(world, camera, context, { width: 96, height: 96 }, {
      terrain: true,
      resources: false,
      buildings: false,
      stockpile: false,
      agents: false
    });

    expect(calls.stroke).toBeGreaterThanOrEqual(4);
    expect(calls.moveTo).toBeGreaterThanOrEqual(4);
  });


  it("reserves the villager selection halo for the selected person", () => {
    const renderVillager = (selected: boolean): string[] => {
      const world = createWorld(42, { width: 16, height: 16 });
      world.agents = [{
        id: "villager-selection-test",
        name: "Kemi",
        ageYears: 24,
        x: 8,
        y: 8,
        traits: { curiosity: 0.5, diligence: 0.5, sociability: 0.5 },
        needs: { hunger: 20, thirst: 20, energy: 100, health: 100 },
        inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
        role: "generalist",
        currentGoal: "wait",
        perceptionRadius: 12,
        alive: true,
        homeId: null,
        buildingId: null
      }];
      const strokes: string[] = [];
      let currentStroke = "";
      const context = {
        canvas: { width: 96, height: 96 },
        set strokeStyle(value: string) { currentStroke = value; },
        save() {}, restore() {}, setTransform() {}, translate() {}, rotate() {}, scale() {},
        clearRect() {}, fillRect() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, bezierCurveTo() {},
        arc() {}, ellipse() {}, fill() {}, stroke() { strokes.push(currentStroke); },
        strokeRect() {}, fillText() {}, setLineDash() {}
      } as unknown as CanvasRenderingContext2D;
      const camera = createCamera(world.width, world.height, 8);
      new CanvasWorldRenderer().render(world, camera, context, { width: 96, height: 96 }, {
        terrain: false, resources: false, buildings: false, stockpile: false, agents: true,
        selectedAgentId: selected ? "villager-selection-test" : null
      });
      return strokes;
    };

    expect(renderVillager(false)).not.toContain("#f0d99f");
    expect(renderVillager(true)).toContain("#f0d99f");
  });

});

  
  it("keeps close-zoom person drawing independent of occupation", () => {
    const renderRole = (role: import("../../src/core/types").AgentRole): number => {
      const world = createWorld(42, { width: 16, height: 16 });
      world.agents = [{
        id: "worker", name: "Kemi", ageYears: 24, x: 8, y: 8,
        traits: { curiosity: 0.5, diligence: 0.5, sociability: 0.5 },
        needs: { hunger: 20, thirst: 20, energy: 100, health: 100 },
        inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
        role, currentGoal: "wait", perceptionRadius: 12,
        alive: true, homeId: null, buildingId: null
      }];
      const calls = { stroke: 0, strokeRect: 0, arc: 0, fillRect: 0 };
      const context = {
        canvas: { width: 96, height: 96 },
        save() {}, restore() {}, setTransform() {}, translate() {}, rotate() {}, scale() {},
        clearRect() {}, fillRect() { calls.fillRect += 1; }, beginPath() {}, closePath() {},
        moveTo() {}, lineTo() {}, bezierCurveTo() {}, arc() { calls.arc += 1; }, ellipse() {}, fill() {},
        stroke() { calls.stroke += 1; },
        strokeRect() { calls.strokeRect += 1; }, fillText() {}, setLineDash() {}
      } as unknown as CanvasRenderingContext2D;
      const camera = createCamera(world.width, world.height, 14);
      new CanvasWorldRenderer().render(world, camera, context, { width: 96, height: 96 }, {
        terrain: false, resources: false, buildings: false, stockpile: false, agents: true
      });
      return calls.stroke + calls.strokeRect + calls.arc + calls.fillRect;
    };

    const generalistCalls = renderRole("generalist");
    for (const role of ["forager", "fisher", "farmer", "hauler", "builder"] as const) {
      expect(renderRole(role), role + " must not add tools or headwear").toBe(generalistCalls);
    }
  });

  it("uses a high-contrast solid next step, dashed planned route and dotted travel history", () => {
    const world = createWorld(42, { width: 16, height: 16 });
    world.agents = [{
      id: "route-worker",
      name: "Kemi",
      ageYears: 24,
      x: 8,
      y: 9,
      traits: { curiosity: 0.5, diligence: 0.5, sociability: 0.5 },
      needs: { hunger: 20, thirst: 20, energy: 100, health: 100 },
      inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
      role: "hauler",
      currentGoal: "gather_wood",
      perceptionRadius: 12,
      alive: true,
      homeId: null,
      buildingId: null,
      destination: { x: 11, y: 9 },
      plannedPath: [{ x: 9, y: 9 }, { x: 10, y: 9 }, { x: 11, y: 9 }]
    }];
    const motion = new AgentMotionAnimator(100);
    motion.enqueue("route-worker", { x: 7, y: 8 }, { x: 8, y: 8 }, 100);
    motion.advance(100);
    motion.enqueue("route-worker", { x: 8, y: 8 }, { x: 8, y: 9 }, 100);
    motion.advance(25);

    const dashPatterns: number[][] = [];
    const strokeStyles: Array<{ pattern: number[]; colour: string; points: Array<[number, number]> }> = [];
    let activePoints: Array<[number, number]> = [];
    let activeStrokeStyle = "";
    let activeDashPattern: number[] = [];
    const context = {
      canvas: { width: 96, height: 96 },
      globalAlpha: 1,
      set strokeStyle(value: string) { activeStrokeStyle = value; },
      save() {}, restore() {}, setTransform() {}, translate() {}, scale() {},
      clearRect() {}, fillRect() {}, beginPath() { activePoints = []; }, closePath() {},
      moveTo(x: number, y: number) { activePoints.push([x, y]); },
      lineTo(x: number, y: number) { activePoints.push([x, y]); }, arc() {}, ellipse() {}, fill() {},
      stroke() { strokeStyles.push({ pattern: [...activeDashPattern], colour: activeStrokeStyle, points: activePoints.map((point) => [...point] as [number, number]) }); },
      strokeRect() {}, fillText() {},
      setLineDash(pattern: number[]) {
        activeDashPattern = [...pattern];
        dashPatterns.push([...pattern]);
      }
    } as unknown as CanvasRenderingContext2D;
    const camera = createCamera(world.width, world.height, 6);
    const renderer = new CanvasWorldRenderer();

    renderer.render(world, camera, context, { width: 96, height: 96 }, {
      terrain: false, resources: false, buildings: false, stockpile: false,
      agents: false, selectedAgentId: "route-worker", motion,
      showRoutes: true, showTrails: true
    });

    expect(dashPatterns).toContainEqual([]);
    expect(dashPatterns).toContainEqual([0.28, 0.18]);
    expect(dashPatterns).toContainEqual([0.08, 0.24]);
    const routeColours = strokeStyles
      .filter((stroke) => [[], [0.28, 0.18], [0.08, 0.24]].some((pattern) =>
        JSON.stringify(pattern) === JSON.stringify(stroke.pattern)
      ))
      .map((stroke) => stroke.colour);
    expect(new Set(routeColours)).toEqual(new Set(["#91b879", "#17231c", "#f3e7c1"]));
    const solidStep = strokeStyles.find((stroke) => stroke.colour === "#f3e7c1" && stroke.pattern.length === 0);
    expect(solidStep?.points).toContainEqual([9.5, 9.5]);
    expect(solidStep?.points).not.toContainEqual([11.5, 9.5]);
  });

  it("renders the same minimal person silhouette for every occupation without a circular base", () => {
    const renderRole = (
      role: import("../../src/core/types").AgentRole
    ): { drawCalls: number; baseEllipse: boolean } => {
      const world = createWorld(42, { width: 16, height: 16 });
      world.agents = [{
        id: "worker", name: "Kemi", ageYears: 24, x: 8, y: 8,
        traits: { curiosity: 0.5, diligence: 0.5, sociability: 0.5 },
        needs: { hunger: 20, thirst: 20, energy: 100, health: 100 },
        inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
        role, currentGoal: "wait", perceptionRadius: 12,
        alive: true, homeId: null, buildingId: null
      }];
      const calls = { stroke: 0, strokeRect: 0, ellipse: 0, fillRect: 0, baseEllipse: false };
      const context = {
        canvas: { width: 96, height: 96 },
        save() {}, restore() {}, setTransform() {}, translate() {}, rotate() {}, scale() {},
        clearRect() {}, fillRect() { calls.fillRect += 1; }, beginPath() {}, closePath() {},
        moveTo() {}, lineTo() {}, bezierCurveTo() {}, arc() {},
        ellipse(x: number, y: number, rx: number, ry: number) {
          calls.ellipse += 1;
          if (x === 0.025 && y === 0.3 && rx === 0.27 && ry === 0.105) calls.baseEllipse = true;
        },
        fill() {}, stroke() { calls.stroke += 1; },
        strokeRect() { calls.strokeRect += 1; }, fillText() {}, setLineDash() {}
      } as unknown as CanvasRenderingContext2D;
      const camera = createCamera(world.width, world.height, 8);
      new CanvasWorldRenderer().render(world, camera, context, { width: 96, height: 96 }, {
        terrain: false, resources: false, buildings: false, stockpile: false, agents: true
      });
      return { drawCalls: calls.stroke + calls.strokeRect + calls.ellipse + calls.fillRect, baseEllipse: calls.baseEllipse };
    };

    const baseline = renderRole("generalist");
    expect(baseline.baseEllipse).toBe(false);
    for (const role of ["forager", "fisher", "farmer", "hauler", "builder"] as const) {
      const rendered = renderRole(role);
      expect(rendered.drawCalls, role + " should not add a role-specific graphic").toBe(baseline.drawCalls);
      expect(rendered.baseEllipse).toBe(false);
    }
  });


describe("shelter facade geometry", () => {
  function renderBuilding(id: string, progress = 1, zoom = 12) {
    const world = createWorld(871, { width: 16, height: 16 });
    const complete = progress >= 1;
    world.buildings.push({
      id,
      kind: "shelter",
      x: 8,
      y: 8,
      status: complete ? "complete" : "under_construction",
      workDone: progress * 12,
      workRequired: 12,
      builderId: "builder"
    });
    const calls = {
      fillRects: [] as Array<{ style: string; x: number; y: number; width: number; height: number }>,
      filledPaths: [] as Array<{ style: string; minY: number; maxY: number }>,
      saves: 0,
      restores: 0,
      clips: 0
    };
    let fillStyle = "";
    let pathY: number[] = [];
    const context = {
      canvas: { width: 96, height: 96 },
      get fillStyle() { return fillStyle; },
      set fillStyle(value: string) { fillStyle = value; },
      save() { calls.saves += 1; },
      restore() { calls.restores += 1; },
      setTransform() {}, translate() {}, scale() {}, clearRect() {},
      fillRect(x: number, y: number, width: number, height: number) {
        calls.fillRects.push({ style: fillStyle, x, y, width, height });
      },
      beginPath() { pathY = []; },
      closePath() {},
      rect(_x: number, y: number, _width: number, height: number) {
        pathY.push(y, y + height);
      },
      clip() { calls.clips += 1; },
      moveTo(_x: number, y: number) { pathY.push(y); },
      lineTo(_x: number, y: number) { pathY.push(y); },
      bezierCurveTo(_x1: number, y1: number, _x2: number, y2: number, _x: number, y: number) {
        pathY.push(y1, y2, y);
      },
      arc(_x: number, y: number, _radius: number, start: number, end: number) {
        for (let i = 0; i <= 24; i += 1) {
          const angle = start + (end - start) * i / 24;
          pathY.push(y + Math.sin(angle) * _radius);
        }
      },
      ellipse(_x: number, y: number, _radiusX: number, radiusY: number, rotation: number, start: number, end: number) {
        for (let i = 0; i <= 24; i += 1) {
          const angle = start + (end - start) * i / 24;
          pathY.push(y + Math.sin(angle) * radiusY * Math.cos(rotation));
        }
      },
      fill() {
        if (pathY.length > 0) {
          calls.filledPaths.push({
            style: fillStyle,
            minY: Math.min(...pathY),
            maxY: Math.max(...pathY)
          });
        }
      },
      stroke() {}, strokeRect() {}, fillText() {}, setLineDash() {}
    } as unknown as CanvasRenderingContext2D;
    new CanvasWorldRenderer().render(
      world,
      createCamera(world.width, world.height, zoom),
      context,
      { width: 96, height: 96 },
      { terrain: false, resources: false, agents: false, buildings: true, stockpile: false }
    );
    return { calls, appearance: getBuildingAppearance(id) };
  }

  it.each(["cottage", "longhouse", "roundhouse"] as const)(
    "separates the %s roof from its visible front facade",
    style => {
      const id = Array.from({ length: 1000 }, (_, index) => "facade-" + style + "-" + index)
        .find(candidate => getBuildingAppearance(candidate).style === style);
      if (!id) throw new Error("Could not find deterministic " + style + " appearance");
      const { calls, appearance } = renderBuilding(id);
      const roofStyles = new Set([appearance.roof, appearance.roofLight, appearance.roofShadow]);
      const roofShapes = calls.filledPaths.filter(path => roofStyles.has(path.style));
      expect(roofShapes.length).toBeGreaterThan(0);
      expect(Math.max(...roofShapes.map(path => path.maxY - 8))).toBeLessThanOrEqual(0.54);

      const door = calls.fillRects.find(rect => rect.style === appearance.door);
      const outerDoor = calls.fillRects.find(rect => rect.style === appearance.timber && rect.width === 0.17);
      const windows = calls.fillRects.filter(rect =>
        rect.style === "#48534a" || rect.style === "#b9c5ab"
      );
      expect(door).toBeDefined();
      expect(outerDoor).toBeDefined();
      expect(door!.y - 8).toBeGreaterThan(0.58);
      expect(outerDoor!.y - 8).toBeGreaterThan(0.56);
      expect(windows.length).toBeGreaterThan(0);
      expect(Math.min(...windows.map(rect => rect.y - 8))).toBeGreaterThan(0.56);
      expect(calls.saves).toBe(calls.restores);
      expect(calls.clips).toBe(1);
    }
  );

  it("keeps incomplete shelters as progressive frames without completed doors or windows", () => {
    const id = "unfinished-facade-cottage";
    const appearance = getBuildingAppearance(id);
    for (const progress of [0.15, 0.45, 0.8]) {
      const { calls } = renderBuilding(id, progress);
      expect(calls.fillRects.some(rect => rect.style === appearance.door)).toBe(false);
      expect(calls.fillRects.some(rect => rect.style === "#48534a")).toBe(false);
      expect(calls.clips).toBe(1);
      expect(calls.saves).toBe(calls.restores);
      if (progress > 0.3) {
        expect(
          calls.fillRects.some(rect => rect.style === appearance.wallShadow) ||
          calls.filledPaths.some(path => path.style === appearance.wallShadow)
        ).toBe(true);
      }
      if (progress > 0.6) {
        expect(calls.filledPaths.some(path => path.style === appearance.roof)).toBe(true);
      }
    }
  });

  it("shows a separate roof and wall silhouette at far zoom", () => {
    const id = "far-zoom-facade-cottage";
    const { calls, appearance } = renderBuilding(id, 1, 3);
    expect(calls.fillRects.some(rect => rect.style === appearance.wall)).toBe(true);
    expect(calls.filledPaths.some(path => path.style === appearance.roof)).toBe(true);
    expect(calls.clips).toBe(1);
    expect(calls.saves).toBe(calls.restores);
  });
});
