import { describe, expect, it } from "vitest";
import { Builder } from "./builder";
import { type Business, EXPANSION, newBusiness, SHOP } from "./business";
import { furnish } from "./furnish";

const starting = (business: Partial<Business> = {}): Builder =>
  new Builder({ ...newBusiness(), cash: 1000, layout: furnish(["table", 4, 3], ["chair", 4, 4]), nextPieceId: 3, ...business });
const pieces = ({ business }: Builder) => business.layout.pieces;

describe("Builder", () => {
  it("buys a piece where it is put, and keeps another in hand", () => {
    const builder = starting();
    builder.take("chair");
    builder.aim({ c: 3, r: 3 });
    builder.use();
    expect(pieces(builder)[2]).toEqual({ id: 3, type: "chair", c: 3, r: 3, rot: 0 });
    expect(builder.business.cash).toBe(1000 - SHOP.chair.cost);
    expect(builder.floor.seats).toHaveLength(2);
    expect(builder.held).toMatchObject({ id: 4, type: "chair" });
    expect(builder.moving).toBe(false);
  });

  it("says why a piece can't go somewhere, and charges nothing for trying", () => {
    const builder = starting();
    builder.take("plant");
    builder.aim({ c: 4, r: 3 });
    expect(builder.notice).toEqual({ text: "Something is already here", bad: true });
    builder.use();
    expect(pieces(builder)).toHaveLength(2);
    expect(builder.business.cash).toBe(1000);
    builder.aim({ c: 7, r: 1 });
    expect(builder.notice?.bad).toBe(false);
  });

  it("stops when the cash runs out", () => {
    const builder = starting({ cash: 70 });
    builder.take("plant");
    builder.use();
    expect(builder.business.cash).toBe(25);
    expect(builder.held).toBeUndefined();
    builder.take("plant");
    expect(builder.held).toBeUndefined();
  });

  it("puts a piece back when it is taken again or cancelled", () => {
    const builder = starting();
    builder.take("lamp");
    builder.take("lamp");
    expect(builder.held).toBeUndefined();
    builder.take("lamp");
    builder.cancel();
    expect(builder.held).toBeUndefined();
    expect(builder.business.cash).toBe(1000);
  });

  it("moves a chosen piece for nothing, and leaves it alone when cancelled", () => {
    const builder = starting();
    builder.pick(2);
    builder.move();
    expect(builder.moving).toBe(true);
    builder.aim({ c: 5, r: 3 });
    builder.turn();
    builder.cancel();
    expect(pieces(builder)[1]).toMatchObject({ c: 4, r: 4, rot: 0 });
    builder.pick(2);
    builder.move();
    builder.aim({ c: 5, r: 3 });
    builder.turn();
    builder.use();
    expect(pieces(builder)).toHaveLength(2);
    expect(pieces(builder)[1]).toMatchObject({ id: 2, c: 5, r: 3, rot: 1 });
    expect(builder.floor.seats[0].side).toEqual({ x: 1, z: 0 });
    expect(builder.business.cash).toBe(1000);
    expect(builder.held).toBeUndefined();
  });

  it("turns a chosen piece, unless nobody could use it that way", () => {
    const builder = starting({ layout: furnish(["coffee", 8, 3, 0]) });
    builder.pick(1);
    builder.turn();
    expect(pieces(builder)[0].rot).toBe(0);
    expect(builder.notice?.bad).toBe(true);
    const free = starting({ layout: furnish(["coffee", 4, 3]) });
    free.pick(1);
    free.turn();
    expect(pieces(free)[0].rot).toBe(1);
    expect(free.picked?.rot).toBe(1);
  });

  it("sells a chosen piece for half its cost", () => {
    const builder = starting();
    builder.pick(1);
    builder.sell();
    expect(builder.business.cash).toBe(1040);
    expect(pieces(builder).map(({ id }) => id)).toEqual([2]);
    expect(builder.floor.seats).toEqual([]);
    expect(builder.picked).toBeUndefined();
  });

  it("makes the room bigger up to a limit, opening up new tiles", () => {
    const builder = starting({ cash: 5000 });
    builder.take("plant");
    builder.aim({ c: 9, r: 3 });
    expect(builder.refusal).toBe("Outside the room");
    builder.expand();
    expect(builder.refusal).toBeUndefined();
    builder.expand();
    builder.expand();
    expect(builder.business.layout.cols).toBe(EXPANSION.mostCols);
    expect(builder.business.cash).toBe(5000 - 2 * EXPANSION.cost);
  });

  it("does not make the room bigger without the cash", () => {
    const builder = starting({ cash: EXPANSION.cost - 1 });
    builder.expand();
    expect(builder.business.layout.cols).toBe(9);
  });

  it("keeps the tile chosen by keyboard inside the room", () => {
    const builder = starting();
    builder.step(-100, 100);
    expect(builder.tile).toEqual({ c: 0, r: 6 });
    builder.step(4, -3);
    expect(builder.notice?.text).toContain("Table");
    builder.use();
    expect(builder.picked?.id).toBe(1);
  });
});
