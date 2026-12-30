import { describe, expect, it } from "vitest";
import { type Business, buyPiece, changeDish, hire, isBroke, newBusiness, orderStock } from "./business";
import { closeDay, guestsExpected, stayClosed, type Summary } from "./day";
import { createFloor } from "./floor";
import { DISH_IDS, DISHES } from "./menu";
import { whatIsMissing } from "./readiness";
import { findServiceSpots } from "./spots";
import { GOOD_IDS } from "./stock";
import { watchDay } from "./watch";

const TIMEOUT = { timeout: 60_000 };
type Plan = (business: Business) => Business;

/** Runs a cafe day after day, following a plan each morning, until it goes broke or the days run out. */
function run(plan: Plan, days: number, start = newBusiness()): { business: Business; summaries: Summary[] } {
  let business = start;
  const summaries: Summary[] = [];
  while (summaries.length < days && !isBroke(business)) {
    business = plan(business);
    const shut = whatIsMissing(business, findServiceSpots(business.layout, createFloor(business.layout))).length > 0;
    const closed = shut ? stayClosed(business) : closeDay(business, watchDay(business.day, business));
    summaries.push(closed.summary);
    business = { ...closed.business, day: business.day + 1 };
  }
  return { business, summaries };
}

const restock: Plan = (business) => {
  const wanted = guestsExpected(business);
  return orderStock(business, Object.fromEntries(GOOD_IDS.map((id) => [id, Math.max(0, wanted - business.stock[id])])));
};
const priced = (share: number): Plan => (business) =>
  DISH_IDS.reduce((changed, id) => changeDish(changed, id, { price: DISHES[id].fair * share }), business);
const lost = (summaries: Summary[]): number => summaries.reduce((total, { complaints }) => total + complaints.reduce((sum, { count }) => sum + count, 0), 0);
const guests = (summaries: Summary[]): number => summaries.reduce((total, { served }) => total + served, lost(summaries));

const wellRun: Plan = (business) => {
  if (business.day > 1) return restock(business);
  const decorated = ([[1, 0], [8, 6], [0, 2]] as const).reduce((so, [c, r]) => buyPiece(so, { type: "plant", c, r, rot: 0 }), business);
  return restock(changeDish(hire(decorated, "waiter"), "eggs", { on: true }));
};

describe("running a cafe for several days", () => {
  it("makes money and draws more guests when it is run well", TIMEOUT, () => {
    const { business, summaries } = run(wellRun, 5);
    for (const { profit } of summaries) expect(profit).toBeGreaterThan(0);
    const afterFirstMorning = wellRun(newBusiness()).cash;
    expect(business.cash).toBeGreaterThan(afterFirstMorning + 100);
    expect(business.reputation).toBeGreaterThan(newBusiness().reputation + 0.5);
    expect(guests(summaries.slice(-1))).toBeGreaterThan(guests(summaries.slice(0, 1)));
    expect(lost(summaries)).toBeLessThan(guests(summaries) * 0.1);
  });

  it("loses guests and stars when a busy cafe has too few waiters", TIMEOUT, () => {
    const busy = { ...newBusiness(), reputation: 4.5 };
    const [short, full] = [run(restock, 2, busy), run(restock, 2, hire(busy, "waiter"))];
    expect(lost(short.summaries)).toBeGreaterThan(lost(full.summaries));
    expect(short.business.reputation).toBeLessThan(full.business.reputation);
  });

  it("draws fewer guests each day when it is dear, and earns less than a fair one", TIMEOUT, () => {
    const dear = run((business) => priced(1.5)(restock(business)), 6);
    const fair = run(wellRun, 6);
    const counts = dear.summaries.map((summary) => guests([summary]));
    expect(counts[counts.length - 1]).toBeLessThan(counts[0] * 0.7);
    expect(dear.business.reputation).toBeLessThan(2);
    expect(dear.summaries[5].profit).toBeLessThan(fair.summaries[5].profit);
  });

  it("goes broke when prices drive everyone away", TIMEOUT, () => {
    const { business, summaries } = run((before) => priced(1.7)(restock(before)), 20);
    expect(summaries.every(({ served }) => served === 0)).toBe(true);
    expect(isBroke(business)).toBe(true);
  });

  it("goes broke when it is neglected", TIMEOUT, () => {
    const { business, summaries } = run((before) => before, 20);
    expect(summaries[0].profit).toBeGreaterThan(0);
    expect(isBroke(business)).toBe(true);
    expect(summaries.length).toBeLessThan(20);
  });
});
