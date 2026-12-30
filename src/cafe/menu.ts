import type { PieceType } from "./layout";

export type DishId = "flatwhite" | "tea" | "cake" | "toastie" | "eggs";

interface Dish {
  name: string;
  /** The kind of bench it is made at. */
  bench: PieceType;
  price: number;
  /** Seconds it takes to make. */
  making: number;
}

export const DISHES: Record<DishId, Dish> = {
  flatwhite: { name: "Flat white", bench: "coffee", price: 5.5, making: 6 },
  tea: { name: "Pot of tea", bench: "coffee", price: 5, making: 4 },
  cake: { name: "Carrot cake", bench: "kitchen", price: 8, making: 3 },
  toastie: { name: "Cheese toastie", bench: "kitchen", price: 13, making: 9 },
  eggs: { name: "Eggs on toast", bench: "kitchen", price: 18, making: 11 },
};

export const DISH_IDS = Object.keys(DISHES) as DishId[];
