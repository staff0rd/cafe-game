import { createRandom, hashString, type Random } from "./random";

export type CategoryId = "body" | "hair" | "top" | "bottom" | "shoes" | "hat";
type TintGroup = "skin" | "hair" | "cloth";
export type PartParams = Readonly<Record<string, number | string | boolean>>;

export interface PartSpec {
  category: CategoryId;
  id: string;
  kind: string;
  params: PartParams;
}

export interface CategoryConfig {
  id: CategoryId;
  tintGroup: TintGroup;
  optional: boolean;
  variants: readonly Omit<PartSpec, "category">[];
}

export interface PartCatalog {
  baseCategory: CategoryId;
  categories: readonly CategoryConfig[];
}

export function partRandom(seed: number, spec: PartSpec): Random {
  return createRandom(hashString(`${seed}:${spec.category}:${spec.id}`));
}
