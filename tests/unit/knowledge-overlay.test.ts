import { describe, expect, it } from "vitest";
import { getKnowledgeOverlayPaint } from "../../src/render/knowledge-overlay";

describe("map knowledge overlay paint", () => {
  it("keeps personal and shared map tints subtle and uses one alpha in both render paths", () => {
    for (const kind of ["shared", "personal"] as const) {
      const paint = getKnowledgeOverlayPaint(kind);
      expect(paint.opacity).toBeGreaterThan(0);
      expect(paint.opacity).toBeLessThanOrEqual(kind === "shared" ? 0.1 : 0.14);
      expect(paint.alpha).toBe(Math.round(paint.opacity * 255));
      expect(paint.fill).toBe(
        `rgba(${paint.red}, ${paint.green}, ${paint.blue}, ${paint.opacity})`
      );
    }
  });
});
