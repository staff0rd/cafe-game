import { createRandom } from "../core/random";
import { Neighbourhood } from "../three/avoidance";
import type { Business } from "./business";
import type { Floor } from "./floor";
import { arrive, stepGuest, wayIn } from "./guests";
import type { Layout } from "./layout";
import type { DishId, Menu } from "./menu";
import { charmOf, judge, type Verdict } from "./reputation";
import type { Complaint, Guest, Sale, Shift, Worker } from "./shift";
import { findSpots, type Spots } from "./spots";
import { wagesOf } from "./staff";
import type { Stock } from "./stock";
import { startStaff, stepWorker } from "./workers";

/** How long the doors stay open, about three minutes at normal speed. */
export const DAY_SECONDS = 180;
/** Guests stop arriving a little before the doors close. */
const ARRIVING_SECONDS = DAY_SECONDS * 0.86;
/** The longest the last guests get before the lights go out. */
const LAST_GUESTS_SECONDS = 120;
const OPENS_AT = 8;
const HOURS_OPEN = 8;
export const RENT = 15;
/** How many people come in a day for each star of reputation. */
const GUESTS_PER_STAR = 6;

/** Everything that decides what happens next in a day of trading. Steps never change one, so any can be kept. */
export interface Day {
  readonly layout: Layout;
  readonly floor: Floor;
  readonly spots: Spots;
  readonly menu: Menu;
  readonly stock: Stock;
  /** Seconds since the doors opened. */
  readonly clock: number;
  /** When the guests still to come will turn up. */
  readonly due: readonly number[];
  readonly guests: readonly Guest[];
  readonly staff: readonly Worker[];
  readonly sales: readonly Sale[];
  /** Why each guest who left unhappy did, in order. */
  readonly complaints: readonly Complaint[];
  /** Where the random sequence has got to. */
  readonly random: number;
  readonly nextId: number;
}

export interface Summary {
  day: number;
  served: number;
  sold: { dish: DishId; count: number; takings: number }[];
  takings: number;
  wages: number;
  rent: number;
  profit: number;
  complaints: { complaint: Complaint; count: number }[];
  reputation: Verdict;
  /** How many days in a row have now ended in debt. */
  daysInDebt: number;
}

export const guestsExpected = ({ reputation }: Pick<Business, "reputation">): number => Math.round(reputation * GUESTS_PER_STAR);
export const dailyCosts = ({ staff }: Pick<Business, "staff">): number => wagesOf(staff) + RENT;
export const takingsOf = ({ sales }: Pick<Day, "sales">): number => sales.reduce((total, { price }) => total + price, 0);

export function openDay(business: Business, floor: Floor, seed: number): Day {
  const random = createRandom(seed);
  const { layout, staff, menu, stock } = business;
  const spots = findSpots(layout, floor, staff);
  const expected = guestsExpected(business);
  const due = Array.from({ length: expected }, (_, index) => ((index + random()) / expected) * ARRIVING_SECONDS);
  return {
    layout,
    floor,
    spots,
    menu,
    stock,
    clock: 0,
    due,
    guests: [],
    staff: startStaff(staff, spots),
    sales: [],
    complaints: [],
    random: random.state(),
    nextId: 1,
  };
}

