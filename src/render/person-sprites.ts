import type { GridPoint } from "../core/types";

export interface PersonSpriteState {
  selected: boolean;
  moving: boolean;
  walkPhase: number;
  facing: GridPoint;
  cargoColour: string | null;
  bodyScale: number;
  bodyColour?: string;
  headColour?: string;
  zoom: number;
}

/**
 * A deliberately quiet, flat villager token.
 * Occupation is communicated by the People drawer, not clothing, badges or props.
 */
export function drawPersonSprite(
  context: CanvasRenderingContext2D,
  position: GridPoint,
  state: PersonSpriteState
): void {
  const bob = state.moving ? Math.abs(state.walkPhase) * 0.035 : 0;
  const legSwing = state.moving ? state.walkPhase * 0.085 : 0;
  const facing = state.facing;
  const angle = Math.atan2(facing.x, -facing.y);
  const bodyColour = state.bodyColour ?? "#647764";
  const headColour = state.headColour ?? "#b98768";

  context.save();
  context.translate(position.x + 0.5, position.y + 0.5);
  context.rotate(angle);
  context.scale(Math.max(0.6, Math.min(1, state.bodyScale)), Math.max(0.6, Math.min(1, state.bodyScale)));

  if (state.selected) {
    context.strokeStyle = "#f0d99f";
    context.lineWidth = 0.045;
    context.setLineDash([0.1, 0.07]);
    context.beginPath();
    context.moveTo(-0.34, -0.2);
    context.lineTo(-0.34, -0.47);
    context.lineTo(-0.08, -0.47);
    context.moveTo(0.08, -0.47);
    context.lineTo(0.34, -0.47);
    context.lineTo(0.34, -0.2);
    context.moveTo(0.34, 0.16);
    context.lineTo(0.34, 0.43);
    context.lineTo(0.08, 0.43);
    context.moveTo(-0.08, 0.43);
    context.lineTo(-0.34, 0.43);
    context.lineTo(-0.34, 0.16);
    context.stroke();
    context.setLineDash([]);
  }

  // Cargo is a small back-pack shape, shown only while something is carried.
  if (state.cargoColour) {
    context.fillStyle = "#354236";
    context.fillRect(-0.22, -0.08 - bob, 0.12, 0.22);
    context.fillStyle = state.cargoColour;
    context.fillRect(-0.2, -0.05 - bob, 0.08, 0.12);
  }

  // Legs and arms remain readable as the token walks, without detailed clothing.
  context.strokeStyle = "#303b32";
  context.lineWidth = 0.075;
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(-0.055, 0.1 - bob);
  context.lineTo(-0.085 - legSwing, 0.31);
  context.moveTo(0.055, 0.1 - bob);
  context.lineTo(0.085 + legSwing, 0.31);
  context.moveTo(-0.12, -0.11 - bob);
  context.lineTo(-0.19, 0.07 - bob);
  context.moveTo(0.12, -0.11 - bob);
  context.lineTo(0.19, 0.07 - bob);
  context.stroke();

  // A single compact torso silhouette: no role-specific uniform or tool.
  context.fillStyle = bodyColour;
  context.beginPath();
  context.moveTo(-0.14, -0.17 - bob);
  context.lineTo(-0.095, -0.21 - bob);
  context.lineTo(0.095, -0.21 - bob);
  context.lineTo(0.14, -0.17 - bob);
  context.lineTo(0.12, 0.11 - bob);
  context.lineTo(0.075, 0.15 - bob);
  context.lineTo(-0.075, 0.15 - bob);
  context.lineTo(-0.12, 0.11 - bob);
  context.closePath();
  context.fill();

  // Simple round head only; no portrait face, hair detail or headwear.
  context.fillStyle = headColour;
  context.beginPath();
  context.arc(0, -0.31 - bob, 0.105, 0, Math.PI * 2);
  context.fill();

  context.restore();
}
