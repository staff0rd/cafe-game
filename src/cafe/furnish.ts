import type { Layout, Piece, PieceType } from "./layout";

type Furnishing = readonly [type: PieceType, c: number, r: number, rot?: Piece["rot"]];

/** A room for tests, its pieces numbered from 1. */
export function furnish(...pieces: Furnishing[]): Layout {
  return { cols: 9, rows: 7, pieces: pieces.map(([type, c, r, rot = 0], index) => ({ id: index + 1, type, c, r, rot })) };
}
