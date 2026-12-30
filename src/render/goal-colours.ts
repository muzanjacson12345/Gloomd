import type { AgentGoal } from "../core/types";
export type RouteColourGroup = "food" | "water" | "fishing" | "wood" | "stone" | "farming" | "building" | "exploration" | "hauling" | "rest";
export const ROUTE_COLOURS: Record<RouteColourGroup, string> = {
  food: "#e2a077", water: "#73b7d0", fishing: "#68bfc1", wood: "#91b879",
  stone: "#b5bbc3", farming: "#b9c96e", building: "#dd946b",
  exploration: "#b49add", hauling: "#d5b66e", rest: "#969f98"
};
const GOAL_COLOUR_GROUP: Record<AgentGoal, RouteColourGroup> = {
  seek_food: "food", gather: "food", eat: "food", deliver_food: "food", seek_shared_food: "food", collect_ration: "food",
  seek_water: "water", drink: "water", seek_fish: "fishing", fish: "fishing",
  gather_wood: "wood", gather_stone: "stone",
  prepare_field: "farming", plant_crop: "farming", tend_crop: "farming", harvest_crop: "farming", clear_failed_field: "farming", wait_for_crops: "farming",
  find_build_site: "building", build_shelter: "building",
  explore: "exploration", search_resources: "exploration", deliver_resources: "hauling",
  wait_for_materials: "rest", rest: "rest", sleep: "rest", wait: "rest"
};
export function getGoalLineColour(goal: AgentGoal): string {
  return ROUTE_COLOURS[GOAL_COLOUR_GROUP[goal]];
}
export const ROUTE_COLOUR_KEY = [
  { label: "FOOD", group: "food" }, { label: "WATER", group: "water" },
  { label: "FISH", group: "fishing" }, { label: "WOOD", group: "wood" },
  { label: "STONE", group: "stone" }, { label: "FARMING", group: "farming" },
  { label: "BUILDING", group: "building" }, { label: "EXPLORING", group: "exploration" },
  { label: "DELIVERY", group: "hauling" }, { label: "REST / IDLE", group: "rest" }
] as const;
