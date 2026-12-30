import { Group, type Object3D, Vector3 } from "three";
import { expect, it } from "vitest";
import type { Day } from "../cafe/day";
import { watchDay } from "../cafe/watch";
import { foodModel } from "./food";
import { People } from "./people";

it("dresses everyone, puts dishes in waiters' hands and on tables, and clears up afterwards", { timeout: 60_000 }, () => {
  let busy: Day | undefined;
  watchDay(1, {}, (day) => {
    const stages = day.guests.map(({ order }) => order?.stage);
    if (!busy && stages.includes("carried") && stages.includes("eating")) busy = day;
  });
  const { guests, staff } = busy!;
  const eating = guests.filter(({ order }) => order?.stage === "eating");
  const carried = guests.find(({ order }) => order?.stage === "carried")!.order!;

  const scene = new Group();
  const people = new People(scene);
  const chairs = people.show(busy, busy, 0);
  people.show(busy, busy, 1);
  expect(scene.children).toHaveLength(guests.length + staff.length + eating.length);
  expect(chairs.size).toBe(guests.filter(({ chair }) => chair !== undefined).length);

  const meshes = (dish: Object3D) => dish.children.length;
  const waiter = staff.find(({ job }) => job?.kind === "serving")!;
  const actor = scene.children.find(({ position }) => position.distanceTo(new Vector3(waiter.position.x, 0, waiter.position.z)) < 1e-6)!;
  expect(actor.children).toHaveLength(2);
  expect(meshes(actor.children[1])).toBe(meshes(foodModel(carried.dish)));

  people.show(undefined, undefined, 0);
  expect(scene.children).toEqual([]);
  expect(actor.children).toHaveLength(1);
});
