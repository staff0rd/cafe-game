import { describe, expect, it } from "vitest";
import { createFloor } from "./floor";
import { furnish } from "./furnish";
import { blendGuest, type Guest, refurnish, seatOf, stepCafe } from "./guests";
import { gap, TICK, watch } from "./watch";

describe("a day of visits", () => {
  it("takes every guest in, down onto a chair, up again and out", () => {
    const seen = new Map<number, string[]>();
    const { guests, nextId } = watch(7, 400, (state) => {
      for (const { id, activity } of state.guests) {
        const kinds = seen.get(id) ?? [];
        if (kinds[kinds.length - 1] !== activity.kind) seen.set(id, [...kinds, activity.kind]);
      }
    });
    const staying = new Set(guests.map(({ id }) => id));
    const finished = [...seen].filter(([id]) => !staying.has(id));
    expect(finished.length).toBeGreaterThan(20);
    expect(nextId - 1).toBe(finished.length + staying.size);
    for (const [, kinds] of finished) expect(kinds).toEqual(["arriving", "sittingDown", "seated", "gettingUp", "leaving"]);
  });

  it("does the same thing every time from the same seed", () => {
    const [a, b, other] = [watch(3, 60, () => {}), watch(3, 60, () => {}), watch(4, 60, () => {})];
    expect(a.guests).toEqual(b.guests);
    expect(a.guests).not.toEqual(other.guests);
  });

  it("moves people and chairs smoothly between steps", () => {
    watch(5, 120, ({ guests }, before) => {
      for (const to of guests) {
        const from = before.guests.find(({ id }) => id === to.id);
        if (!from) continue;
        expect(gap(from.position, blendGuest(from, to, 0.5).position)).toBeLessThan(0.03);
        if (from.chair !== undefined && to.chair !== undefined) expect(Math.abs(from.chair - to.chair)).toBeLessThan(0.05);
      }
    });
  });
});

describe("refurnish", () => {
  it("starts again with new guests who use only the seats there now", () => {
    const before = watch(2, 60, () => {});
    expect(before.guests.length).toBeGreaterThan(0);
    const layout = furnish(["table", 6, 3], ["chair", 6, 4], ["kitchen", 3, 5]);
    let state = refurnish(before, layout, createFloor(layout));
    expect(state.guests).toEqual([]);
    const used = new Set<number>();
    for (let tick = 0; tick < 60 / TICK; tick++) {
      state = stepCafe(state, TICK);
      for (const guest of state.guests) {
        expect(guest.id).toBeGreaterThanOrEqual(before.nextId);
        if (guest.activity.kind === "seated") used.add(seatOf(guest)!.id);
      }
    }
    expect([...used]).toEqual([2]);
  });
});

describe("blendGuest", () => {
  const guest = watch(1, 5, () => {}).guests[0];

  it("turns the short way round", () => {
    expect(blendGuest({ ...guest, yaw: 3 }, { ...guest, yaw: -3 }, 0.5).yaw).toBeCloseTo(Math.PI);
  });

  it("blends within a clip but not across a restart", () => {
    const posed = (clip: string, cycle: number): Guest => ({ ...guest, pose: { clip, cycle } });
    expect(blendGuest(posed("idle", 1), posed("idle", 1.02), 0.5).pose.cycle).toBeCloseTo(1.01);
    expect(blendGuest(posed("sit", 0.99), posed("sit", 0.01), 0.4).pose.cycle).toBe(0.99);
    expect(blendGuest(posed("walk", 7.3), posed("idle", 0), 0.6).pose).toEqual({ clip: "idle", cycle: 0 });
  });
});
