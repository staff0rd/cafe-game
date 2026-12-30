import { describe, expect, it } from "vitest";
import { PART_CATALOG } from "./catalog";
import { HAIR_TINTS, OUTFITS, pickCatalogCharacter, SKIN_TINTS } from "./compose";
import { createRandom, type Random } from "./random";

function sequence(...values: number[]): Random {
  let index = 0;
  return () => values[index++ % values.length];
}

describe("pickCatalogCharacter", () => {
  it("is deterministic for a seed", () => {
    const crowd = (seed: number) => {
      const random = createRandom(seed);
      return Array.from({ length: 20 }, () => pickCatalogCharacter(PART_CATALOG, random));
    };

    expect(crowd(7)).toEqual(crowd(7));
    expect(crowd(7)).not.toEqual(crowd(8));
  });

  it("always includes required categories and only picks known variants and palette tints", () => {
    const random = createRandom(3);
    for (let index = 0; index < 200; index++) {
      const character = pickCatalogCharacter(PART_CATALOG, random);
      for (const category of PART_CATALOG.categories) {
        const part = character.parts[category.id];
        if (!category.optional) expect(part).toBeDefined();
        if (!part) continue;
        expect(category.variants.map((variant) => variant.id)).toContain(part.variant);
      }
      const { body, hair, top, bottom, shoes, hat } = character.parts;
      expect(SKIN_TINTS).toContain(body!.tint);
      if (hair) expect(HAIR_TINTS).toContain(hair.tint);
      expect(
        OUTFITS.some(
          (outfit) =>
            outfit.top.includes(top!.tint) &&
            outfit.bottom.includes(bottom!.tint) &&
            outfit.shoes.includes(shoes!.tint) &&
            (!hat || outfit.hat.includes(hat.tint)),
        ),
      ).toBe(true);
    }
  });

  it("never puts a hat on hair too big for it", () => {
    const random = createRandom(5);
    for (let index = 0; index < 300; index++) {
      const { hair, hat } = pickCatalogCharacter(PART_CATALOG, random).parts;
      if (hat) expect(["afro", "bun", "spiky"]).not.toContain(hair?.variant);
    }
  });

  it("omits optional categories when the roll misses", () => {
    const character = pickCatalogCharacter(PART_CATALOG, sequence(0.999));

    expect(Object.keys(character.parts).sort()).toEqual(["body", "bottom", "shoes", "top"]);
  });

  it("produces a diverse crowd", () => {
    const random = createRandom(1);
    const crowd = Array.from({ length: 100 }, () => JSON.stringify(pickCatalogCharacter(PART_CATALOG, random)));

    expect(new Set(crowd).size).toBe(100);
  });
});
