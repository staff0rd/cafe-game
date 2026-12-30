import { Group, Raycaster, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { furnish } from "../cafe/furnish";
import { CafeDrawing, tileInSight } from "./cafe";

const above = (x: number, z: number): Raycaster => new Raycaster(new Vector3(x, 10, z), new Vector3(0, -1, 0));

describe("CafeDrawing", () => {
  it("keeps up with pieces added, moved and sold, and a bigger room", () => {
    const scene = new Group();
    const drawing = new CafeDrawing(scene);
    const layout = furnish(["plant", 2, 2], ["table", 5, 3]);
    drawing.show(layout);
    expect(scene.children).toHaveLength(3);
    expect(drawing.pieceInSight(above(5, 3))).toBe(2);

    drawing.show({ ...layout, cols: 11, pieces: [{ ...layout.pieces[1], c: 9 }] });
    expect(scene.children).toHaveLength(2);
    expect(drawing.pieceInSight(above(5, 3))).toBeUndefined();
    expect(drawing.pieceInSight(above(9, 3))).toBe(2);
  });

  it("leaves out the piece being moved", () => {
    const drawing = new CafeDrawing(new Group());
    drawing.show(furnish(["table", 5, 3]), 1);
    expect(drawing.pieceInSight(above(5, 3))).toBeUndefined();
  });

  it("moves only the chairs in use away from their tables", () => {
    const drawing = new CafeDrawing(new Group());
    drawing.show(furnish(["table", 4, 3], ["chair", 4, 4], ["chair", 1, 1]));
    drawing.moveChairs(new Map([[2, 1.4]]));
    expect(drawing.pieceInSight(above(4, 4.4))).toBe(2);
    drawing.moveChairs(new Map());
    expect(drawing.pieceInSight(above(4, 4.4))).toBeUndefined();
    expect(drawing.pieceInSight(above(1, 1))).toBe(3);
  });
});

describe("tileInSight", () => {
  it("finds the tile, even outside the room", () => {
    expect(tileInSight(above(3.4, 2.6))).toEqual({ c: 3, r: 3 });
    expect(tileInSight(above(-4, 2))).toEqual({ c: -4, r: 2 });
  });
});
