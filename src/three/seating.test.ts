import { describe, expect, it } from "vitest";
import {
  approachOf,
  ARRIVE_SECONDS,
  CHAIR,
  CHAIR_REACH,
  gettingUp,
  headingAt,
  type Seat,
  seated,
  seatPoint,
  sittingDown,
  TABLE_RADIUS,
  TUCKED_CHAIR,
} from "./seating";

const sides = [
  { x: 1, z: 0 },
  { x: 0, z: 1 },
  { x: -1, z: 0 },
  { x: 0, z: -1 },
];
const seats = sides.flatMap((side) => ([1, -1] as const).map((round): Seat => ({ id: 1, centre: { x: 3, z: 2 }, side, round })));
const TICK = 0.01;
const times = Array.from({ length: Math.floor(ARRIVE_SECONDS / TICK) }, (_, index) => index * TICK);

describe("using a seat", () => {
  it("starts and ends behind a tucked-in chair, where people arrive", () => {
    for (const seat of seats) {
      const [start, end] = [sittingDown(0)!, gettingUp(ARRIVE_SECONDS - 1e-6)!];
      const approach = approachOf(seat);
      for (const { feet, chair } of [start, end]) {
        expect(chair).toBe(TUCKED_CHAIR);
        expect(seatPoint(seat, feet).x).toBeCloseTo(approach.x, 3);
        expect(seatPoint(seat, feet).z).toBeCloseTo(approach.z, 3);
      }
    }
    expect(gettingUp(ARRIVE_SECONDS)).toBeUndefined();
  });

  it("joins sitting down, staying and getting up without a jump", () => {
    const [down, stay, up] = [sittingDown(ARRIVE_SECONDS - 1e-6)!, seated(0), gettingUp(0)!];
    expect(sittingDown(ARRIVE_SECONDS)).toBeUndefined();
    for (const moment of [down, up]) {
      expect(moment.chair).toBeCloseTo(stay.chair, 3);
      expect(moment.feet.out).toBeCloseTo(stay.feet.out, 3);
    }
  });

  it("tucks empty seats under the table, clear of the chairs either side", () => {
    const front = TUCKED_CHAIR - CHAIR.depth / 2;
    expect(front).toBeLessThan(TABLE_RADIUS - 0.2);
    expect(front).toBeGreaterThan(CHAIR.width / 2);
    expect(TUCKED_CHAIR + CHAIR.depth / 2).toBeGreaterThan(TABLE_RADIUS);
  });

  it("never jumps, or pushes a chair further back than it says", () => {
    let previous = sittingDown(0)!;
    for (const t of times) {
      const moment = sittingDown(t)!;
      expect(Math.abs(moment.chair - previous.chair)).toBeLessThan(0.03);
      expect(Math.hypot(moment.feet.out - previous.feet.out, moment.feet.across - previous.feet.across)).toBeLessThan(0.03);
      expect(moment.chair + CHAIR.depth / 2 + CHAIR.back).toBeLessThanOrEqual(CHAIR_REACH + 1e-9);
      previous = moment;
    }
  });

  it.each([
    ["sitting down", sittingDown],
    ["getting up", gettingUp],
  ])("only moves the chair with hands on it, %s", (_, momentAt) => {
    let previous = momentAt(0)!;
    const moved = new Set<string>();
    for (const t of times) {
      const moment = momentAt(t)!;
      if (Math.abs(moment.chair - previous.chair) > 1e-9 && moment.clip === previous.clip) moved.add(moment.clip);
      previous = moment;
    }
    expect([...moved].sort()).toEqual(["haul", "scoot"]);
  });

  it.each([
    ["sitting down", sittingDown],
    ["getting up", gettingUp],
  ])("walks forwards round the chair, clear of it, %s", (_, momentAt) => {
    let previous = momentAt(0)!;
    let beside = 0;
    for (const t of times) {
      const moment = momentAt(t)!;
      if (moment.clip === "walk" && previous.clip === "walk") {
        const step = { out: moment.feet.out - previous.feet.out, across: moment.feet.across - previous.feet.across };
        expect(step.out * moment.heading.out + step.across * moment.heading.across).toBeGreaterThanOrEqual(0);
        expect(moment.walked!).toBeGreaterThanOrEqual(previous.walked!);
        if (Math.abs(moment.feet.out - moment.chair) < CHAIR.depth / 2) {
          expect(moment.feet.across).toBeGreaterThan(CHAIR.width / 2 + 0.2);
          beside++;
        }
      }
      previous = moment;
    }
    expect(beside).toBeGreaterThan(0);
  });

  it("faces the table from every side", () => {
    for (const seat of seats) {
      const yaw = headingAt(seat, seated(0).heading);
      const at = seatPoint(seat, { out: 1, across: 0 });
      expect(at.x + Math.sin(yaw)).toBeCloseTo(seat.centre.x);
      expect(at.z + Math.cos(yaw)).toBeCloseTo(seat.centre.z);
    }
  });
});
