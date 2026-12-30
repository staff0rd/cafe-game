import { describe, expect, it } from "vitest";
import { createFloor } from "./floor";
import { furnish } from "./furnish";
import type { Layout, Piece, PieceType } from "./layout";
import { whyNot } from "./placement";

const ID = 99;
const adding = (layout: Layout, type: PieceType, c: number, r: number, rot: Piece["rot"] = 0) =>
  whyNot(layout, createFloor(layout), { id: ID, type, c, r, rot });
const moving = (layout: Layout, id: number, to: Partial<Piece>) =>
  whyNot(layout, createFloor(layout), { ...layout.pieces.find((piece) => piece.id === id)!, ...to });

const BLOCKS = "This would block the way to a seat or bench";
const NO_CHAIR = "Nobody could get to this chair and pull it out";
const NO_BENCH = "Nobody could get to the front of this bench to work";

describe("whyNot", () => {
  it("keeps pieces in the room, off each other and out of the doorway", () => {
    const layout = furnish(["plant", 4, 3]);
    for (const [c, r] of [[-1, 3], [9, 3], [4, -1], [4, 7]]) expect(adding(layout, "table", c, r)).toBe("Outside the room");
    expect(adding(layout, "lamp", 4, 3)).toBe("Something is already here");
    expect(adding(layout, "plant", 0, 5)).toBe("Keep the doorway clear");
    expect(adding(layout, "plant", 5, 3)).toBeUndefined();
  });

  it("allows four chairs round a table with room to pull them out", () => {
    let layout = furnish(["table", 4, 3]);
    for (const [c, r] of [[4, 4], [5, 3], [4, 2], [3, 3]]) {
      expect(adding(layout, "chair", c, r)).toBeUndefined();
      layout = { ...layout, pieces: [...layout.pieces, { id: 10 + layout.pieces.length, type: "chair", c, r, rot: 0 }] };
    }
    expect(createFloor(layout).seats).toHaveLength(4);
  });

  it("refuses a chair with its back to a wall, but not one away from any table", () => {
    const layout = furnish(["table", 7, 3]);
    expect(adding(layout, "chair", 8, 3)).toBe(NO_CHAIR);
    expect(adding(layout, "chair", 2, 3)).toBeUndefined();
  });

  it("refuses pieces that leave no room to use a chair", () => {
    const layout = furnish(["table", 4, 3], ["chair", 4, 4]);
    expect(adding(layout, "plant", 4, 5)).toBe(BLOCKS);
    expect(adding(layout, "plant", 4, 6)).toBeUndefined();
  });

  it("refuses a bench facing a wall or another piece, and pieces in front of a bench", () => {
    const layout = furnish(["coffee", 4, 0]);
    expect(adding(layout, "kitchen", 6, 0, 2)).toBe(NO_BENCH);
    expect(adding(layout, "kitchen", 3, 0, 1)).toBe(NO_BENCH);
    expect(adding(layout, "kitchen", 6, 0)).toBeUndefined();
    expect(adding(layout, "plant", 4, 1)).toBe(BLOCKS);
    expect(moving(layout, 1, { rot: 2 })).toBe(NO_BENCH);
  });

  it("refuses the last gap in a wall of pieces that seats are behind", () => {
    const wall = [0, 1, 2, 3, 4, 5].map((r) => ["plant", 3, r] as const);
    const layout = furnish(["table", 6, 3], ["chair", 6, 4], ...wall);
    expect(adding(layout, "plant", 3, 6)).toBe(BLOCKS);
    expect(adding(furnish(...wall), "plant", 3, 6)).toBeUndefined();
  });

  it("lets a piece move or turn where it already stands", () => {
    const layout = furnish(["table", 4, 3], ["chair", 4, 4]);
    expect(moving(layout, 1, {})).toBeUndefined();
    expect(moving(layout, 2, { rot: 1 })).toBeUndefined();
    expect(moving(layout, 1, { c: 6 })).toBeUndefined();
  });

  it("does not blame a piece for a seat that was already cut off", () => {
    const layout = furnish(["table", 7, 3], ["chair", 8, 3]);
    expect(adding(layout, "plant", 2, 2)).toBeUndefined();
  });
});
