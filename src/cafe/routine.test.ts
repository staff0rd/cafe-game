import { describe, expect, it } from "vitest";
import { DISH_IDS, DISHES } from "./menu";
import { EATING_SECONDS, mealAt, mealPose, routineAt } from "./routine";
import { watchDay } from "./watch";

const moments = Array.from({ length: 241 }, (_, index) => (index / 240) * EATING_SECONDS);

describe("a meal", () => {
  it.each(DISH_IDS)("goes down from full to nothing, a few mouthfuls of %s at a time", (dish) => {
    const left = moments.map((eaten) => mealAt(dish, eaten).left);
    expect(left[0]).toBe(1);
    expect(left[left.length - 1]).toBe(0);
    left.forEach((share, index) => expect(share).toBeLessThanOrEqual(left[index - 1] ?? 1));
    expect(new Set(left).size).toBeGreaterThan(3);
  });

  it.each(DISH_IDS)("starts and ends sitting still with %s", (dish) => {
    expect(mealPose(dish, 0).cycle).toBe(0);
    expect(mealPose(dish, EATING_SECONDS)).toEqual(mealPose(dish, 0));
  });
});

it("fits whole rounds of work into however long a dish takes", () => {
  for (const { bench, making } of Object.values(DISHES)) {
    const clip = bench === "coffee" ? "brew" : "cook";
    expect(routineAt(clip, 0, making)).toMatchObject({ clip: `start ${clip}`, cycle: 0 });
    expect(routineAt(clip, making / 2, making).clip).toBe(clip);
    const { done, rounds } = routineAt(clip, making, making);
    expect(Number.isInteger(rounds) && done === rounds).toBe(true);
  }
});

it("has staff work, carry and set down, and guests eat, through a day", { timeout: 60_000 }, () => {
  const seen = new Set<string>();
  watchDay(1, {}, ({ guests, staff }) => {
    for (const { pose, order, activity } of guests) {
      if (order?.stage !== "eating" || activity.kind !== "seated" || activity.eaten === 0) continue;
      expect(pose).toEqual(mealPose(order.dish, activity.eaten));
      seen.add("eating");
    }
    for (const { pose, job, journey, role } of staff) {
      if (job?.kind === "serving" && journey) expect(["carry", "hold", "pick up"]).toContain(pose.clip);
      if (pose.clip === "carry") expect(job?.kind).toMatch(/serving/);
      seen.add(`${role} ${pose.clip}`);
    }
  });
  for (const thing of ["eating", "barista brew", "cook cook", "waiter pick up", "waiter carry", "waiter set down", "waiter let go", "waiter walk"]) {
    expect(seen).toContain(thing);
  }
});
