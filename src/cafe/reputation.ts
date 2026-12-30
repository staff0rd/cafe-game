import type { Layout } from "./layout";
import { DISHES, FAIR_SHARES } from "./menu";
import type { Complaint, Sale } from "./shift";

export const LEAST_STARS = 1;
export const MOST_STARS = 5;
/** How far a day moves the reputation towards what its guests thought, and the most it can move. */
const PULL = 0.25;
const MOST_CHANGE = 0.4;
/** How many plants and lamps it takes to charm guests completely. */
const FULL_CHARM = 6;

export type Cause = "waiting" | "prices" | "stock" | "seats" | "charm";

/** The stars a guest takes off for the worst wait they will sit through, and for a room with no charm. */
const WAIT_STARS = 1.8;
const CHARM_STARS = 1;
/** The stars a guest takes off, or adds, for each whole fair price they pay above or below what seems fair. */
const DEAR_STARS = 8;
const BARGAIN_STARS = 2.4;
/** The stars taken off by a guest who leaves unhappy, and what for. */
const LEFT: Record<Complaint, { cause: Cause; stars: number }> = {
  "No free seat": { cause: "seats", stars: 4 },
  "Waited too long": { cause: "waiting", stars: 3.6 },
  "Prices too high": { cause: "prices", stars: 3.2 },
  "Nothing they wanted was in stock": { cause: "stock", stars: 3.6 },
  "Their order ran out": { cause: "stock", stars: 3.6 },
};

export interface Verdict {
  before: number;
  after: number;
  /** The stars the day's guests gave it, unless there weren't any. */
  rating?: number;
  /** What took stars off a perfect day, or added to it, the biggest first. */
  reasons: { cause: Cause; stars: number }[];
}

/** How charming plants and lamps make the room, from 0 to 1. */
export function charmOf({ pieces }: Pick<Layout, "pieces">): number {
  return Math.min(1, pieces.filter(({ type }) => type === "plant" || type === "lamp").length / FULL_CHARM);
}

const between = (value: number, least: number, most: number): number => Math.max(least, Math.min(most, value));

function priceStars({ dish, price }: Sale): number {
  const share = price / DISHES[dish].fair;
  if (share > FAIR_SHARES.most) return (FAIR_SHARES.most - share) * DEAR_STARS;
  return Math.max(0, FAIR_SHARES.least - share) * BARGAIN_STARS;
}

/** Works out what a day's guests thought of the cafe, and what that does to its reputation. */
export function judge(before: number, charm: number, sales: readonly Sale[], complaints: readonly Complaint[]): Verdict {
  const guests = sales.length + complaints.length;
  if (guests === 0) return { before, after: before, reasons: [] };

  const totals: Record<Cause, number> = { waiting: 0, prices: 0, stock: 0, seats: 0, charm: 0 };
  for (const sale of sales) {
    totals.waiting -= (1 - sale.patience) * WAIT_STARS;
    totals.prices += priceStars(sale);
    totals.charm -= (1 - charm) * CHARM_STARS;
  }
  for (const complaint of complaints) totals[LEFT[complaint].cause] -= LEFT[complaint].stars;

  const reasons = (Object.keys(totals) as Cause[])
    .map((cause) => ({ cause, stars: totals[cause] / guests }))
    .filter(({ stars }) => stars !== 0)
    .sort((a, b) => Math.abs(b.stars) - Math.abs(a.stars));
  const rating = between(reasons.reduce((total, { stars }) => total + stars, MOST_STARS), LEAST_STARS, MOST_STARS);
  const change = between((rating - before) * PULL, -MOST_CHANGE, MOST_CHANGE);
  return { before, after: between(before + change, LEAST_STARS, MOST_STARS), rating, reasons };
}
