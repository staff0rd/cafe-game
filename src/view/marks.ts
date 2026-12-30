import {
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  type Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
} from "three";
import type { Builder, Tile } from "../cafe/builder";
import { isInside, type Layout, type PieceType } from "../cafe/layout";
import { standModel } from "./cafe";
import { pieceModel } from "./furniture";

const PAD_HEIGHT = 0.02;
const GHOST_LIFT = 0.06;

function pad(color: number, opacity = 0.6): Mesh {
  return new Mesh(new BoxGeometry(0.98, 0.03, 0.98), new MeshBasicMaterial({ color, transparent: true, opacity }));
}

function gridLines({ cols, rows }: Layout): BufferGeometry {
  const [y, edge] = [0.012, 0.5];
  const points: number[] = [];
  for (let c = 1; c < cols; c++) points.push(c - edge, y, -edge, c - edge, y, rows - edge);
  for (let r = 1; r < rows; r++) points.push(-edge, y, r - edge, cols - edge, y, r - edge);
  return new BufferGeometry().setAttribute("position", new Float32BufferAttribute(points, 3));
}

/** The grid, the piece about to be put down, and the pads under it and the chosen piece. */
export class BuildMarks {
  private readonly good = pad(0x2f9a74);
  private readonly poor = pad(0xc7302b);
  private readonly chosen = pad(0xf2b134);
  private readonly stepped = pad(0xfff3dc, 0.45);
  private readonly grid = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ color: 0xfff3dc, transparent: true, opacity: 0.5 }));
  private gridSize = "";
  private ghost?: { type: PieceType; model: Group };

  constructor(private readonly scene: Object3D) {
    scene.add(this.good, this.poor, this.chosen, this.stepped, this.grid);
  }

  show({ business: { layout }, held, refusal, picked, stepping, tile }: Builder): void {
    const size = `${layout.cols}x${layout.rows}`;
    if (size !== this.gridSize) {
      this.gridSize = size;
      this.grid.geometry.dispose();
      this.grid.geometry = gridLines(layout);
    }
    this.grid.visible = held !== undefined || stepping;
    const shown = held && isInside(layout, held) ? held : undefined;
    this.lay(this.good, refusal ? undefined : shown);
    this.lay(this.poor, refusal ? shown : undefined);
    this.lay(this.chosen, picked);
    this.lay(this.stepped, stepping && !held && !picked ? tile : undefined);

    if (this.ghost && this.ghost.type !== shown?.type) {
      this.scene.remove(this.ghost.model);
      this.ghost = undefined;
    }
    if (!shown) return;
    if (!this.ghost) {
      const model = pieceModel(shown.type);
      model.position.y = GHOST_LIFT;
      this.scene.add(model);
      this.ghost = { type: shown.type, model };
    }
    standModel(this.ghost.model, layout, shown);
  }

  private lay(mark: Mesh, tile: Tile | undefined): void {
    mark.visible = tile !== undefined;
    if (tile) mark.position.set(tile.c, PAD_HEIGHT, tile.r);
  }
}
