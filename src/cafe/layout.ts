/** One tile is one unit, and tile (c, r) has its centre at x = c, z = r. Nothing here draws. */
export type PieceType = "table" | "chair" | "coffee" | "kitchen" | "plant" | "lamp";

export interface Piece {
  id: number;
  type: PieceType;
  c: number;
  r: number;
  /** Quarter turns from facing +z towards +x. */
  rot: 0 | 1 | 2 | 3;
}

export interface Layout {
  cols: number;
  rows: number;
  pieces: readonly Piece[];
}

/** The tile inside the doorway, which is in the left wall. */
export const DOOR = { c: 0, r: 5 } as const;
export const DOORWAY_HALF = 0.46;
export const WALL_THICKNESS = 0.16;

/** The pavement round the room is laid in whole slabs, starting a unit outside it. */
export const PAVING = { slab: 0.8, margin: 1, top: -0.15 } as const;

export function pavingSlabs({ cols, rows }: Pick<Layout, "cols" | "rows">): { across: number; deep: number } {
  return { across: Math.ceil((cols + 2.2) / PAVING.slab), deep: Math.ceil((rows + 2.2) / PAVING.slab) };
}

const TURNS = [
  { c: 0, r: 1 },
  { c: 1, r: 0 },
  { c: 0, r: -1 },
  { c: -1, r: 0 },
] as const;

/** The tile someone stands on to use a piece from the front. */
export function tileInFront({ c, r, rot }: Piece): { c: number; r: number } {
  return { c: c + TURNS[rot].c, r: r + TURNS[rot].r };
}

export function isInside({ cols, rows }: Pick<Layout, "cols" | "rows">, { c, r }: Pick<Piece, "c" | "r">): boolean {
  return c >= 0 && r >= 0 && c < cols && r < rows;
}

/** The table a chair is drawn up to: the one it faces, or else the first it touches. */
export function tableBeside({ pieces }: Pick<Layout, "pieces">, chair: Piece): Piece | undefined {
  for (let turn = 0; turn < TURNS.length; turn++) {
    const { c, r } = TURNS[(chair.rot + turn) % TURNS.length];
    const table = pieces.find((piece) => piece.type === "table" && piece.c === chair.c + c && piece.r === chair.r + r);
    if (table) return table;
  }
  return undefined;
}

const STARTING_PIECES: readonly (readonly [type: PieceType, c: number, r: number])[] = [
  ["coffee", 3, 0],
  ["kitchen", 6, 0],
  ["table", 3, 3],
  ["chair", 2, 3],
  ["chair", 4, 3],
  ["chair", 3, 4],
  ["table", 7, 3],
  ["chair", 6, 3],
  ["chair", 7, 4],
  ["table", 4, 6],
  ["chair", 3, 6],
  ["chair", 5, 6],
  ["plant", 0, 0],
  ["lamp", 8, 0],
];

export const STARTING_LAYOUT: Layout = {
  cols: 9,
  rows: 7,
  pieces: STARTING_PIECES.map(([type, c, r], index) => ({ id: index + 1, type, c, r, rot: 0 })),
};
