import { describe, expect, it } from "vitest";
import { approachOf } from "../three/seating";
import { createFloor, outdoors } from "./floor";
import { furnish } from "./furnish";
import { type PieceType, STARTING_LAYOUT } from "./layout";

describe("the starting layout", () => {
  const floor = createFloor(STARTING_LAYOUT);

  it("has a usable seat for every chair", () => {
    const chairs = STARTING_LAYOUT.pieces.filter(({ type }) => type === "chair");
    expect(floor.seats.map(({ id }) => id)).toEqual(chairs.map(({ id }) => id));
  });

  it("has a clear way from the pavement to every seat and back out", () => {
    for (const seat of floor.seats) {
      const approach = approachOf(seat);
      for (const [from, to] of [[floor.arrival, approach], [approach, floor.exit]]) {
        const route = floor.route(from, to)!;
        expect(route[route.length - 1]).toEqual(to);
        [from, ...route].slice(1).forEach((turn, index) => expect(floor.clear([from, ...route][index], turn)).toBe(true));
      }
    }
  });

  it("lets people through the doorway but not the walls", () => {
    expect(floor.clear({ x: -1.08, z: 5 }, { x: 0.5, z: 5 })).toBe(true);
    expect(floor.clear({ x: -1.08, z: 6 }, { x: 0.5, z: 6 })).toBe(false);
    expect(floor.clear({ x: 1, z: 6 }, { x: 1, z: 7.5 })).toBe(false);
    expect(outdoors(STARTING_LAYOUT, floor.arrival)).toBe(true);
    expect(outdoors(STARTING_LAYOUT, { x: 0, z: 5 })).toBe(false);
  });

  it("keeps people off every piece", () => {
    for (const { c, r } of STARTING_LAYOUT.pieces) expect(floor.open({ x: c, z: r })).toBe(false);
  });
});

describe("createFloor", () => {
  it("goes round furniture in the way", () => {
    const floor = createFloor(furnish(["kitchen", 4, 2], ["kitchen", 4, 3], ["kitchen", 4, 4]));
    const [from, to] = [{ x: 2, z: 3 }, { x: 6, z: 3 }];
    expect(floor.clear(from, to)).toBe(false);
    expect(floor.route(from, to)!.length).toBeGreaterThan(1);
  });

  it("finds no way into somewhere closed off", () => {
    const wall = Array.from({ length: 7 }, (_, r): [PieceType, number, number] => ["kitchen", 4, r]);
    const floor = createFloor(furnish(...wall, ["table", 7, 3], ["chair", 7, 4]));
    expect(floor.route({ x: 2, z: 3 }, { x: 6, z: 3 })).toBeUndefined();
    expect(floor.seats).toEqual([]);
  });

  it("goes round people when asked to", () => {
    const floor = createFloor(furnish());
    const [from, to, someone] = [{ x: 2, z: 3 }, { x: 6, z: 3 }, { x: 4, z: 3 }];
    expect(floor.route(from, to)).toEqual([to]);
    expect(floor.route(from, to, [someone])!.length).toBeGreaterThan(1);
  });

  it("offers only chairs beside a table with room to pull them out", () => {
    expect(createFloor(furnish(["chair", 4, 3])).seats).toEqual([]);
    expect(createFloor(furnish(["table", 4, 3], ["chair", 4, 4])).seats).toHaveLength(1);
    expect(createFloor(furnish(["table", 4, 3], ["chair", 4, 4], ["plant", 4, 5])).seats).toEqual([]);
    expect(createFloor(furnish(["table", 7, 3], ["chair", 8, 3])).seats).toEqual([]);
  });

  it("walks round a chair on whichever side has room", () => {
    const [seat] = createFloor(furnish(["table", 4, 6], ["chair", 3, 6])).seats;
    expect(seat.round).toBe(-1);
  });

  it("does not count on getting to a seat through whoever is working at a bench", () => {
    const wall = [0, 2, 3, 4, 5, 6].map((r): [PieceType, number, number] => ["plant", 4, r]);
    const seats = (...more: Parameters<typeof furnish>) => createFloor(furnish(...wall, ["table", 7, 3], ["chair", 7, 4], ...more)).seats;
    expect(seats()).toHaveLength(1);
    expect(seats(["coffee", 3, 1, 1])).toEqual([]);
    // Whoever works there stands close enough to the bench to leave room behind them.
    expect(createFloor(furnish(["coffee", 3, 0], ["table", 3, 3], ["chair", 3, 2])).seats).toHaveLength(1);
  });

  it("offers a place to work only at benches with their front free", () => {
    const stations = (...pieces: Parameters<typeof furnish>) => createFloor(furnish(...pieces)).stations;
    expect(stations(["coffee", 4, 0])).toEqual([{ id: 1, at: { x: 4, z: 0.71 } }]);
    expect(stations(["coffee", 4, 3, 1])).toEqual([{ id: 1, at: { x: 4.71, z: 3 } }]);
    expect(stations(["coffee", 4, 0, 2])).toEqual([]);
    expect(stations(["kitchen", 4, 0], ["plant", 4, 1])).toEqual([]);
  });
});
