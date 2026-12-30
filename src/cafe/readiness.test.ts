import { describe, expect, it } from "vitest";
import { type Business, changeDish, newBusiness } from "./business";
import { createFloor } from "./floor";
import { furnish } from "./furnish";
import { DISH_IDS } from "./menu";
import { whatIsMissing } from "./readiness";
import { findServiceSpots } from "./spots";
import { STARTING_STAFF } from "./staff";
import { STARTING_STOCK } from "./stock";

function missing(changes: Partial<Business> = {}): string[] {
  const business = { ...newBusiness(), ...changes };
  return whatIsMissing(business, findServiceSpots(business.layout, createFloor(business.layout)));
}
const SEATED = [["table", 5, 3], ["chair", 5, 4]] as const;
const staffed = (...roles: string[]) => ({ staff: STARTING_STAFF.filter(({ role }) => roles.includes(role)) });
const only = (...dishes: string[]) => DISH_IDS.reduce((business, id) => changeDish(business, id, { on: dishes.includes(id) }), newBusiness());

describe("whatIsMissing", () => {
  it("lets the starting cafe open", () => {
    expect(missing()).toEqual([]);
  });

  it("asks for a seat and a waiter", () => {
    expect(missing({ layout: furnish(["coffee", 3, 0], ["chair", 5, 4]), ...staffed("barista") })).toEqual([
      "Put a chair beside a table, where people can get to it",
      "Hire a waiter",
    ]);
  });

  it("says which step of making a dish is missing", () => {
    expect(missing({ menu: only().menu })).toEqual(["Put a dish on the menu"]);
    expect(missing({ layout: furnish(...SEATED) })).toEqual(["Buy a coffee machine or a kitchen bench to make what is on the menu"]);
    expect(missing({ layout: furnish(["coffee", 3, 0], ...SEATED), menu: only("cake").menu })).toEqual([
      "Buy a kitchen bench to make what is on the menu",
    ]);
    expect(missing(staffed("waiter"))).toEqual(["Hire a barista or a cook"]);
    expect(missing({ ...staffed("waiter", "cook"), menu: only("tea").menu })).toEqual(["Hire a barista"]);
    expect(missing({ menu: only("eggs").menu })).toEqual(["Order stock for something on the menu"]);
    expect(missing({ menu: only("eggs").menu, stock: { ...STARTING_STOCK, eggs: 1 } })).toEqual([]);
  });
});
