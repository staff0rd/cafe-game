import { describe, expect, it } from "vitest";
import { newBusiness } from "./business";
import { closeDay, DAY_SECONDS, type Day, guestsExpected, RENT, stayClosed, takingsOf, timeOfDay } from "./day";
import { furnish } from "./furnish";
import { DISH_IDS, DISHES, type DishId, type Menu, STARTING_MENU } from "./menu";
import { charmOf, judge } from "./reputation";
import type { Guest } from "./shift";
import { STARTING_STAFF, wagesOf } from "./staff";
import { STARTING_STOCK } from "./stock";
import { apart, blend } from "./walking";
import { watchDay } from "./watch";

const TIMEOUT = { timeout: 60_000 };
const without = (role: string) => ({ staff: STARTING_STAFF.filter((member) => member.role !== role) });

/** What each guest went through over a day: what they were doing, and the stages of their order. */
function stories(seed: number, changes = {}): { day: Day; kinds: Map<number, string[]> } {
  const kinds = new Map<number, string[]>();
  const day = watchDay(seed, changes, ({ guests }) => {
    for (const { id, activity, order } of guests) {
      const now = activity.kind === "seated" && order ? order.stage : activity.kind;
      const story = kinds.get(id) ?? [];
      if (story[story.length - 1] !== now) kinds.set(id, [...story, now]);
    }
  });
  return { day, kinds };
}

describe("a day with the starting cafe", () => {
  it.each([1, 2, 3])("serves nearly everyone and makes money (seed %i)", TIMEOUT, (seed) => {
    const { day, kinds } = stories(seed);
    expect(kinds.size).toBe(guestsExpected(newBusiness()));
    expect(day.sales.length + day.complaints.length).toBe(kinds.size);
    expect(day.sales.length).toBeGreaterThan(kinds.size * 0.8);
    expect(day.clock).toBeLessThan(DAY_SECONDS + 120);
    expect(day.guests).toEqual([]);
    expect(closeDay(newBusiness(), day).summary.profit).toBeGreaterThan(0);

    const paid = day.sales.map(({ guest }) => kinds.get(guest)!.filter((kind) => kind !== "queueing"));
    for (const story of paid) {
      const service = ["asking", "queued", "making", "ready", "carried", "eating"];
      expect(story).toEqual(["arriving", "sittingDown", "seated", ...service, "seated", "gettingUp", "leaving"]);
    }
  });

  it("goes the same way every time from the same seed", TIMEOUT, () => {
    const [a, b, other] = [watchDay(3), watchDay(3), watchDay(4)];
    expect(a.sales).toEqual(b.sales);
    expect(a.clock).toBe(b.clock);
    expect(a.sales).not.toEqual(other.sales);
  });

  it("has each dish made at its own bench, and carried from there to the guest", TIMEOUT, () => {
    const made = new Set<string>();
    watchDay(1, {}, ({ guests, staff, spots, layout }, before) => {
      for (const worker of staff) {
        const guest = guests.find(({ id }) => id === worker.job?.guest);
        const was = before.guests.find(({ id }) => id === guest?.id);
        if (worker.job?.kind === "making" && guest?.order) {
          expect(layout.pieces.find(({ id }) => id === worker.bench)?.type).toBe(DISHES[guest.order.dish].bench);
          made.add(worker.role);
        }
        if (was?.order?.stage === "ready" && guest?.order?.stage === "carried") {
          expect(apart(worker.position, spots.benches.find(({ id }) => id === guest.order!.bench)!.at)).toBeLessThan(1);
        }
      }
      for (const guest of guests) {
        const was = before.guests.find(({ id }) => id === guest.id);
        if (was?.order?.stage !== "carried" || guest.order?.stage !== "eating") continue;
        expect(Math.min(...staff.map(({ position }) => apart(position, guest.position)))).toBeLessThan(1.6);
      }
    });
    expect([...made].sort()).toEqual(["barista", "cook"]);
  });

  it("moves people and chairs smoothly between steps", TIMEOUT, () => {
    watchDay(5, {}, ({ guests, staff }, before) => {
      for (const to of guests) {
        const from = before.guests.find(({ id }) => id === to.id);
        if (!from) continue;
        expect(apart(from.position, blend(from, to, 0.5).position)).toBeLessThan(0.03);
        if (from.chair !== undefined && to.chair !== undefined) expect(Math.abs(from.chair - to.chair)).toBeLessThan(0.05);
      }
      staff.forEach((to, index) => expect(apart(before.staff[index].position, to.position)).toBeLessThan(0.04));
    });
  });
});

