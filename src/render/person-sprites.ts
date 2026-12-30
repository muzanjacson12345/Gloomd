import type { GridPoint } from "../core/types";

export type OrganismShape = "round" | "oval" | "drop";

export interface PersonSpriteState {
  selected: boolean;
  moving: boolean;
  walkPhase: number;
  facing: GridPoint;
  cargoColour: string | null;
  bodyScale: number;
  bodyColour: string;
  accentColour: string;
  shape: OrganismShape;
  zoom: number;
}

function traceOrganism(context: CanvasRenderingContext2D, shape: OrganismShape): void {
  context.beginPath();

  if (shape === "oval") {
    context.moveTo(-0.02, -0.23);
    context.bezierCurveTo(-0.19, -0.26, -0.32, -0.13, -0.3, 0.025);
    context.bezierCurveTo(-0.28, 0.19, -0.13, 0.25, 0.05, 0.235);
    context.bezierCurveTo(0.22, 0.22, 0.32, 0.095, 0.28, -0.065);
    context.bezierCurveTo(0.245, -0.205, 0.13, -0.25, -0.02, -0.23);
  } else if (shape === "drop") {
    context.moveTo(-0.025, -0.285);
    context.bezierCurveTo(-0.105, -0.205, -0.275, -0.105, -0.27, 0.045);
    context.bezierCurveTo(-0.265, 0.205, -0.12, 0.265, 0.035, 0.255);
    context.bezierCurveTo(0.19, 0.25, 0.285, 0.135, 0.265, -0.005);
    context.bezierCurveTo(0.245, -0.145, 0.075, -0.235, -0.025, -0.285);
  } else {
    context.moveTo(-0.055, -0.255);
    context.bezierCurveTo(-0.205, -0.285, -0.29, -0.16, -0.265, -0.015);
    context.bezierCurveTo(-0.29, 0.145, -0.165, 0.255, -0.015, 0.245);
    context.bezierCurveTo(0.145, 0.27, 0.285, 0.155, 0.265, -0.015);
    context.bezierCurveTo(0.25, -0.175, 0.105, -0.275, -0.055, -0.255);
  }

  context.closePath();
}

/**
 * Draws a compact, non-human organism token.
 * Its rounded, slightly irregular silhouette is the complete inhabitant; role,
 * condition and identity details remain in the observer UI.
 */
export function drawPersonSprite(
  context: CanvasRenderingContext2D,
  position: GridPoint,
  state: PersonSpriteState
): void {
  const facing = state.facing;
  const angle = Math.atan2(facing.x, -facing.y);
  const ageScale = Number.isFinite(state.bodyScale)
    ? Math.max(0.56, Math.min(1, state.bodyScale))
    : 1;
  const movementPulse = state.moving ? Math.sin(state.walkPhase * Math.PI * 2) * 0.035 : 0;

  context.save();
  context.translate(position.x + 0.5, position.y + 0.5);
  context.rotate(angle);
  context.scale(ageScale * (1 + movementPulse), ageScale * (1 - movementPulse));

  if (state.selected) {
    context.strokeStyle = "#f0d99f";
    context.lineWidth = 0.045;
    context.setLineDash([0.1, 0.07]);
    context.beginPath();
    context.moveTo(-0.36, -0.18);
    context.lineTo(-0.36, -0.38);
    context.lineTo(-0.16, -0.38);
    context.moveTo(0.16, -0.38);
    context.lineTo(0.36, -0.38);
    context.lineTo(0.36, -0.18);
    context.moveTo(0.36, 0.18);
    context.lineTo(0.36, 0.38);
    context.lineTo(0.16, 0.38);
    context.moveTo(-0.16, 0.38);
    context.lineTo(-0.36, 0.38);
    context.lineTo(-0.36, 0.18);
    context.stroke();
    context.setLineDash([]);
  }

  // A carried item is a tiny trailing fleck, not a backpack attached to a body.
  if (state.cargoColour) {
    context.fillStyle = state.cargoColour;
    context.beginPath();
    context.moveTo(-0.04, 0.28);
    context.lineTo(0.005, 0.35);
    context.lineTo(0.055, 0.28);
    context.lineTo(0.01, 0.245);
    context.closePath();
    context.fill();
  }

  context.fillStyle = state.bodyColour;
  context.strokeStyle = state.accentColour;
  context.lineWidth = 0.04;
  context.lineJoin = "round";
  traceOrganism(context, state.shape);
  context.fill();
  context.stroke();

  // Keep the eyes proportionate at settlement zoom, but large enough to read
  // when a singleton is still rendered at the far-zoom level.
  const eyeRadius = Number.isFinite(state.zoom) && state.zoom < 5
    ? Math.min(0.12, Math.max(0.045, 0.24 / Math.max(1, state.zoom)))
    : 0.045;
  const eyeHeight = eyeRadius === 0.045 ? 0.052 : eyeRadius * (0.052 / 0.045);
  const pupilRadiusX = eyeRadius === 0.045 ? 0.019 : eyeRadius * (0.019 / 0.045);
  const pupilRadiusY = eyeRadius === 0.045 ? 0.026 : eyeRadius * (0.026 / 0.045);
  const pupilOffsetY = eyeRadius === 0.045 ? 0.018 : eyeRadius * 0.4;
  const eyeOffset = eyeRadius * 1.6;
  const eyeY = -0.13;

  // The paired eyes sit at the front of the organism. The existing facing
  // rotation turns them with the body, so the gaze direction stays readable.
  context.fillStyle = "#f0e7d0";
  context.beginPath();
  context.ellipse(-eyeOffset, eyeY, eyeRadius, eyeHeight, 0, 0, Math.PI * 2);
  context.ellipse(eyeOffset, eyeY, eyeRadius, eyeHeight, 0, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = "#25352d";
  context.beginPath();
  context.ellipse(-eyeOffset, eyeY - pupilOffsetY, pupilRadiusX, pupilRadiusY, 0, 0, Math.PI * 2);
  context.ellipse(eyeOffset, eyeY - pupilOffsetY, pupilRadiusX, pupilRadiusY, 0, 0, Math.PI * 2);
  context.fill();

  context.restore();
}
