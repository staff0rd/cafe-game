import { type Floor, createFloor, drawnUp } from "./floor";
import { DOOR, isInside, type Layout, type Piece } from "./layout";

/** The layout with a piece added, or put somewhere else if it is already there. */
export function withPiece(layout: Layout, piece: Piece): Layout {
  const known = layout.pieces.some(({ id }) => id === piece.id);
  return { ...layout, pieces: known ? layout.pieces.map((other) => (other.id === piece.id ? piece : other)) : [...layout.pieces, piece] };
}

/** Chairs at a table that nobody can sit on, and benches nobody can work at. */
function cutOff(layout: Layout, { seats, stations }: Floor): Set<number> {
  const usable = new Set([...seats, ...stations].map(({ id }) => id));
  const needed = layout.pieces.filter((piece) => piece.type === "coffee" || piece.type === "kitchen" || drawnUp(layout, piece));
  return new Set(needed.map(({ id }) => id).filter((id) => !usable.has(id)));
}

/** Why a new or moved piece can't stand where it says, or undefined when it can. */
export function whyNot(layout: Layout, floor: Floor, piece: Piece): string | undefined {
  if (!isInside(layout, piece)) return "Outside the room";
  if (layout.pieces.some(({ id, c, r }) => id !== piece.id && c === piece.c && r === piece.r)) return "Something is already here";
  if (piece.c === DOOR.c && piece.r === DOOR.r) return "Keep the doorway clear";
  const trial = withPiece(layout, piece);
  const after = cutOff(trial, createFloor(trial));
  if (after.has(piece.id)) {
    return piece.type === "chair" ? "Nobody could get to this chair and pull it out" : "Nobody could get to the front of this bench to work";
  }
  const before = cutOff(layout, floor);
  return [...after].some((id) => !before.has(id)) ? "This would block the way to a seat or bench" : undefined;
}
