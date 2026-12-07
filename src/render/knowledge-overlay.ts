export type KnowledgeOverlayKind = "shared" | "personal";

export interface KnowledgeOverlayPaint {
  red: number;
  green: number;
  blue: number;
  opacity: number;
  alpha: number;
  fill: string;
}

const KNOWLEDGE_OVERLAY_COLOURS: Record<KnowledgeOverlayKind, Omit<KnowledgeOverlayPaint, "alpha" | "fill">> = {
  shared: { red: 91, green: 130, blue: 93, opacity: 0.1 },
  personal: { red: 176, green: 132, blue: 69, opacity: 0.14 }
};

/** Keep incremental Canvas fills and full ImageData rebuilds in lockstep. */
export function getKnowledgeOverlayPaint(kind: KnowledgeOverlayKind): KnowledgeOverlayPaint {
  const colour = KNOWLEDGE_OVERLAY_COLOURS[kind];
  return {
    ...colour,
    alpha: Math.round(colour.opacity * 255),
    fill: `rgba(${colour.red}, ${colour.green}, ${colour.blue}, ${colour.opacity})`
  };
}
