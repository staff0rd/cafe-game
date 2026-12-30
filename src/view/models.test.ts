import { Box3, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { type PieceType, STARTING_LAYOUT } from "../cafe/layout";
import { TABLE_RADIUS } from "../three/seating";
import { pieceModel } from "./furniture";
import { buildRoom } from "./room";

const sizeOf = (type: PieceType): Box3 => new Box3().setFromObject(pieceModel(type), true);

describe("pieceModel", () => {
  it.each(["table", "chair", "coffee", "kitchen", "plant", "lamp"] as const)("stands a %s on the floor, within its tile", (type) => {
    const { min, max } = sizeOf(type);
    expect(min.y).toBeCloseTo(0, 1);
    for (const edge of [-min.x, -min.z, max.x, max.z]) expect(edge).toBeLessThanOrEqual(0.52);
  });

  it("draws tables the size people walk round", () => {
    expect(sizeOf("table").getSize(new Vector3()).x / 2).toBeCloseTo(TABLE_RADIUS, 1);
  });
});

describe("buildRoom", () => {
  it("grows with the layout", () => {
    const widthAt = (cols: number) => new Box3().setFromObject(buildRoom({ ...STARTING_LAYOUT, cols })).getSize(new Vector3()).x;
    expect(widthAt(13)).toBeGreaterThan(widthAt(9) + 3);
  });
});
