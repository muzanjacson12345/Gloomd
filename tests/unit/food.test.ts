import { describe, expect, it } from "vitest";
import { createWorld } from "../../src/core/world-generation";
import { stepWorld } from "../../src/core/simulation";
import {
  addFood,
  consumeOldestMeal,
  FISH_SHELF_LIFE_TICKS,
  FOOD_SHELF_LIFE_TICKS,
  removeFoodBatches,
  spoilExpiredFood,
  transferFood
} from "../../src/core/food";

function holder() {
  return {
    inventory: { food: 0, fish: 0, wood: 0, stone: 0 },
    foodFreshness: { food: [] as number[], fish: [] as number[] }
  };
}

describe("perishable food and fish", () => {
  it("gives fresh food and fish different shelf lives", () => {
    const person = holder();
    addFood(person, "food", 2, 100);
    addFood(person, "fish", 1, 100);
    expect(person.foodFreshness.food).toEqual([100 + FOOD_SHELF_LIFE_TICKS, 100 + FOOD_SHELF_LIFE_TICKS]);
    expect(person.foodFreshness.fish).toEqual([100 + FISH_SHELF_LIFE_TICKS]);
  });

  it("keeps a dropped meal's expiry when another inhabitant recovers it", () => {
    const person = holder();
    addFood(person, "food", 2, 100, 200);
    expect(person.foodFreshness.food).toEqual([200, 200]);
    expect(spoilExpiredFood(person, 200).food).toBe(2);
    expect(person.inventory.food).toBe(0);
  });

  it("preserves original expiry timestamps when food is hauled into communal storage", () => {
    const person = holder();
    const stockpile = holder();
    addFood(person, "fish", 2, 100);
    addFood(person, "fish", 1, 250);
    const firstExpiry = person.foodFreshness.fish[0];
    if (firstExpiry === undefined) throw new Error("The fish batch has no expiry time");
    expect(transferFood(person, stockpile, "fish", 1, 300, 120)).toBe(1);
    expect(person.inventory.fish).toBe(2);
    expect(stockpile.inventory.fish).toBe(1);
    expect(stockpile.foodFreshness.fish).toEqual([firstExpiry]);
    const spoiled = spoilExpiredFood(stockpile, firstExpiry);
    expect(spoiled.fish).toBe(1);
    expect(stockpile.inventory.fish).toBe(0);
  });

  it("consumes the carried meal with the nearest expiry first", () => {
    const person = holder();
    addFood(person, "food", 1, 0);
    addFood(person, "fish", 1, 0);
    expect(consumeOldestMeal(person, 10)).toBe("fish");
    expect(person.inventory.fish).toBe(0);
    expect(person.inventory.food).toBe(1);
  });

  it("discards expired units without touching fresher food", () => {
    const stockpile = holder();
    addFood(stockpile, "food", 2, 0);
    addFood(stockpile, "fish", 2, 0);
    stockpile.foodFreshness.food[0] = 100;
    stockpile.foodFreshness.fish[0] = 100;
    const spoiled = spoilExpiredFood(stockpile, 100);
    expect(spoiled).toEqual({ food: 1, fish: 1 });
    expect(stockpile.inventory.food).toBe(1);
    expect(stockpile.inventory.fish).toBe(1);
    expect(stockpile.foodFreshness.food).toEqual([FOOD_SHELF_LIFE_TICKS]);
    expect(stockpile.foodFreshness.fish).toEqual([FISH_SHELF_LIFE_TICKS]);
  });

  it("keeps batches with distinct expiry times separate when a carrier dies", () => {
    const person = holder();
    addFood(person, "food", 1, 0);
    addFood(person, "food", 2, 1000);
    const batches = removeFoodBatches(person, "food", 1200);
    expect(batches).toEqual([
      { quantity: 1, expiresAtTick: FOOD_SHELF_LIFE_TICKS },
      { quantity: 2, expiresAtTick: 1000 + FOOD_SHELF_LIFE_TICKS }
    ]);
    expect(person.inventory.food).toBe(0);
    expect(person.foodFreshness.food).toEqual([]);
  });

  it("discards expired communal food during the simulation and records the loss", () => {
    const world = createWorld(67281, { width: 16, height: 16 });
    world.agents = [];
    world.stockpile.inventory.food = 1;
    world.stockpile.foodFreshness = { food: [1], fish: [] };
    stepWorld(world);
    expect(world.stockpile.inventory.food).toBe(0);
    expect(world.events.some((event) => event.kind === "stockpile_food_spoiled")).toBe(true);
  });

  it("lets dropped food expire instead of becoming permanent ground loot", () => {
    const world = createWorld(67282, { width: 16, height: 16 });
    world.agents = [];
    world.resources = [{
      id: "perishable-death-drop",
      kind: "wild_food",
      x: world.stockpile.x,
      y: world.stockpile.y,
      quantity: 1,
      maxQuantity: 1,
      regrowEveryTicks: null,
      expiresAtTick: 1
    }];
    stepWorld(world);
    expect(world.resources[0]?.quantity).toBe(0);
    expect(world.events.some((event) => event.kind === "food_spoiled")).toBe(true);
  });
});
