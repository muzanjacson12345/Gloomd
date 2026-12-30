import { describe, expect, it } from "vitest";
import { drawPersonSprite } from "../../src/render/person-sprites";
import type { PersonSpriteState } from "../../src/render/person-sprites";

function makeContext() {
  const calls = {
    fill: 0,
    stroke: 0,
    moveTo: 0,
    lineTo: 0,
    bezierCurveTo: 0,
    arc: 0,
    ellipse: 0,
    fillRect: 0,
    scales: [] as Array<[number, number]>,
    moves: [] as Array<[number, number]>,
    curves: [] as number[][],
    ellipses: [] as Array<[number, number, number, number]>,
    rotations: [] as number[]
  };
  const context = {
    save() {}, restore() {}, translate() {}, rotate(angle: number) { calls.rotations.push(angle); },
    scale(x: number, y: number) { calls.scales.push([x, y]); },
    beginPath() {}, closePath() {},
    moveTo(x: number, y: number) { calls.moveTo += 1; calls.moves.push([x, y]); },
    lineTo() { calls.lineTo += 1; },
    bezierCurveTo(...points: number[]) { calls.bezierCurveTo += 1; calls.curves.push(points); },
    arc() { calls.arc += 1; },
    ellipse(x: number, y: number, radiusX: number, radiusY: number) { calls.ellipse += 1; calls.ellipses.push([x, y, radiusX, radiusY]); },
    fill() { calls.fill += 1; },
    stroke() { calls.stroke += 1; },
    fillRect() { calls.fillRect += 1; },
    setLineDash() {}
  } as unknown as CanvasRenderingContext2D;
  return { context, calls };
}

const neutralState: PersonSpriteState = {
  selected: false,
  moving: false,
  walkPhase: 0,
  facing: { x: 0, y: -1 },
  cargoColour: null,
  bodyScale: 1,
  bodyColour: "#71876a",
  accentColour: "#d5c7a0",
  shape: "round",
  zoom: 8
};

describe("minimal organic inhabitant tokens", () => {
  it("draws one soft asymmetrical organism rather than a human body or circular base", () => {
    const { context, calls } = makeContext();
    drawPersonSprite(context, { x: 4, y: 7 }, neutralState);

    expect(calls.bezierCurveTo).toBeGreaterThanOrEqual(4);
    expect(calls.fill).toBe(3);
    expect(calls.stroke).toBe(1);
    expect(calls.lineTo).toBe(0);
    expect(calls.arc).toBe(0);
    expect(calls.ellipse).toBe(4);
    expect(calls.fillRect).toBe(0);
  });

  it("places two small eyes on the forward side and rotates them with the facing direction", () => {
    const facingUp = makeContext();
    const facingRight = makeContext();

    drawPersonSprite(facingUp.context, { x: 4, y: 7 }, neutralState);
    drawPersonSprite(facingRight.context, { x: 4, y: 7 }, {
      ...neutralState,
      facing: { x: 1, y: 0 }
    });

    expect(facingUp.calls.ellipse).toBe(4);
    expect(facingUp.calls.ellipses.slice(0, 2)).toEqual([
      [-0.072, -0.13, 0.045, 0.052],
      [0.072, -0.13, 0.045, 0.052]
    ]);
    expect(facingUp.calls.rotations[0]).toBeCloseTo(0);
    expect(facingRight.calls.rotations[0]).toBeCloseTo(Math.PI / 2);
  });

  it("keeps forward-facing eye marks readable when an isolated token is drawn at far zoom", () => {
    const { context, calls } = makeContext();
    drawPersonSprite(context, { x: 4, y: 7 }, { ...neutralState, zoom: 3 });

    const eyeRadii = calls.ellipses.slice(0, 2).map((ellipse) => ellipse[2]);
    expect(eyeRadii).toHaveLength(2);
    expect((eyeRadii[0] ?? 0) * 3).toBeGreaterThanOrEqual(0.24);
    expect(eyeRadii[1]).toBe(eyeRadii[0]);
  });

  it("uses three visibly different stable organism outlines", () => {
    const silhouettes = (["round", "oval", "drop"] as const).map((shape) => {
      const { context, calls } = makeContext();
      drawPersonSprite(context, { x: 4, y: 7 }, { ...neutralState, shape });
      expect(calls.bezierCurveTo).toBeGreaterThanOrEqual(4);
      return JSON.stringify(calls.curves);
    });
    expect(new Set(silhouettes).size).toBe(3);
  });

  it("keeps selection visible with four restrained corner brackets, not a base ring", () => {
    const { context, calls } = makeContext();
    drawPersonSprite(context, { x: 4, y: 7 }, { ...neutralState, selected: true });

    expect(calls.lineTo).toBeGreaterThanOrEqual(8);
    expect(calls.arc).toBe(0);
    expect(calls.ellipse).toBe(4);
  });

  it("shows carried material as one tiny trailing marker rather than a backpack", () => {
    const { context, calls } = makeContext();
    drawPersonSprite(context, { x: 4, y: 7 }, {
      ...neutralState,
      cargoColour: "#c98267"
    });

    expect(calls.fill).toBe(4);
    expect(calls.moves[0]).toEqual([-0.04, 0.28]);
    expect(calls.fillRect).toBe(0);
    expect(calls.arc).toBe(0);
  });

  it("uses only a gentle squash while moving and keeps age scale separate", () => {
    const stationary = makeContext();
    const moving = makeContext();
    drawPersonSprite(stationary.context, { x: 4, y: 7 }, neutralState);
    drawPersonSprite(moving.context, { x: 4, y: 7 }, {
      ...neutralState,
      moving: true,
      walkPhase: 0.8,
      bodyScale: 0.76
    });

    expect(moving.calls.scales[0]).not.toEqual(stationary.calls.scales[0]);
    expect(moving.calls.lineTo).toBe(0);
  });

  it("does not mutate the inhabitant position or animation state", () => {
    const { context } = makeContext();
    const position = { x: 4, y: 7 };
    const state = { ...neutralState, facing: { x: 1, y: 0 } };
    const before = structuredClone(state);

    drawPersonSprite(context, position, state);

    expect(position).toEqual({ x: 4, y: 7 });
    expect(state).toEqual(before);
  });
});
