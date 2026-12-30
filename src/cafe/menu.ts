import type { PieceType } from "./layout";
import { type GoodId, type Goods, hasGoods, isLow, type Stock } from "./stock";

export type DishId = "flatwhite" | "tea" | "cake" | "toastie" | "eggs";

interface Dish {
  name: string;
  /** The kind of bench it is made at. */
  bench: PieceType;
  /** What guests think it is worth. */
  fair: number;
  uses: Goods;
  /** Seconds it takes to make. */
  making: number;
}

export const DISHES: Record<DishId, Dish> = {
  flatwhite: { name: "Flat white", bench: "coffee", fair: 5.5, uses: { beans: 1, milk: 1 }, making: 6 },
  tea: { name: "Pot of tea", bench: "coffee", fair: 5, uses: { tea: 1, milk: 1 }, making: 4 },
  cake: { name: "Carrot cake", bench: "kitchen", fair: 8, uses: { cake: 1 }, making: 3 },
  toastie: { name: "Cheese toastie", bench: "kitchen", fair: 13, uses: { bread: 1, cheese: 1 }, making: 9 },
  eggs: { name: "Eggs on toast", bench: "kitchen", fair: 18, uses: { bread: 1, eggs: 1 }, making: 11 },
};

export const DISH_IDS = Object.keys(DISHES) as DishId[];

export type Menu = Readonly<Record<DishId, { readonly on: boolean; readonly price: number }>>;

export const STARTING_MENU = Object.fromEntries(DISH_IDS.map((id) => [id, { on: id !== "eggs", price: DISHES[id].fair }])) as Menu;

type PriceView = "bargain" | "fair" | "dear" | "too much";

/** The shares of the fair price that guests see as fair. */
export const FAIR_SHARES = { least: 0.85, most: 1.15 } as const;

/** How guests see a price. They walk out rather than pay too much. */
export function viewOfPrice(dish: DishId, price: number): PriceView {
  const share = price / DISHES[dish].fair;
  if (share > 1.6) return "too much";
  if (share > FAIR_SHARES.most) return "dear";
  return share < FAIR_SHARES.least ? "bargain" : "fair";
}

/** The dishes on the menu that can be made from the stock left at the benches someone is working. */
export function dishesToOffer(menu: Menu, stock: Stock, worked: ReadonlySet<PieceType>): DishId[] {
  return DISH_IDS.filter((id) => menu[id].on && worked.has(DISHES[id].bench) && hasGoods(stock, DISHES[id].uses));
}

/** The ingredients running low that something on the menu needs. */
export function runningLow(menu: Menu, stock: Stock): GoodId[] {
  const needed = new Set(DISH_IDS.filter((id) => menu[id].on).flatMap((id) => Object.keys(DISHES[id].uses) as GoodId[]));
  return [...needed].filter((good) => isLow(stock[good]));
}
