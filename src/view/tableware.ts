import { type Group, MathUtils, type Object3D, Vector3 } from "three";
import type { Day } from "../cafe/day";
import { DISH_IDS, type DishId } from "../cafe/menu";
import { mealAt } from "../cafe/routine";
import type { Guest, Order } from "../cafe/shift";
import type { ShownPose } from "../cafe/walking";
import type { Hand } from "../scene/pose";
import { BITE, FINGERS, FORK, gripFor, PALM_TO_DISH, SERVED, type SipClip, sipTilt, toMorsel } from "../scene/service";
import { DISH_AT, headingAt, seatPoint } from "../three/seating";
import { Serving } from "./food";
import { WORKTOP } from "./furniture";
import { InHand } from "./tools";

/** Someone as they are drawn this frame. */
export interface Shown {
  object: Group;
  pose: ShownPose;
  /** Where the middle of a hand is, in metres from between their feet. */
  hand: (hand: Hand) => Vector3;
}

interface Place {
  at: Vector3;
  yaw: number;
}

const UP = new Vector3(0, 1, 0);
const ease = (t: number): number => MathUtils.smoothstep(t, 0, 1);

function between(from: Place, to: Place, t: number): Place {
  const turn = Math.atan2(Math.sin(to.yaw - from.yaw), Math.cos(to.yaw - from.yaw));
  return { at: from.at.clone().lerp(to.at, t), yaw: from.yaw + turn * t };
}

function inHands({ object, hand }: Shown): Place {
  const at = hand("left").add(hand("right")).multiplyScalar(0.5);
  at.y += PALM_TO_DISH;
  return { at: at.applyAxisAngle(UP, object.rotation.y).add(object.position), yaw: object.rotation.y };
}

function onTable({ activity }: Guest): Place | undefined {
  if (!("seat" in activity)) return undefined;
  const { x, z } = seatPoint(activity.seat, DISH_AT);
  return { at: new Vector3(x, SERVED.up, z), yaw: headingAt(activity.seat, { out: 1, across: 0 }) };
}

/** Draws every dish from the bench to the last mouthful, and what people hold as they work and eat. */
export class Tableware {
  /** Each dish by the guest it is for. */
  private readonly servings = new Map<number, Serving>();
  private readonly tools = new Map<string, InHand[]>();

  constructor(private readonly scene: Object3D) {}

  /** One of everything, to draw ahead of time. */
  static samples(): Object3D[] {
    return DISH_IDS.map((dish) => new Serving(dish).model);
  }

  show(day: Day, eaten: ReadonlyMap<number, number>, guests: ReadonlyMap<number, Shown>, staff: ReadonlyMap<number, Shown>): void {
    const using = new Set<string>();
    const placed = new Set<number>();
    for (const guest of day.guests) {
      const { id, order } = guest;
      const place = order && this.placeOf(guest, order, day, staff);
      if (!place) continue;
      placed.add(id);
      const serving = this.servingFor(id, order.dish);
      serving.model.position.copy(place.at);
      serving.model.rotation.y = place.yaw;
      const shown = guests.get(id);
      if (order.stage === "eating" && shown && this.eat(`guest${id}`, eaten.get(id) ?? 0, shown, serving)) using.add(`guest${id}`);
    }
    for (const [id, { model }] of this.servings) {
      if (placed.has(id)) continue;
      this.scene.remove(model);
      this.servings.delete(id);
    }
    for (const [id, { object, pose, hand }] of staff) {
      if (pose.clip !== "brew" && pose.clip !== "cook") continue;
      const key = `staff${id}`;
      using.add(key);
      this.toolsOf(key, object)[0].show(pose.clip === "brew" ? "jug" : "knife", hand("right"));
    }
    for (const [key, tools] of this.tools) {
      if (using.has(key)) continue;
      for (const tool of tools) tool.hide();
      this.tools.delete(key);
    }
  }

  clear(): void {
    for (const { model } of this.servings.values()) this.scene.remove(model);
    for (const tools of this.tools.values()) for (const tool of tools) tool.hide();
    this.servings.clear();
    this.tools.clear();
  }

  private placeOf(guest: Guest, order: Order, day: Day, staff: ReadonlyMap<number, Shown>): Place | undefined {
    if (order.stage === "eating") return onTable(guest);
    if (order.stage !== "ready" && order.stage !== "carried") return undefined;
    const waiter = day.staff.find(({ job }) => job?.guest === guest.id && job.kind === (order.stage === "ready" ? "fetching" : "serving"));
    const shown = waiter && staff.get(waiter.id);
    if (order.stage === "carried") {
      const table = onTable(guest);
      if (!shown || !table) return undefined;
      return shown.pose.clip === "set down" ? between(inHands(shown), table, ease(shown.pose.cycle)) : inHands(shown);
    }
    const bench = day.spots.benches.find(({ id }) => id === order.bench);
    if (!bench) return undefined;
    const waiting: Place = { at: new Vector3(bench.counter.x, WORKTOP, bench.counter.z), yaw: Math.atan2(bench.at.x - bench.centre.x, bench.at.z - bench.centre.z) };
    if (shown?.pose.clip === "pick up" && shown.pose.cycle > 0.5) return between(waiting, inHands(shown), ease(shown.pose.cycle * 2 - 1));
    // There is room on the worktop for one dish, so the others wait out of sight.
    const next = day.guests
      .filter((other) => other.order?.stage === "ready" && other.order.bench === order.bench)
      .sort((a, b) => Number(isFetched(b, day)) - Number(isFetched(a, day)) || a.patience - b.patience)[0];
    return next === guest ? waiting : undefined;
  }

  /** Shows a guest part-way through their meal, and says whether they have something in their hand. */
  private eat(key: string, eaten: number, { object, hand }: Shown, serving: Serving): boolean {
    const { clip, mouthful, left } = mealAt(serving.dish, eaten);
    serving.leave(left);
    if (serving.hasMug) {
      const moved = mouthful === undefined ? new Vector3() : hand("right").sub(new Vector3(...gripFor(clip as SipClip)));
      serving.lift(moved.applyAxisAngle(UP, object.rotation.y - serving.model.rotation.y), mouthful === undefined ? 0 : sipTilt(mouthful));
      return false;
    }
    if (mouthful === undefined) return false;
    const withFork = clip === "eat with fork";
    const [holding, morsel] = this.toolsOf(key, object);
    const way = new Vector3(...toMorsel(withFork ? FORK : FINGERS, mouthful));
    if (withFork) holding.show("fork", hand("right"), way);
    if (mouthful > BITE.taken && mouthful < BITE.eaten) morsel.show("morsel", hand("right").add(way), undefined, serving.dish);
    else morsel.hide();
    return true;
  }

  private servingFor(guest: number, dish: DishId): Serving {
    let serving = this.servings.get(guest);
    if (!serving) {
      this.servings.set(guest, (serving = new Serving(dish)));
      this.scene.add(serving.model);
    }
    return serving;
  }

  private toolsOf(key: string, object: Group): InHand[] {
    let tools = this.tools.get(key);
    if (!tools) this.tools.set(key, (tools = [new InHand(object), new InHand(object)]));
    return tools;
  }
}

const isFetched = ({ id }: Guest, { staff }: Day): boolean => staff.some(({ job }) => job?.kind === "fetching" && job.guest === id);
