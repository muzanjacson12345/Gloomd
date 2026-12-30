import { describe, expect, it } from "vitest";
import { attachMapInput, findAgentAtWorldPoint } from "../../src/ui/map-input";
import { createCamera } from "../../src/render/camera";
import type { Agent } from "../../src/core/types";

function agent(id: string, x: number, y: number): Agent {
  return {
    id,
    name: id,
    ageYears: 24,
    x,
    y,
    traits: { curiosity: 0.5, diligence: 0.5, sociability: 0.5 },
    needs: { hunger: 20, thirst: 20, energy: 100, health: 100 },
    inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
    homeId: null,
    buildingId: null,
    role: "forager",
    currentGoal: "explore",
    perceptionRadius: 12,
    alive: true
  };
}

describe("map agent picking", () => {
  it("selects the nearest living agent inside the pick radius", () => {
    const agents = [
      agent("far", 10, 10),
      agent("nearest", 5.2, 5.1),
      agent("next", 5.7, 5.2),
      agent("dead", 5, 5)
    ];
    agents[3]!.alive = false;

    expect(findAgentAtWorldPoint(agents, { x: 5, y: 5 }, 1)?.id).toBe("nearest");
  });

  it("returns no agent when every living agent is outside the pick radius", () => {
    const agents = [agent("distant", 10, 10)];

    expect(findAgentAtWorldPoint(agents, { x: 5, y: 5 }, 0.5)).toBeNull();
  });
});


function makeFakeCanvas() {
  const listeners = new Map<string, EventListener>();
  const captured = new Set<number>();
  const canvas = {
    getBoundingClientRect: () => ({
      left: 100, top: 50, right: 500, bottom: 350, width: 400, height: 300,
      x: 100, y: 50, toJSON() {}
    }),
    addEventListener(type: string, listener: EventListener) { listeners.set(type, listener); },
    removeEventListener(type: string) { listeners.delete(type); },
    setPointerCapture(id: number) { captured.add(id); },
    hasPointerCapture(id: number) { return captured.has(id); },
    releasePointerCapture(id: number) { captured.delete(id); },
    classList: {
      toggle() {},
      add() {},
      remove() {}
    }
  } as unknown as HTMLCanvasElement;
  return {
    canvas,
    dispatch(type: string, event: object) {
      listeners.get(type)?.(event as Event);
    },
    listenerCount: () => listeners.size
  };
}

describe("map hover pointer input", () => {
  it("emits canvas-local CSS pixel coordinates when no pointer is captured", () => {
    const fake = makeFakeCanvas();
    const points: Array<{ x: number; y: number } | null> = [];
    const camera = createCamera(24, 24, 10);
    attachMapInput(fake.canvas, camera, () => ({ width: 400, height: 300 }), {
      onSelect() {},
      onChange() {},
      onHover(point) { points.push(point); }
    });

    fake.dispatch("pointermove", { pointerId: 3, clientX: 124, clientY: 88 });

    expect(points).toEqual([{ x: 24, y: 38 }]);
  });

  it("clears hover immediately when a pan or rectangle selection begins", () => {
    const fake = makeFakeCanvas();
    const points: Array<{ x: number; y: number } | null> = [];
    attachMapInput(fake.canvas, createCamera(24, 24), () => ({ width: 400, height: 300 }), {
      onSelect() {},
      onChange() {},
      isSelectionMode: () => false,
      onHover(point) { points.push(point); }
    });
    fake.dispatch("pointermove", { pointerId: 1, clientX: 120, clientY: 80 });
    fake.dispatch("pointerdown", { button: 0, pointerId: 1, clientX: 120, clientY: 80 });

    expect(points).toEqual([{ x: 20, y: 30 }, null]);
  });

  it("does not emit hover during an active drag and clears on pointer cancel", () => {
    const fake = makeFakeCanvas();
    const points: Array<{ x: number; y: number } | null> = [];
    attachMapInput(fake.canvas, createCamera(24, 24), () => ({ width: 400, height: 300 }), {
      onSelect() {},
      onChange() {},
      onHover(point) { points.push(point); }
    });
    fake.dispatch("pointerdown", { button: 0, pointerId: 7, clientX: 120, clientY: 80 });
    fake.dispatch("pointermove", { pointerId: 7, clientX: 140, clientY: 90 });
    fake.dispatch("pointercancel", { pointerId: 7 });

    expect(points).toEqual([null, null]);
  });

  it("clears hover when the pointer leaves and when input detaches", () => {
    const fake = makeFakeCanvas();
    const points: Array<{ x: number; y: number } | null> = [];
    const detach = attachMapInput(fake.canvas, createCamera(24, 24), () => ({ width: 400, height: 300 }), {
      onSelect() {},
      onChange() {},
      onHover(point) { points.push(point); }
    });
    fake.dispatch("pointermove", { pointerId: 2, clientX: 140, clientY: 90 });
    fake.dispatch("pointerleave", { pointerId: 2 });
    detach();

    expect(points).toEqual([{ x: 40, y: 40 }, null, null]);
    expect(fake.listenerCount()).toBe(0);
  });
});
