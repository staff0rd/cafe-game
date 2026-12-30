import { describe, expect, it } from "vitest";
import { type Business, changeDish, newBusiness } from "./business";
import { createFloor } from "./floor";
import { furnish } from "./furnish";
import { DISH_IDS } from "./menu";
import { whatIsMissing } from "./readiness";
import { findServiceSpots } from "./spots";
import { STARTING_STAFF } from "./staff";
import { STARTING_STOCK } from "./stock";

function missing(changes: Partial<Business> = {}): [panel: string, text: string][] {
  const business = { ...newBusiness(), ...changes };
  return whatIsMissing(business, findServiceSpots(business.layout, createFloor(business.layout))).map(({ panel, text }) => [panel, text]);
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
      ["build", "Put a chair beside a table, where people can get to it"],
      ["staff", "Hire a waiter"],
    ]);
  });

  it("says which step of making a dish is missing, and which panel it is in", () => {
    expect(missing({ menu: only().menu })).toEqual([["menu", "Put a dish on the menu"]]);
    expect(missing({ layout: furnish(...SEATED) })).toEqual([["build", "Buy a coffee machine or a kitchen bench to make what is on the menu"]]);
    expect(missing({ layout: furnish(["coffee", 3, 0], ...SEATED), menu: only("cake").menu })).toEqual([
      ["build", "Buy a kitchen bench to make what is on the menu"],
    ]);
    expect(missing(staffed("waiter"))).toEqual([["staff", "Hire a barista or a cook"]]);
    expect(missing({ ...staffed("waiter", "cook"), menu: only("tea").menu })).toEqual([["staff", "Hire a barista"]]);
    expect(missing({ menu: only("eggs").menu })).toEqual([["stock", "Order stock for something on the menu"]]);
    expect(missing({ menu: only("eggs").menu, stock: { ...STARTING_STOCK, eggs: 1 } })).toEqual([]);
  });
});