export function stepDay(day: Day, seconds: number): Day {
  const { layout, floor, spots, menu } = day;
  const random = createRandom(day.random);
  const everyone = [...day.guests, ...day.staff];
  const shift: Shift = {
    layout,
    floor,
    spots,
    menu,
    stock: day.stock,
    random,
    seconds,
    people: new Neighbourhood(everyone.map(({ position, velocity }) => ({ position, velocity }))),
    guests: [...day.guests],
    staff: [...day.staff],
    sales: [...day.sales],
    complaints: [...day.complaints],
  };
  const moved = <P extends Guest | Worker>(from: P, to: P, index: number): P => {
    const velocity = { x: (to.position.x - from.position.x) / seconds, z: (to.position.z - from.position.z) / seconds };
    shift.people.bodies[index] = { position: to.position, velocity };
    return { ...to, velocity };
  };
  const gone = new Set<number>();
  for (const index of day.guests.keys()) {
    const guest = shift.guests[index];
    const next = stepGuest(guest, index, shift);
    if (next) shift.guests[index] = moved(guest, next, index);
    else gone.add(guest.id);
  }
  for (const [index, worker] of day.staff.entries()) {
    shift.staff[index] = moved(worker, stepWorker(worker, day.guests.length + index, shift), day.guests.length + index);
  }

  const clock = day.clock + seconds;
  const guests = shift.guests.filter(({ id }) => !gone.has(id));
  let { due, nextId } = day;
  if (clock >= DAY_SECONDS) due = [];
  if (due.length > 0 && due[0] <= clock && wayIn({ ...shift, guests })) {
    guests.push(arrive(nextId, { ...shift, guests }));
    due = due.slice(1);
    nextId += 1;
  }
  const { staff, sales, complaints, stock } = shift;
  return { ...day, stock, clock, due, guests, staff, sales, complaints, random: random.state(), nextId };
}

export const isOver = ({ clock, guests }: Day): boolean =>
  clock >= DAY_SECONDS + LAST_GUESTS_SECONDS || (clock >= DAY_SECONDS && guests.length === 0);

/** The time on the cafe's clock, to the last ten minutes, or undefined once the doors have closed. */
export function timeOfDay({ clock }: Pick<Day, "clock">): string | undefined {
  if (clock >= DAY_SECONDS) return undefined;
  const minutes = Math.floor(((clock / DAY_SECONDS) * HOURS_OPEN * 60) / 10) * 10;
  const hour = OPENS_AT + Math.floor(minutes / 60);
  return `${((hour + 11) % 12) + 1}:${String(minutes % 60).padStart(2, "0")} ${hour < 12 ? "am" : "pm"}`;
}

/** How often each thing comes up, the most common first. */
function tally<T>(items: readonly T[]): [item: T, count: number][] {
  const counts = new Map<T, number>();
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]);
}

/** What is left to add up once a day is over. */
type Trade = Pick<Day, "sales" | "complaints" | "stock" | "guests">;

/** Guests still being served, or waiting to be, when the lights go out. */
const cutShort = ({ guests }: Trade): Complaint[] =>
  guests.filter(({ activity }) => activity.kind !== "leaving" && activity.kind !== "gettingUp" && !(activity.kind === "seated" && activity.finished)).map(() => "Waited too long");

/** Adds up a day, pays the wages and rent, and lets word get round about the cafe. */
export function closeDay(business: Business, day: Trade): { business: Business; summary: Summary } {
  const takings = takingsOf(day);
  const [wages, rent] = [wagesOf(business.staff), RENT];
  const profit = takings - wages - rent;
  const sold = tally(day.sales.map(({ dish }) => dish)).map(([dish, count]) => ({
    dish,
    count,
    takings: takingsOf({ sales: day.sales.filter((sale) => sale.dish === dish) }),
  }));
  const unhappy = [...day.complaints, ...cutShort(day)];
  const complaints = tally(unhappy).map(([complaint, count]) => ({ complaint, count }));
  const cash = business.cash + profit;
  const daysInDebt = cash < 0 ? business.daysInDebt + 1 : 0;
  const reputation = judge(business.reputation, charmOf(business.layout), day.sales, unhappy);
  return {
    business: { ...business, cash, reputation: reputation.after, daysInDebt, stock: day.stock },
    summary: { day: business.day, served: day.sales.length, sold, takings, wages, rent, profit, complaints, reputation, daysInDebt },
  };
}

/** A day without opening, which still has to be paid for. */
export const stayClosed = (business: Business): ReturnType<typeof closeDay> =>
  closeDay(business, { sales: [], complaints: [], guests: [], stock: business.stock });
