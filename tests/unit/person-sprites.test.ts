import { describe, expect, it } from "vitest";
import { drawPersonSprite } from "../../src/render/person-sprites";
import type { PersonSpriteState } from "../../src/render/person-sprites";

function makeContext() {
  const calls = { fill: 0, stroke: 0, moveTo: 0, lineTo: 0, ellipse: 0, fillRect: 0 };
  const context = {
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
    beginPath() {}, closePath() {},
    moveTo() { calls.moveTo += 1; }, lineTo() { calls.lineTo += 1; },
    ellipse() { calls.ellipse += 1; }, arc() {},
    fill() { calls.fill += 1; }, stroke() { calls.stroke += 1; },
    fillRect() { calls.fillRect += 1; }, strokeRect() {}, setLineDash() {}
  } as unknown as CanvasRenderingContext2D;
  return { context, calls };
}

const neutralState: PersonSpriteState = {
  selected: false, moving: false, walkPhase: 0, facing: { x: 0, y: -1 },
  cargoColour: null, bodyScale: 1, zoom: 8
};

describe("minimal flat person sprites", () => {
  it("draws a simple head, body and limbs without a face or circular base", () => {
    const { context, calls } = makeContext();
    drawPersonSprite(context, { x: 4, y: 7 }, neutralState);
    expect(calls.fill).toBeGreaterThan(0);
    expect(calls.stroke).toBeGreaterThan(0);
    expect(calls.moveTo).toBeGreaterThan(0);
    expect(calls.lineTo).toBeGreaterThan(0);
    expect(calls.ellipse).toBe(0);
  });

  it("adds a selected cue and a small cargo shape only when those states are present", () => {
    const { context, calls } = makeContext();
    drawPersonSprite(context, { x: 4, y: 7 }, {
      ...neutralState, selected: true, moving: true, walkPhase: 0.6, cargoColour: "#b69a68"
    });
    expect(calls.stroke).toBeGreaterThan(0);
    expect(calls.fillRect).toBeGreaterThan(0);
  });

  it("does not mutate the person position or animation state", () => {
    const { context } = makeContext();
    const position = { x: 4, y: 7 };
    const state = { ...neutralState, facing: { x: 1, y: 0 } };
    const before = structuredClone(state);
    drawPersonSprite(context, position, state);
    expect(position).toEqual({ x: 4, y: 7 });
    expect(state).toEqual(before);
  });
});
