import type { GridPoint } from "../core/types";

interface MotionSegment {
  from: GridPoint;
  to: GridPoint;
  elapsedMs: number;
  durationMs: number;
  facingFromAngle: number;
  facingToAngle: number;
  facingElapsedMs: number;
  facingDurationMs: number;
}

interface MotionTrack {
  position: GridPoint;
  segments: MotionSegment[];
  trail: GridPoint[];
  animationTimeMs: number;
  facingAngle: number;
}

function normalizeAngle(angle: number): number {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

function facingVector(angle: number): GridPoint {
  const x = Math.cos(angle);
  const y = Math.sin(angle);
  return {
    x: Math.abs(x) < 1e-12 ? 0 : x,
    y: Math.abs(y) < 1e-12 ? 0 : y
  };
}

/**
 * Presents completed, authoritative grid moves as continuous visual travel.
 * It never changes Agent coordinates or simulation state.
 */
export class AgentMotionAnimator {
  private readonly tracks = new Map<string, MotionTrack>();

  constructor(
    readonly defaultDurationMs = 250,
    readonly trailLimit = 16
  ) {
    if (!Number.isFinite(defaultDurationMs) || defaultDurationMs <= 0) {
      throw new RangeError("Movement duration must be a positive finite number.");
    }
    if (!Number.isInteger(trailLimit) || trailLimit < 1) {
      throw new RangeError("Trail limit must be a positive whole number.");
    }
  }

  enqueue(
    agentId: string,
    from: GridPoint,
    to: GridPoint,
    durationMs = this.defaultDurationMs
  ): void {
    if (!agentId.trim()) throw new RangeError("Agent ID cannot be empty.");
    if (![from.x, from.y, to.x, to.y, durationMs].every(Number.isFinite) || durationMs <= 0) {
      throw new RangeError("Movement coordinates and duration must be finite, with a positive duration.");
    }

    let track = this.tracks.get(agentId);
    if (!track) {
      track = {
        position: { ...from },
        segments: [],
        trail: [{ ...from }],
        animationTimeMs: 0,
        facingAngle: -Math.PI / 2
      };
      this.tracks.set(agentId, track);
    }

    const previous = track.segments.at(-1)?.to ?? track.position;
    const segmentFrom = { ...previous };
    const segmentTo = { ...to };

    if (segmentFrom.x === segmentTo.x && segmentFrom.y === segmentTo.y) return;

    const directionAngle = Math.atan2(
      segmentTo.y - segmentFrom.y,
      segmentTo.x - segmentFrom.x
    );
    const previousAngle = track.segments.at(-1)?.facingToAngle ?? track.facingAngle;
    const hasMovedBefore = track.trail.length > 1 || track.segments.length > 0;
    const turn = normalizeAngle(directionAngle - previousAngle);
    if (!hasMovedBefore) track.facingAngle = directionAngle;

    track.segments.push({
      from: segmentFrom,
      to: segmentTo,
      elapsedMs: 0,
      durationMs,
      facingFromAngle: hasMovedBefore ? previousAngle : directionAngle,
      facingToAngle: directionAngle,
      facingElapsedMs: 0,
      facingDurationMs: hasMovedBefore && Math.abs(turn) > 0.001
        ? Math.min(100, durationMs * 0.5)
        : 0
    });
  }

  advance(elapsedMs: number, canAdvance = true): void {
    if (!Number.isFinite(elapsedMs) || elapsedMs < 0) {
      throw new RangeError("Animation elapsed time must be a non-negative finite number.");
    }
    if (!canAdvance || elapsedMs === 0) return;

    for (const track of this.tracks.values()) {
      let remaining = elapsedMs;

      while (remaining > 0 && track.segments.length > 0) {
        const segment = track.segments[0];
        if (!segment) break;

        const available = segment.durationMs - segment.elapsedMs;
        const consumed = Math.min(remaining, available);
        segment.elapsedMs += consumed;
        track.animationTimeMs += consumed;
        remaining -= consumed;

        segment.facingElapsedMs = Math.min(
          segment.facingDurationMs,
          segment.facingElapsedMs + consumed
        );
        const progress = Math.min(1, segment.elapsedMs / segment.durationMs);
        // Constant-speed interpolation avoids accelerating and stopping at
        // every tile centre when the simulation queues one step per tick.
        track.position = {
          x: segment.from.x + (segment.to.x - segment.from.x) * progress,
          y: segment.from.y + (segment.to.y - segment.from.y) * progress
        };

        if (progress >= 1) {
          track.position = { ...segment.to };
          track.facingAngle = segment.facingToAngle;
          track.segments.shift();
          track.trail.push({ ...segment.to });
          if (track.trail.length > this.trailLimit) {
            track.trail.splice(0, track.trail.length - this.trailLimit);
          }
        }
      }
    }
  }

  getPosition(agentId: string, fallback: GridPoint): GridPoint {
    const position = this.tracks.get(agentId)?.position;
    return position ? { ...position } : { ...fallback };
  }

  /** Smoothly rotates toward the active step, then retains the last heading. */
  getFacing(agentId: string): GridPoint {
    const track = this.tracks.get(agentId);
    if (!track) return { x: 0, y: -1 };

    const segment = track.segments[0];
    if (!segment || segment.facingDurationMs === 0) {
      return facingVector(track.facingAngle);
    }

    const progress = Math.min(1, segment.facingElapsedMs / segment.facingDurationMs);
    const eased = progress * progress * (3 - 2 * progress);
    const turn = normalizeAngle(segment.facingToAngle - segment.facingFromAngle);
    return facingVector(segment.facingFromAngle + turn * eased);
  }

  getTrail(agentId: string): GridPoint[] {
    return (this.tracks.get(agentId)?.trail ?? []).map((point) => ({ ...point }));
  }

  isMoving(agentId: string): boolean {
    return (this.tracks.get(agentId)?.segments.length ?? 0) > 0;
  }

  getWalkCycle(agentId: string): number {
    const track = this.tracks.get(agentId);
    if (!track || track.segments.length === 0) return 0;
    return Math.sin(track.animationTimeMs / 65);
  }

  forget(agentId: string): void {
    this.tracks.delete(agentId);
  }

  clear(): void {
    this.tracks.clear();
  }
}