describe("a day that goes badly", () => {
  it("loses guests who wait too long when nobody waits on them", TIMEOUT, () => {
    const { day, kinds } = stories(1, without("waiter"));
    expect(day.sales).toEqual([]);
    expect(day.complaints).toContain("Waited too long");
    expect(day.complaints).toHaveLength(kinds.size);
  });

  it("serves only what the staff there can make", TIMEOUT, () => {
    const day = watchDay(1, without("cook"));
    expect(day.sales.length).toBeGreaterThan(0);
    for (const { dish } of day.sales) expect(DISHES[dish].bench).toBe("coffee");
    const idle = watchDay(1, { staff: STARTING_STAFF.filter(({ role }) => role === "waiter") });
    expect(idle.complaints).toContain("Nothing they wanted was in stock");
  });

  it("has guests wait inside for a seat, then leave when none comes free", TIMEOUT, () => {
    const queued = new Set<Guest["id"]>();
    const layout = furnish(["coffee", 3, 0], ["table", 6, 3], ["chair", 6, 4]);
    const day = watchDay(1, { layout }, ({ guests }) => {
      for (const { id, activity } of guests) if (activity.kind === "queueing" && !activity.journey) queued.add(id);
    });
    expect(queued.size).toBeGreaterThan(0);
    expect(day.complaints.filter((why) => why === "No free seat").length).toBeGreaterThan(5);
    expect(day.sales.length).toBeGreaterThan(0);
    expect(watchDay(1, { layout: furnish(["coffee", 3, 0]) }).complaints).toHaveLength(guestsExpected(newBusiness()));
  });

  it("loses money when the wages and rent come to more than the sales", TIMEOUT, () => {
    const business = newBusiness();
    const { summary } = closeDay(business, watchDay(1, without("waiter")));
    expect(summary).toMatchObject({ served: 0, takings: 0, wages: 70, rent: RENT, profit: -85 });
  });
});

describe("the menu and stock", () => {
  const menuOf = (...dishes: DishId[]): Menu =>
    Object.fromEntries(DISH_IDS.map((id) => [id, { ...STARTING_MENU[id], on: dishes.includes(id) }])) as Menu;

  it("sells only what is on the menu, at the player's prices, using up the ingredients", TIMEOUT, () => {
    const menu = { ...menuOf("tea", "cake"), tea: { on: true, price: 6 } };
    const business = { ...newBusiness(), stock: { ...STARTING_STOCK, tea: 30, cake: 30 } };
    const day = watchDay(2, { ...business, menu });
    const sold = (dish: DishId) => day.sales.filter((sale) => sale.dish === dish);
    expect(day.complaints).toEqual([]);
    expect(sold("tea").length + sold("cake").length).toBe(day.sales.length);
    expect(new Set(sold("tea").map(({ price }) => price))).toEqual(new Set([6]));
    const { stock } = closeDay(business, day).business;
    expect(stock).toEqual({ ...business.stock, tea: 30 - sold("tea").length, milk: 22 - sold("tea").length, cake: 30 - sold("cake").length });
  });

  it("loses guests once the stock runs out, and never uses more than there is", TIMEOUT, () => {
    let short = false;
    const day = watchDay(1, { menu: menuOf("tea"), stock: { ...STARTING_STOCK, tea: 3 }, reputation: 5 }, ({ stock }) => {
      short ||= Object.values(stock).some((left) => left < 0);
    });
    expect(short).toBe(false);
    expect(day.stock.tea).toBe(0);
    expect(day.sales).toHaveLength(3);
    expect(day.complaints).toContain("Their order ran out");
    expect(day.complaints).toContain("Nothing they wanted was in stock");
    expect(day.guests).toEqual([]);
  });

  it("has guests walk out when prices are too high, but not when they are only dear", TIMEOUT, () => {
    const priced = (share: number): Menu =>
      Object.fromEntries(DISH_IDS.map((id) => [id, { on: STARTING_MENU[id].on, price: DISHES[id].fair * share }])) as Menu;
    const steep = watchDay(1, { menu: priced(1.7) });
    expect(steep.sales).toEqual([]);
    expect(new Set(steep.complaints)).toEqual(new Set(["Prices too high"]));
    expect(watchDay(1, { menu: priced(1.5) }).complaints).not.toContain("Prices too high");
  });
});

