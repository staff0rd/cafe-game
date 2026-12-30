import type { Random } from "../core/random";
import type { Body, Flat, Neighbourhood } from "../three/avoidance";
import type { Seat } from "../three/seating";
import type { Floor } from "./floor";
import type { Layout } from "./layout";
import type { DishId, Menu } from "./menu";
import type { Spots } from "./spots";
import type { Role } from "./staff";
import type { Stock } from "./stock";
import { type Journey, setOff, type Walker } from "./walking";

export type Complaint = "No free seat" | "Waited too long" | "Prices too high" | "Nothing they wanted was in stock" | "Their order ran out";

export interface Order {
  readonly dish: DishId;
  readonly stage: "asking" | "queued" | "making" | "ready" | "carried" | "eating";
  /** The bench it is made at, once someone starts on it. */
  readonly bench?: number;
}

interface Visit {
  seat: Seat;
  elapsed: number;
}

type Activity =
  | { kind: "arriving"; seat: Seat; journey: Journey }
  /** Waiting for a seat, or on the way to where they will wait. */
  | { kind: "queueing"; spot: Flat; journey?: Journey }
  | ({ kind: "sittingDown" } & Visit)
  /** `eaten` counts the seconds since their food came, and `finished` says they are ready to go. */
  | ({ kind: "seated"; eaten: number; finished: boolean } & Visit)
  | ({ kind: "gettingUp" } & Visit)
  | { kind: "leaving"; journey: Journey };

export interface Guest extends Walker {
  readonly id: number;
  /** Seeds how they look. */
  readonly look: number;
  /** From 1 when they start waiting for something to 0 when they give up. */
  readonly patience: number;
  readonly order?: Order;
  /** Distance of the chair they are using from its table's centre. */
  readonly chair?: number;
  readonly activity: Activity;
}

interface Job {
  readonly kind: "making" | "taking" | "fetching" | "serving" | "lettingGo";
  /** The guest whose order it is. */
  readonly guest: number;
  /** Seconds spent on it since getting to where it is done. */
  readonly elapsed: number;
}

export interface Worker extends Walker {
  readonly id: number;
  readonly look: number;
  readonly role: Role;
  /** The bench they work at. */
  readonly bench?: number;
  readonly job?: Job;
  readonly journey?: Journey;
}

export interface Sale {
  readonly guest: number;
  readonly dish: DishId;
  readonly price: number;
  /** What was left of the guest's patience when their food came, from 1 to 0. */
  readonly patience: number;
}

/** Everything shared by everyone in the cafe during one step, kept up to date as each takes their turn. */
export interface Shift {
  readonly layout: Layout;
  readonly floor: Floor;
  readonly spots: Spots;
  readonly menu: Menu;
  /** What is left, going down as dishes are made. */
  stock: Stock;
  readonly random: Random;
  readonly seconds: number;
  /** The guests, then the staff. */
  readonly people: Neighbourhood;
  readonly guests: Guest[];
  readonly staff: Worker[];
  readonly sales: Sale[];
  readonly complaints: Complaint[];
}

export const seatOf = ({ activity }: Guest): Seat | undefined => ("seat" in activity ? activity.seat : undefined);

export const othersNear = ({ people }: Shift, index: number): Body[] => people.near(index).map((other) => people.bodies[other]);

/** A way there round the people who are standing still, if there is one. */
export function journeyTo({ floor, guests, staff }: Pick<Shift, "floor" | "guests" | "staff">, from: Flat, to: Flat): Journey {
  const waiting = guests.filter(({ activity }) => activity.kind === "queueing" && !activity.journey);
  const standing = [...waiting, ...staff.filter(({ job, journey }) => job?.kind === "making" || !journey)];
  const inTheWay = standing.map(({ position }) => position).filter((position) => position !== from);
  return setOff(floor.route(from, to, inTheWay) ?? floor.route(from, to) ?? [to]);
}

export function changeOrder({ guests }: Shift, id: number, change: Partial<Order>): void {
  const index = guests.findIndex((guest) => guest.id === id);
  const { order } = guests[index];
  if (order) guests[index] = { ...guests[index], order: { ...order, ...change } };
}

/** A guest who has had enough at their table, because they have eaten or because something went wrong. */
export function finished(guest: Guest, shift: Shift, complaint?: Complaint): Guest {
  if (complaint) shift.complaints.push(complaint);
  const { activity } = guest;
  return { ...guest, order: undefined, activity: activity.kind === "seated" ? { ...activity, finished: true } : activity };
}
