import { describe, expect, it } from "vitest";
import { BODY_WIDTH, type Flat } from "../three/avoidance";
import { CHAIR, seatPoint, TABLE_RADIUS, TUCKED_CHAIR } from "../three/seating";
import type { Day } from "./day";
import { outdoors } from "./floor";
import { DOOR, DOORWAY_HALF, STARTING_LAYOUT } from "./layout";
import { type Guest, seatOf } from "./shift";
import { type StaffMember, STARTING_STAFF } from "./staff";
import { apart, type Walker } from "./walking";
import { watchDay } from "./watch";

const boxGap = ({ x, z }: Flat, centre: Flat, halfX: number, halfZ: number): number =>
  Math.hypot(Math.max(0, Math.abs(x - centre.x) - halfX), Math.max(0, Math.abs(z - centre.z) - halfZ));

/** From the front of the seat to the outside of the back. */
const CHAIR_DEPTH = CHAIR.depth + CHAIR.back;
/** Half the depth of a body, so nothing overlaps even someone squeezing past sideways. */
const BODY = 0.2;

const seatInUse = (guest: Guest) => (guest.activity.kind === "arriving" ? undefined : seatOf(guest));

function gapToFurniture({ position }: Walker, { guests, floor }: Day, using?: ReturnType<typeof seatOf>): number {
  let nearest = Infinity;
  for (const { id, type, c, r } of STARTING_LAYOUT.pieces) {
    const centre = { x: c, z: r };
    if (type === "coffee" || type === "kitchen") nearest = Math.min(nearest, boxGap(position, centre, 0.5, 0.5));
    if (type === "plant" || type === "lamp") nearest = Math.min(nearest, apart(position, centre) - 0.2);
    if (type === "table" && !(using?.centre.x === c && using.centre.z === r)) nearest = Math.min(nearest, apart(position, centre) - TABLE_RADIUS);
    if (type === "chair" && using?.id !== id) {
      const seat = floor.seats.find((option) => option.id === id)!;
      const out = guests.find((other) => other.chair !== undefined && seatOf(other)?.id === id)?.chair ?? TUCKED_CHAIR;
      const middle = seatPoint(seat, { out: out + CHAIR.back / 2, across: 0 });
      const along = Math.abs(seat.side.x) === 1;
      const [halfX, halfZ] = along ? [CHAIR_DEPTH / 2, CHAIR.width / 2] : [CHAIR.width / 2, CHAIR_DEPTH / 2];
      nearest = Math.min(nearest, boxGap(position, middle, halfX, halfZ));
    }
  }
  return nearest;
}

const secondWaiter: StaffMember = { id: 9, role: "waiter", name: "Tom", look: 52 };

describe("a busy day", () => {
  it.each([1, 2, 3, 4, 5, 6])("never has anyone walk through furniture, walls or each other (seed %i)", { timeout: 60_000 }, (seed) => {
    let [people, furniture] = [Infinity, Infinity];
    watchDay(seed, { reputation: 5, staff: [...STARTING_STAFF, secondWaiter] }, (day, before) => {
      const everyone = [...day.guests, ...day.staff];
      everyone.forEach((person, index) => {
        for (const other of everyone.slice(index + 1)) people = Math.min(people, apart(person.position, other.position));
      });
      for (const worker of day.staff) furniture = Math.min(furniture, gapToFurniture(worker, day));
      for (const guest of day.guests) {
        furniture = Math.min(furniture, gapToFurniture(guest, day, seatInUse(guest)));
        const was = before.guests.find(({ id }) => id === guest.id);
        if (was && outdoors(STARTING_LAYOUT, was.position) !== outdoors(STARTING_LAYOUT, guest.position)) {
          expect(Math.abs(guest.position.z - DOOR.r)).toBeLessThan(DOORWAY_HALF - BODY);
        }
      }
    });
    expect(people).toBeGreaterThan(BODY_WIDTH - 1e-6);
    expect(furniture).toBeGreaterThan(BODY);
  });
});
