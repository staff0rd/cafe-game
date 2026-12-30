import { describe, expect, it } from "vitest";
import { furnish } from "./furnish";
import { charmOf, judge } from "./reputation";
import type { Complaint, Sale } from "./shift";

const sale = (changes: Partial<Sale> = {}): Sale => ({ guest: 1, dish: "cake", price: 8, patience: 1, ...changes });
const causes = (sales: Sale[], complaints: Complaint[] = [], charm = 1) => judge(3, charm, sales, complaints).reasons.map(({ cause }) => cause);

describe("judge", () => {
  it("moves towards five stars after a perfect day, but only so far", () => {
    expect(judge(3, 1, [sale()], [])).toEqual({ before: 3, after: 3.4, rating: 5, reasons: [] });
    expect(judge(4.8, 1, [sale()], []).after).toBeCloseTo(4.85);
  });

  it("takes stars off for each thing that goes wrong", () => {
    expect(causes([sale({ patience: 0.4 })])).toEqual(["waiting"]);
    expect(causes([sale({ price: 11 })])).toEqual(["prices"]);
    expect(causes([sale()], [], 0.5)).toEqual(["charm"]);
    expect(causes([], ["No free seat"])).toEqual(["seats"]);
    expect(causes([], ["Waited too long"])).toEqual(["waiting"]);
    expect(causes([], ["Prices too high"])).toEqual(["prices"]);
    expect(causes([], ["Their order ran out", "Nothing they wanted was in stock"])).toEqual(["stock"]);
  });

  it("puts the biggest reason first, and the reasons add up to the rating", () => {
    const { rating, reasons } = judge(3, 0.5, [sale({ patience: 0.9 }), sale()], ["No free seat"]);
    expect(reasons.map(({ cause }) => cause)).toEqual(["seats", "charm", "waiting"]);
    expect(reasons.reduce((total, { stars }) => total + stars, 5)).toBeCloseTo(rating!);
  });

  it("makes no difference for a fair price, takes off for a dear one and adds for a bargain", () => {
    const rated = (price: number) => judge(3, 0, [sale({ price })], []).rating!;
    expect(rated(7)).toBe(rated(8));
    expect(rated(9)).toBe(rated(8));
    expect(rated(10)).toBeLessThan(rated(8));
    expect(rated(12)).toBeLessThan(rated(10));
    expect(rated(5)).toBeGreaterThan(rated(8));
  });

  it("stays between one and five stars, and still when nobody came", () => {
    expect(judge(1, 0, [], ["No free seat"])).toMatchObject({ after: 1, rating: 1 });
    expect(judge(5, 1, [sale({ price: 1 })], [])).toMatchObject({ after: 5, rating: 5 });
    expect(judge(3.3, 0, [], [])).toEqual({ before: 3.3, after: 3.3, reasons: [] });
  });
});

describe("charmOf", () => {
  it("counts plants and lamps up to a full room", () => {
    expect(charmOf(furnish(["plant", 1, 1], ["lamp", 2, 1], ["table", 4, 4], ["plant", 3, 1]))).toBe(0.5);
    expect(charmOf(furnish(...[1, 2, 3, 4, 5, 6, 7].map((c) => ["plant", c, 1] as const)))).toBe(1);
  });
});
