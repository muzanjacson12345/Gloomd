import { describe, expect, it } from "vitest";
import { getGoalLineColour, ROUTE_COLOUR_KEY } from "../../src/render/goal-colours";
describe("task-based route colours", () => {
  it("uses one shared colour for a task route and destination marker", () => {
    expect(getGoalLineColour("seek_food")).toBe(getGoalLineColour("gather"));
    expect(getGoalLineColour("seek_water")).toBe(getGoalLineColour("drink"));
    expect(getGoalLineColour("sleep")).toBe(getGoalLineColour("rest"));
    expect(getGoalLineColour("explore")).toBe(getGoalLineColour("search_resources"));
    expect(getGoalLineColour("build_shelter")).toBe(getGoalLineColour("find_build_site"));
  });
  it("lists distinct major task categories in the colour key", () => {
    const groups = ROUTE_COLOUR_KEY.map((item) => item.group);
    expect(new Set(groups).size).toBe(ROUTE_COLOUR_KEY.length);
    expect(groups).toContain("food"); expect(groups).toContain("water");
    expect(groups).toContain("fishing"); expect(groups).toContain("farming");
    expect(groups).toContain("exploration");
  });
});
