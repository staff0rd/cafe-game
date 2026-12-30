export type GoodId = "beans" | "milk" | "tea" | "cake" | "bread" | "cheese" | "eggs";

export const GOODS: Record<GoodId, { name: string; cost: number }> = {
  beans: { name: "Coffee beans", cost: 0.6 },
  milk: { name: "Milk", cost: 0.4 },
  tea: { name: "Tea", cost: 0.3 },
  cake: { name: "Carrot cake slices", cost: 2.2 },
  bread: { name: "Bread", cost: 0.7 },
  cheese: { name: "Cheese", cost: 1.4 },
  eggs: { name: "Eggs", cost: 1.6 },
};

export const GOOD_IDS = Object.keys(GOODS) as GoodId[];

/** How many of each ingredient there are. */
export type Stock = Readonly<Record<GoodId, number>>;
/** Some of the ingredients, such as what a dish takes or what is being ordered. */
export type Goods = Readonly<Partial<Record<GoodId, number>>>;

export const STARTING_STOCK: Stock = { beans: 18, milk: 22, tea: 9, cake: 8, bread: 10, cheese: 7, eggs: 0 };

const LOW = 5;
export const isLow = (left: number): boolean => left < LOW;

const combine = (stock: Stock, goods: Goods, sign: 1 | -1): Stock =>
  Object.fromEntries(GOOD_IDS.map((id) => [id, stock[id] + sign * (goods[id] ?? 0)])) as Stock;

export const addGoods = (stock: Stock, goods: Goods): Stock => combine(stock, goods, 1);
export const takeGoods = (stock: Stock, goods: Goods): Stock => combine(stock, goods, -1);
export const hasGoods = (stock: Stock, goods: Goods): boolean => GOOD_IDS.every((id) => stock[id] >= (goods[id] ?? 0));

/** What some ingredients cost, to the cent. */
export function costOf(goods: Goods): number {
  return Math.round(GOOD_IDS.reduce((total, id) => total + GOODS[id].cost * (goods[id] ?? 0), 0) * 100) / 100;
}
