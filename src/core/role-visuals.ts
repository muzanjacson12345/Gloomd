import type { AgentRole } from "./types";

export interface RoleVisual {
  label: string;
  toolLabel: string;
  markerColor: string;
}

/** Muted tool silhouettes identify specialist jobs without badges or coloured clothing. */
export const ROLE_VISUALS: Readonly<Record<AgentRole, RoleVisual>> = {
  forager: { label: "FORAGER", toolLabel: "GATHERING BASKET", markerColor: "#d2a16e" },
  fisher: { label: "FISHER", toolLabel: "FISHING ROD", markerColor: "#79b8c0" },
  farmer: { label: "FARMER", toolLabel: "FIELD HOE", markerColor: "#91b879" },
  hauler: { label: "HAULER", toolLabel: "HAND CART", markerColor: "#c0a16c" },
  builder: { label: "BUILDER", toolLabel: "HAMMER", markerColor: "#c58d72" },
  generalist: { label: "GENERALIST", toolLabel: "FLEXIBLE WORK", markerColor: "#a9b3a4" }
};
