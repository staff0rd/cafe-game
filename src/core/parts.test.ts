import { describe, expect, it } from "vitest";
import { PART_CATALOG } from "./catalog";
import { partRandom } from "./parts";

describe("PART_CATALOG", () => {
  it("offers several variants per category", () => {
    for (const category of PART_CATALOG.categories) {
      expect(category.variants.length, category.id).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("partRandom", () => {
  const spec = { category: "hair", id: "spiky", kind: "spiky", params: {} } as const;
  const sample = (seed: number) => {
    const random = partRandom(seed, spec);
    return Array.from({ length: 5 }, random);
  };

  it("is deterministic for a seed and part", () => {
    expect(sample(1)).toEqual(sample(1));
  });

  it("differs between seeds and between parts", () => {
    expect(sample(1)).not.toEqual(sample(2));
    expect(Array.from({ length: 5 }, partRandom(1, { ...spec, id: "other" }))).not.toEqual(sample(1));
  });

  it("produces values in [0, 1)", () => {
    for (const value of Array.from({ length: 1000 }, partRandom(7, spec))) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});
