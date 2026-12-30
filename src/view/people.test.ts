import { Group, Vector3 } from "three";
import { expect, it } from "vitest";
import type { Day } from "../cafe/day";
import { DISH_IDS, type DishId } from "../cafe/menu";
import { mealAt } from "../cafe/routine";
import { watchDay } from "../cafe/watch";
import { DISH_AT, seatPoint } from "../three/seating";
import { Serving } from "./food";
import { People } from "./people";

const plateOf = (dish: DishId) => (new Serving(dish).model.children[0].children[0] as Group & { geometry: unknown }).geometry;
const plates = new Map(DISH_IDS.map((dish) => [plateOf(dish), dish]));

/** Every dish in the scene and where it stands. */
function dishesIn(scene: Group): { dish: DishId; at: Vector3 }[] {
  return scene.children.flatMap((model) => {
    const plate = model.children[0]?.children[0] as (Group & { geometry?: unknown }) | undefined;
    const dish = plates.get(plate?.geometry);
    return dish ? [{ dish, at: model.position.clone() }] : [];
  });
}

it("carries dishes in waiters' hands, sets them on tables, shows people eating, and clears up", { timeout: 60_000 }, () => {
  const days: Day[] = [];
  watchDay(1, {}, (day) => void days.push(day));
  const scene = new Group();
  const people = new People(scene);
  const at = (find: (day: Day) => boolean): Day => days.find(find)!;
  const jobDoing = (clip: string) => (day: Day) => day.staff.some(({ pose }) => pose.clip === clip);

  const carrying = at((day) => jobDoing("carry")(day) && day.guests.some(({ order }) => order?.stage === "eating"));
  people.show(carrying, carrying, 1);
  const waiter = carrying.staff.find(({ pose }) => pose.clip === "carry")!;
  const taken = carrying.guests.find(({ id }) => id === waiter.job?.guest)!.order!.dish;
  const inHand = dishesIn(scene).find(({ dish, at: { x, y, z } }) => dish === taken && y > 0.9 && Math.hypot(x - waiter.position.x, z - waiter.position.z) < 0.4)!;
  expect(inHand.at.y).toBeCloseTo(0.985, 2);
  expect(Math.hypot(inHand.at.x - waiter.position.x, inHand.at.z - waiter.position.z)).toBeCloseTo(0.34, 1);
  expect(people.show(carrying, carrying, 0).size).toBe(carrying.guests.filter(({ chair }) => chair !== undefined).length);

  // Nothing jumps between being picked up, carried and set down.
  const start = days.findIndex(jobDoing("pick up"));
  const { guest } = days[start].staff.find(({ pose }) => pose.clip === "pick up")!.job!;
  const { dish } = days[start].guests.find(({ id }) => id === guest)!.order!;
  let last: Vector3 | undefined;
  for (let index = start; days[index].guests.find(({ id }) => id === guest)?.order?.stage !== "eating"; index++) {
    people.show(days[index], days[index + 1], 0);
    const dishes = dishesIn(scene).filter((other) => other.dish === dish);
    const now = last ? dishes.sort((a, b) => a.at.distanceTo(last!) - b.at.distanceTo(last!))[0] : dishes[0];
    if (last) expect(now.at.distanceTo(last)).toBeLessThan(0.09);
    last = now.at;
  }
  const eater = days.flatMap(({ guests }) => guests).find(({ id, order }) => id === guest && order?.stage === "eating")!;
  const table = seatPoint((eater.activity as { seat: Parameters<typeof seatPoint>[0] }).seat, DISH_AT);
  expect(Math.hypot(last!.x - table.x, last!.z - table.z)).toBeLessThan(0.02);

  const biting = at(({ guests }) =>
    guests.some(({ order, activity }) => {
      if (order?.dish !== "cake" || order.stage !== "eating" || activity.kind !== "seated") return false;
      return (mealAt("cake", activity.eaten).mouthful ?? 0) > 0.4;
    }),
  );
  const diner = biting.guests.find(({ order }) => order?.dish === "cake" && order.stage === "eating")!;
  people.show(biting, biting, 1);
  const object = scene.children.find(({ position }) => Math.hypot(position.x - diner.position.x, position.z - diner.position.z) < 1e-6)!;
  expect(object.children).toHaveLength(3);

  people.show(undefined, undefined, 0);
  expect(scene.children).toEqual([]);
  expect(object.children).toHaveLength(1);
});
