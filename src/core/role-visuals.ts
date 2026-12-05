import type { AgentRole } from "./types";

export interface RoleVisual {
  label: string;
  toolLabel: string;
}

/** Muted tool silhouettes identify specialist jobs without badges or coloured clothing. */
export const ROLE_VISUALS: Readonly<Record<AgentRole, RoleVisual>> = {
  forager: { label: "FORAGER", toolLabel: "GATHERING BASKET" },
  fisher: { label: "FISHER", toolLabel: "FISHING ROD" },
  farmer: { label: "FARMER", toolLabel: "FIELD HOE" },
  hauler: { label: "HAULER", toolLabel: "HAND CART" },
  builder: { label: "BUILDER", toolLabel: "HAMMER" },
  generalist: { label: "GENERALIST", toolLabel: "FLEXIBLE WORK" }
};
