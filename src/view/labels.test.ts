// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { newBusiness } from "../cafe/business";
import { openDay } from "../cafe/day";
import { createFloor } from "../cafe/floor";
import { STARTING_LAYOUT } from "../cafe/layout";
import type { Guest } from "../cafe/shift";
import { STILL } from "../cafe/walking";
import { element } from "../ui/dom";
import { Labels } from "./labels";

const start = openDay(newBusiness(), createFloor(STARTING_LAYOUT), 1);
const seated: Guest = {
  id: 1,
  look: 1,
  position: { x: 2, z: 3 },
  velocity: STILL,
  yaw: 0,
  pose: { clip: "seated", cycle: 0 },
  patience: 0.8,
  order: { dish: "toastie", stage: "asking" },
  activity: { kind: "seated", seat: start.floor.seats[0], elapsed: 3, eaten: 0, finished: false },
};

it("shows what guests want, how patient they are, what is being made and the money paid", () => {
  const over = element("div");
  const labels = new Labels(over, ({ x, z }) => ({ x, y: z }));
  const shown = () => [...over.children].map(({ className, textContent }) => `${className}: ${textContent}`);
  labels.show({ ...start, guests: [seated] }, 0.1);
  expect(shown()).toEqual(["bubble: Ready to order"]);
  expect(over.querySelector("b")!.style.width).toBe("80%");

  const making: Guest = { ...seated, patience: 0.2, order: { dish: "toastie", stage: "making", bench: 2 } };
  const staff = start.staff.map((worker) => (worker.role === "cook" ? { ...worker, job: { kind: "making" as const, guest: 1, elapsed: 4 } } : worker));
  labels.show({ ...start, guests: [making], staff }, 0.1);
  expect(shown()).toEqual(["bubble low: Cheese toastie", "bubble work: Making cheese toastie"]);

  const paid = { ...start, guests: [{ ...seated, order: undefined }], sales: [{ guest: 1, dish: "toastie" as const, price: 13, patience: 1 }] };
  labels.show(paid, 0.1);
  expect(shown()).toEqual(["paid: +$13"]);
  labels.show(paid, 2);
  expect(shown()).toEqual([]);
});
