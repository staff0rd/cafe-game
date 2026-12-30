import type { Object3D } from "three";
import type { Floor } from "../cafe/floor";
import type { Layout } from "../cafe/layout";
import { headingAt, seatPoint, TUCKED_CHAIR } from "../three/seating";
import { pieceModel } from "./furniture";
import { buildRoom } from "./room";

/** Draws a layout, and returns a function that moves its chairs: each seat's distance from its table, tucked in if not given. */
export function drawCafe(scene: Object3D, layout: Layout, { seats }: Floor): (chairs: ReadonlyMap<number, number>) => void {
  scene.add(buildRoom(layout));
  const models = new Map(
    layout.pieces.map(({ id, type, c, r, rot }) => {
      const model = pieceModel(type);
      model.position.set(c, 0, r);
      model.rotation.y = (rot * Math.PI) / 2;
      scene.add(model);
      return [id, model];
    }),
  );
  for (const seat of seats) models.get(seat.id)!.rotation.y = headingAt(seat, { out: -1, across: 0 });
  return (chairs) => {
    for (const seat of seats) {
      const { x, z } = seatPoint(seat, { out: chairs.get(seat.id) ?? TUCKED_CHAIR, across: 0 });
      models.get(seat.id)!.position.set(x, 0, z);
    }
  };
}
