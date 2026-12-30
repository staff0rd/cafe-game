import type { CategoryConfig, CategoryId, PartCatalog } from "./parts";
import type { Random } from "./random";

type Swatch = readonly string[];
type Outfit = Readonly<Record<"top" | "bottom" | "shoes" | "hat", Swatch>>;

export const SKIN_TINTS: Swatch = ["#f7d9c4", "#efc3a4", "#dfa878", "#c68a58", "#a56d45", "#83502f", "#633a25", "#4a2a1c"];
export const HAIR_TINTS: Swatch = ["#2a2220", "#3d2a22", "#5b3a28", "#80502f", "#b07a45", "#dcb874", "#a84c2e", "#d8d0c6", "#85807c"];

/** Colours that go together: a character takes every garment from one outfit. */
export const OUTFITS: readonly Outfit[] = [
  {
    top: ["#c8553d", "#e9dcc3", "#d98f4e"],
    bottom: ["#3a4a66", "#5a4a3c", "#4c4a50"],
    shoes: ["#5b3d2b", "#e8dfd0"],
    hat: ["#8c3b2e", "#c9a66b"],
  },
  {
    top: ["#4f8a7a", "#f0e4cc", "#86a873"],
    bottom: ["#6b5844", "#3f4a45", "#b59f7b"],
    shoes: ["#4a3a30", "#cdbb9a"],
    hat: ["#b98a4a", "#35594f"],
  },
  {
    top: ["#dba63f", "#f1e7d3", "#b5653a"],
    bottom: ["#4b4a52", "#2f4858", "#6f4e37"],
    shoes: ["#e8e2d6", "#3a2f2c"],
    hat: ["#2f4858", "#8a5a34"],
  },
  {
    top: ["#5b84ad", "#dfe5e8", "#8fb0c4"],
    bottom: ["#39404f", "#a8957a", "#54617a"],
    shoes: ["#d9d2c5", "#5a4233"],
    hat: ["#b3473c", "#39404f"],
  },
  {
    top: ["#9a5b7c", "#ead6d3", "#c98a8f"],
    bottom: ["#4a4358", "#6d6670", "#33424f"],
    shoes: ["#3b3036", "#d8c3b6"],
    hat: ["#5c3f5c", "#d3a24f"],
  },
  {
    top: ["#454b57", "#b9b3a6", "#7a8a6a"],
    bottom: ["#8a7355", "#2f333c", "#66705a"],
    shoes: ["#b0793f", "#2b2828"],
    hat: ["#c25b3f", "#7a8a6a"],
  },
];

const DEFAULT_OPTIONAL_CHANCE = 0.5;
const OPTIONAL_CHANCE: Partial<Record<CategoryId, number>> = { hair: 0.92, hat: 0.25 };
const HAIR_TOO_BIG_FOR_HATS: ReadonlySet<string> = new Set(["spiky", "bun", "afro"]);

interface PickedPart {
  variant: string;
  tint: string;
}

export interface Character {
  parts: Partial<Record<CategoryId, PickedPart>>;
}

function pick<T>(random: Random, items: readonly T[]): T {
  if (items.length === 0) throw new Error("Cannot pick from an empty list");
  return items[Math.floor(random() * items.length)];
}

function tintsFor(category: CategoryConfig, outfit: Outfit): Swatch {
  if (category.tintGroup === "skin") return SKIN_TINTS;
  if (category.tintGroup === "hair") return HAIR_TINTS;
  return outfit[category.id as keyof Outfit];
}

export function pickCatalogCharacter({ categories, baseCategory }: PartCatalog, random: Random): Character {
  const parts: Character["parts"] = {};
  const outfit = pick(random, OUTFITS);
  for (const category of categories) {
    const chance = OPTIONAL_CHANCE[category.id] ?? DEFAULT_OPTIONAL_CHANCE;
    const present = !category.optional || random() < chance;
    const variant = pick(random, category.variants).id;
    const tint = pick(random, tintsFor(category, outfit));
    if (present) parts[category.id] = { variant, tint };
  }
  if (parts.hair && HAIR_TOO_BIG_FOR_HATS.has(parts.hair.variant)) delete parts.hat;
  if (!parts[baseCategory]) throw new Error(`No "${baseCategory}" category`);
  return { parts };
}
