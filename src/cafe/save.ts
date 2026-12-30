import { type Business, EXPANSION, PRICE_STEP, SHOP } from "./business";
import type { Game } from "./game";
import { DOOR, isInside, type Layout, type Piece, STARTING_LAYOUT } from "./layout";
import { DISH_IDS, type Menu } from "./menu";
import { LEAST_STARS, MOST_STARS } from "./reputation";
import { MOST_STAFF, ROLES, type StaffMember } from "./staff";
import { GOOD_IDS, type Stock } from "./stock";

const KEY = "cafe-game";
/** Goes up when an older save can no longer be read. */
const VERSION = 1;

/** Asked for each time, because a browser that blocks storage throws on reaching for it. */
type Store = () => Pick<Storage, "getItem" | "setItem">;
type Unknown<T> = { readonly [K in keyof T]?: unknown };

/** Something from a save, to have each of its parts checked. */
const parts = <T>(value: unknown): Unknown<T> => (typeof value === "object" && value !== null ? value : {}) as Unknown<T>;
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isCount = (value: unknown): value is number => isNumber(value) && Number.isInteger(value) && value >= 0;
const isOneOf = (value: unknown, options: object): boolean => typeof value === "string" && Object.hasOwn(options, value);
const allDifferent = (values: readonly unknown[]): boolean => new Set(values).size === values.length;

function isPiece(value: unknown): value is Piece {
  const { id, type, c, r, rot } = parts<Piece>(value);
  return isCount(id) && isOneOf(type, SHOP) && isCount(c) && isCount(r) && isCount(rot) && rot < 4;
}

function isLayout(value: unknown): value is Layout {
  const { cols, rows, pieces } = parts<Layout>(value);
  if (!isCount(cols) || cols < STARTING_LAYOUT.cols || cols > EXPANSION.mostCols || rows !== STARTING_LAYOUT.rows) return false;
  if (!Array.isArray(pieces) || !pieces.every(isPiece)) return false;
  return (
    pieces.every((piece) => isInside({ cols, rows: STARTING_LAYOUT.rows }, piece) && !(piece.c === DOOR.c && piece.r === DOOR.r)) &&
    allDifferent(pieces.map(({ id }) => id)) &&
    allDifferent(pieces.map(({ c, r }) => `${c},${r}`))
  );
}

function isStaff(value: unknown): value is StaffMember[] {
  if (!Array.isArray(value) || value.length > MOST_STAFF) return false;
  const known = value.every((member) => {
    const { id, role, name, look } = parts<StaffMember>(member);
    return isCount(id) && isOneOf(role, ROLES) && typeof name === "string" && isNumber(look);
  });
  return known && allDifferent(value.map(({ id }) => id));
}

function isMenu(value: unknown): value is Menu {
  const menu = parts<Menu>(value);
  return DISH_IDS.every((id) => {
    const { on, price } = parts<Menu[typeof id]>(menu[id]);
    return typeof on === "boolean" && isNumber(price) && price >= PRICE_STEP;
  });
}

function isStock(value: unknown): value is Stock {
  const stock = parts<Stock>(value);
  return GOOD_IDS.every((id) => isCount(stock[id]));
}

function isBusiness(value: unknown): value is Business {
  const { day, cash, reputation, daysInDebt, layout, nextPieceId, staff, menu, stock } = parts<Business>(value);
  return (
    isCount(day) &&
    day >= 1 &&
    isNumber(cash) &&
    isNumber(reputation) &&
    reputation >= LEAST_STARS &&
    reputation <= MOST_STARS &&
    isCount(daysInDebt) &&
    isLayout(layout) &&
    isCount(nextPieceId) &&
    layout.pieces.every(({ id }) => id < nextPieceId) &&
    isStaff(staff) &&
    isMenu(menu) &&
    isStock(stock)
  );
}

/** The cafe saved in this browser, or undefined when there isn't one that can be read. */
export function loadBusiness(store: Store): Business | undefined {
  try {
    const { version, business } = parts<{ version: number; business: Business }>(JSON.parse(store().getItem(KEY) ?? "null"));
    return version === VERSION && isBusiness(business) ? business : undefined;
  } catch {
    return undefined;
  }
}

/** Saves the cafe whenever it changes, except part-way through a day. */
export function keepSaved(game: Game, store: Store): void {
  let saved: Business | undefined;
  game.onChange(() => {
    const { kept } = game;
    if (!kept || kept === saved) return;
    saved = kept;
    try {
      store().setItem(KEY, JSON.stringify({ version: VERSION, business: kept }));
    } catch (error) {
      console.warn("The cafe could not be saved", error);
    }
  });
}
