import { type Group, InstancedMesh, Mesh, type Object3D, Plane, type Raycaster, Vector3 } from "three";
import { drawnUp } from "../cafe/floor";
import type { Layout, Piece } from "../cafe/layout";
import { headingAt, type Seat, seatPoint, TUCKED_CHAIR } from "../three/seating";
import { pieceModel } from "./furniture";
import { buildRoom } from "./room";

const FLOOR = new Plane(new Vector3(0, 1, 0), 0);

function setDown(model: Object3D, { c, r, rot }: Piece, seat?: Seat, out = TUCKED_CHAIR): void {
  const { x, z } = seat ? seatPoint(seat, { out, across: 0 }) : { x: c, z: r };
  model.position.set(x, model.position.y, z);
  model.rotation.y = seat ? headingAt(seat, { out: -1, across: 0 }) : (rot * Math.PI) / 2;
}

function placeAtTable(layout: Pick<Layout, "pieces">, piece: Piece): Seat | undefined {
  const place = drawnUp(layout, piece);
  return place && { ...place, round: 1 };
}

/** Stands a model where a piece would go, with a chair tucked under the table it touches. */
export function standModel(model: Object3D, layout: Pick<Layout, "pieces">, piece: Piece): void {
  setDown(model, piece, placeAtTable(layout, piece));
}

/** The tile someone looking along this line is pointing at, which may be outside the room. */
export function tileInSight({ ray }: Raycaster): Pick<Piece, "c" | "r"> | undefined {
  const point = ray.intersectPlane(FLOOR, new Vector3());
  return point ? { c: Math.round(point.x), r: Math.round(point.z) } : undefined;
}

function discard(room: Group): void {
  room.traverse((object) => {
    if (object instanceof Mesh) object.geometry.dispose();
    if (object instanceof InstancedMesh) object.dispose();
  });
}

/** Draws a layout, keeping up with changes to it. */
export class CafeDrawing {
  private room?: Group;
  private size = "";
  private readonly models = new Map<number, Group>();
  private chairs: { piece: Piece; seat: Seat }[] = [];

  constructor(private readonly scene: Object3D) {}

  /** Leaves out the piece being moved. */
  show(layout: Layout, moving?: number): void {
    const size = `${layout.cols}x${layout.rows}`;
    if (size !== this.size) {
      if (this.room) {
        this.scene.remove(this.room);
        discard(this.room);
      }
      this.size = size;
      this.scene.add((this.room = buildRoom(layout)));
    }
    const staying = new Set(layout.pieces.map(({ id }) => id));
    for (const [id, model] of this.models) {
      if (staying.has(id)) continue;
      this.scene.remove(model);
      this.models.delete(id);
    }
    this.chairs = [];
    for (const piece of layout.pieces) {
      let model = this.models.get(piece.id);
      if (!model) {
        model = pieceModel(piece.type);
        this.models.set(piece.id, model);
        this.scene.add(model);
      }
      model.visible = piece.id !== moving;
      const seat = placeAtTable(layout, piece);
      setDown(model, piece, seat);
      if (seat) this.chairs.push({ piece, seat });
    }
  }

  /** Moves the chairs in use to these distances from their tables, and tucks in the rest. */
  moveChairs(distances: ReadonlyMap<number, number>): void {
    for (const { piece, seat } of this.chairs) setDown(this.models.get(piece.id)!, piece, seat, distances.get(piece.id));
  }

  /** The nearest piece someone looking along this line is pointing at. */
  pieceInSight(sight: Raycaster): number | undefined {
    let nearest: { id: number; distance: number } | undefined;
    for (const [id, model] of this.models) {
      if (!model.visible) continue;
      model.updateMatrixWorld();
      const [hit] = sight.intersectObject(model, true);
      if (hit && (!nearest || hit.distance < nearest.distance)) nearest = { id, distance: hit.distance };
    }
    return nearest?.id;
  }
}
