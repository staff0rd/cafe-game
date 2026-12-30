import { describe, expect, it } from "vitest";
import { seatOf } from "./guests";
import { gap, TICK, watch } from "./watch";

describe("guests", () => {
  it.each([1, 2, 3, 4])("never seats two guests on one chair or leaves anyone stuck (seed %i)", { timeout: 60_000 }, (seed) => {
    const still = new Map<number, number>();
    let longest = 0;
    watch(seed, 600, ({ guests }, before) => {
      const taken = guests.flatMap((guest) => seatOf(guest)?.id ?? []);
      expect(new Set(taken).size).toBe(taken.length);
      for (const guest of guests) {
        const was = before.guests.find(({ id }) => id === guest.id);
        const stopped = was && guest.activity.kind !== "seated" && was.pose.cycle === guest.pose.cycle && gap(was.position, guest.position) === 0;
        const waiting = stopped || (guest.pose.clip === "idle" && guest.activity.kind !== "sittingDown" && guest.activity.kind !== "gettingUp");
        still.set(guest.id, waiting ? (still.get(guest.id) ?? 0) + TICK : 0);
        longest = Math.max(longest, still.get(guest.id)!);
      }
    });
    expect(longest).toBeLessThan(8);
  });
});