describe("closeDay", () => {
  it("adds up what was sold and pays the wages and rent", () => {
    const business = newBusiness();
    const empty = watchDay(1, { layout: furnish(), reputation: -1.5 });
    const day: Day = {
      ...empty,
      sales: [
        { guest: 1, dish: "tea", price: 5, patience: 1 },
        { guest: 2, dish: "eggs", price: 18, patience: 0.5 },
        { guest: 3, dish: "tea", price: 5, patience: 1 },
      ],
      complaints: ["Waited too long", "No free seat", "No free seat"],
    };
    expect(takingsOf(day)).toBe(28);
    const { business: after, summary } = closeDay(business, day);
    const wages = wagesOf(STARTING_STAFF);
    expect(summary).toEqual({
      day: 1,
      served: 3,
      sold: [{ dish: "tea", count: 2, takings: 10 }, { dish: "eggs", count: 1, takings: 18 }],
      takings: 28,
      wages,
      rent: RENT,
      profit: 28 - wages - RENT,
      complaints: [{ complaint: "No free seat", count: 2 }, { complaint: "Waited too long", count: 1 }],
      reputation: judge(business.reputation, charmOf(business.layout), day.sales, day.complaints),
      daysInDebt: 0,
    });
    expect(after).toEqual({ ...business, cash: business.cash + 28 - wages - RENT, reputation: summary.reputation.after });
  });

  it("counts guests still waiting when the lights go out as unhappy", TIMEOUT, () => {
    const business = newBusiness();
    let midday: Day | undefined;
    watchDay(1, {}, (day) => {
      if (!midday && day.guests.some(({ order }) => order?.stage === "asking")) midday = day;
    });
    const waiting = midday!.guests.filter(({ activity }) => activity.kind !== "leaving" && activity.kind !== "gettingUp");
    const { summary } = closeDay(business, midday!);
    expect(summary.complaints).toEqual([{ complaint: "Waited too long", count: waiting.length }]);
  });

  it("counts the days in a row that end in debt", () => {
    const poor = stayClosed({ ...newBusiness(), cash: 100 }).business;
    expect(poor).toMatchObject({ cash: 15, daysInDebt: 0, reputation: 2.8 });
    const owing = stayClosed(stayClosed(poor).business).business;
    expect(owing).toMatchObject({ cash: -155, daysInDebt: 2 });
    expect(stayClosed({ ...owing, cash: 85 }).business.daysInDebt).toBe(0);
  });
});

describe("timeOfDay", () => {
  it("runs from eight in the morning to four in the afternoon", () => {
    expect([0, 0.25, 0.5, 0.63].map((part) => timeOfDay({ clock: part * DAY_SECONDS }))).toEqual(["8:00 am", "10:00 am", "12:00 pm", "1:00 pm"]);
    expect(timeOfDay({ clock: DAY_SECONDS })).toBeUndefined();
  });
});
