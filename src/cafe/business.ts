import { type Layout, type Piece, type PieceType, STARTING_LAYOUT } from "./layout";
import { withPiece } from "./placement";
import { type StaffMember, STARTING_STAFF } from "./staff";

/** Everything the player owns and keeps from day to day. Changes make a new one. */
export interface Business {
  day: number;
  cash: number;
  /** One to five stars. */
  reputation: number;
  layout: Layout;
  nextPieceId: number;
  staff: readonly StaffMember[];
}

export const SHOP: Record<PieceType, { name: string; cost: number; note: string }> = {
  table: { name: "Table", cost: 80, note: "Seats up to four" },
  chair: { name: "Chair", cost: 25, note: "Must touch a table" },
  coffee: { name: "Coffee machine", cost: 400, note: "Makes drinks, needs a barista" },
  kitchen: { name: "Kitchen bench", cost: 350, note: "Makes food, needs a cook" },
  plant: { name: "Fiddle-leaf fig", cost: 45, note: "Adds charm" },
  lamp: { name: "Floor lamp", cost: 60, note: "Adds charm" },
};

export const EXPANSION = { cost: 600, cols: 2, mostCols: 13 } as const;

export function newBusiness(): Business {
  const nextPieceId = Math.max(...STARTING_LAYOUT.pieces.map(({ id }) => id)) + 1;
  return { day: 1, cash: 700, reputation: 2.8, layout: STARTING_LAYOUT, nextPieceId, staff: STARTING_STAFF };
}

export const canAfford = ({ cash }: Business, type: PieceType): boolean => cash >= SHOP[type].cost;
export const sellingPrice = (type: PieceType): number => Math.floor(SHOP[type].cost / 2);
export const canExpand = ({ cash, layout }: Business): boolean => cash >= EXPANSION.cost && layout.cols < EXPANSION.mostCols;

export function buyPiece(business: Business, piece: Omit<Piece, "id">): Business {
  const { cash, layout, nextPieceId } = business;
  return {
    ...business,
    cash: cash - SHOP[piece.type].cost,
    layout: withPiece(layout, { ...piece, id: nextPieceId }),
    nextPieceId: nextPieceId + 1,
  };
}

export function movePiece(business: Business, piece: Piece): Business {
  return { ...business, layout: withPiece(business.layout, piece) };
}

export function sellPiece(business: Business, { id, type }: Piece): Business {
  const { cash, layout } = business;
  return { ...business, cash: cash + sellingPrice(type), layout: { ...layout, pieces: layout.pieces.filter((piece) => piece.id !== id) } };
}

export function expand(business: Business): Business {
  const { cash, layout } = business;
  return { ...business, cash: cash - EXPANSION.cost, layout: { ...layout, cols: Math.min(EXPANSION.mostCols, layout.cols + EXPANSION.cols) } };
}
