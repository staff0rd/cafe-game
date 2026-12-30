import { type Layout, type Piece, type PieceType, STARTING_LAYOUT } from "./layout";
import { type DishId, type Menu, STARTING_MENU } from "./menu";
import { withPiece } from "./placement";
import { type Role, type StaffMember, STARTING_STAFF, withHire } from "./staff";
import { addGoods, costOf, type Goods, STARTING_STOCK, type Stock } from "./stock";

/** Everything the player owns and keeps from day to day. Changes make a new one. */
export interface Business {
  day: number;
  cash: number;
  /** One to five stars. */
  reputation: number;
  /** How many days in a row have ended in debt. */
  daysInDebt: number;
  layout: Layout;
  nextPieceId: number;
  staff: readonly StaffMember[];
  menu: Menu;
  stock: Stock;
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

/** Ending this many days in a row in debt closes the cafe for good. */
export const DEBT_LIMIT = 3;
export const isBroke = ({ daysInDebt }: Pick<Business, "daysInDebt">): boolean => daysInDebt >= DEBT_LIMIT;

export function newBusiness(): Business {
  const nextPieceId = Math.max(...STARTING_LAYOUT.pieces.map(({ id }) => id)) + 1;
  return {
    day: 1,
    cash: 700,
    reputation: 2.8,
    daysInDebt: 0,
    layout: STARTING_LAYOUT,
    nextPieceId,
    staff: STARTING_STAFF,
    menu: STARTING_MENU,
    stock: STARTING_STOCK,
  };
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

export const hire = (business: Business, role: Role): Business => ({ ...business, staff: withHire(business.staff, role) });
export const letGo = (business: Business, id: number): Business => ({ ...business, staff: business.staff.filter((member) => member.id !== id) });

export const PRICE_STEP = 0.5;

export function changeDish(business: Business, dish: DishId, change: Partial<Menu[DishId]>): Business {
  const { on, price } = { ...business.menu[dish], ...change };
  return { ...business, menu: { ...business.menu, [dish]: { on, price: Math.max(PRICE_STEP, price) } } };
}

/** Pays for some ingredients, which arrive at once, unless there isn't the cash for them. */
export function orderStock(business: Business, goods: Goods): Business {
  const { cash, stock } = business;
  const cost = costOf(goods);
  if (cost > cash) return business;
  return { ...business, cash: Math.round((cash - cost) * 100) / 100, stock: addGoods(stock, goods) };
}
