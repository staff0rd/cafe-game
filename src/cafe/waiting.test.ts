import { describe, expect, it } from "vitest";
import { seatOf } from "./shift";
import { STARTING_STAFF } from "./staff";
import { watchDay } from "./watch";

describe("a busy day", () => {
  // Guests in seeds 4, 5 and 25 have met someone getting up in the way of someone else.
  it.each([4, 5, 25, 31])("never seats two guests on one chair, and lets everyone out (seed %i)", { timeout: 60_000 }, (seed) => {
    const staff = [...STARTING_STAFF, { id: 9, role: "waiter" as const, name: "Tom", look: 52 }];
    const day = watchDay(seed, { reputation: 5, staff }, ({ guests }) => {
      const taken = guests.flatMap((guest) => seatOf(guest)?.id ?? []);
      expect(new Set(taken).size).toBe(taken.length);
    });
    expect(day.guests).toEqual([]);
  });
});
