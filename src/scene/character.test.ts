import { type BufferGeometry, type MeshStandardMaterial, SkinnedMesh } from "three";
import { describe, expect, it } from "vitest";
import { PART_CATALOG } from "../core/catalog";
import type { CategoryId, PartSpec } from "../core/parts";
import { CharacterFactory } from "./character";
import type { Rig } from "./rig";

const VOXEL = 0.04;

function specsOf(category: CategoryId): PartSpec[] {
  return PART_CATALOG.categories.find(({ id }) => id === category)!.variants.map((variant) => ({ ...variant, category }));
}

const specNamed = (category: CategoryId, id: string): PartSpec => specsOf(category).find((spec) => spec.id === id)!;
const body = specNamed("body", "average");
const spiky = specNamed("hair", "spiky");

function layer(rig: Rig, name: string): SkinnedMesh<BufferGeometry, MeshStandardMaterial> {
  return rig.root.children.find((child) => child instanceof SkinnedMesh && child.name === name) as SkinnedMesh<
    BufferGeometry,
    MeshStandardMaterial
  >;
}

const dressed = (factory: CharacterFactory, base: PartSpec, ...parts: PartSpec[]): Rig =>
  factory.dress({ spec: base, tint: 0xffffff }, parts.map((spec) => ({ spec, tint: 0xffffff })));

function positions(seed: number, part: PartSpec): number[] {
  const mesh = layer(dressed(new CharacterFactory(seed, VOXEL), body, part), part.category);
  return Array.from(mesh.geometry.getAttribute("position").array);
}

describe("CharacterFactory", () => {
  const factory = new CharacterFactory(1, VOXEL);
  const jobs = specsOf("body").flatMap((base) =>
    PART_CATALOG.categories.flatMap(({ id }) => specsOf(id).map((part) => [`${id}/${part.id} on ${base.id}`, base, part] as const)),
  );

  it.each(jobs)("sculpts %s with fully weighted vertices", (_, base, part) => {
    const { geometry } = layer(part.category === "body" ? dressed(factory, part) : dressed(factory, base, part), part.category);
    expect(geometry.getIndex()!.count).toBeGreaterThan(0);
    const weights = geometry.getAttribute("skinWeight");
    for (let vertex = 0; vertex < weights.count; vertex++) {
      const total = weights.getX(vertex) + weights.getY(vertex) + weights.getZ(vertex) + weights.getW(vertex);
      expect(Math.abs(total - 1)).toBeLessThan(1e-5);
    }
  });

  it("leaves out skin under a garment so it cannot poke through", () => {
    const triangles = (...parts: PartSpec[]) => layer(dressed(factory, body, ...parts), "body").geometry.getIndex()!.count;
    const bare = triangles();
    const tank = triangles(specNamed("top", "tank"));
    const long = triangles(specNamed("top", "longsleeve"));
    expect(tank).toBeLessThan(bare);
    expect(long).toBeLessThan(tank);
  });

  it("is deterministic for a seed and varies seeded parts between seeds", () => {
    expect(positions(1, spiky)).toEqual(positions(1, spiky));
    expect(positions(1, spiky)).not.toEqual(positions(2, spiky));
  });

  it("rejects unknown kinds and params", () => {
    expect(() => dressed(factory, body, { ...spiky, kind: "mullet" })).toThrow(/mullet/);
    expect(() => dressed(factory, body, { ...spiky, params: { colour: 3 } })).toThrow(/colour/);
  });

  it("casts and catches shadows", () => {
    expect(layer(dressed(factory, body), "body")).toMatchObject({ castShadow: true, receiveShadow: true });
  });
});

describe("CharacterFactory.dress", () => {
  const top = specNamed("top", "hoodie");

  it("shares geometry between characters and tints", () => {
    const factory = new CharacterFactory(1, VOXEL);
    const red = factory.dress({ spec: body, tint: 0xe0ac69 }, [{ spec: top, tint: 0xff0000 }]);
    const blue = factory.dress({ spec: body, tint: 0xe0ac69 }, [{ spec: top, tint: 0x0000ff }]);
    expect(layer(red, "top").geometry).toBe(layer(blue, "top").geometry);
    expect(layer(red, "body").geometry).toBe(layer(blue, "body").geometry);
    expect(layer(red, "body").material).toBe(layer(blue, "body").material);
    expect(layer(red, "top").material.color.getHex()).toBe(0xff0000);
    expect(layer(blue, "top").material.color.getHex()).toBe(0x0000ff);
  });

  it("disposes the geometry it shares", () => {
    const factory = new CharacterFactory(1, VOXEL);
    const rig = factory.dress({ spec: body, tint: 0xffffff }, [{ spec: top, tint: 0xffffff }]);
    const disposed: string[] = [];
    for (const name of ["body", "top"]) layer(rig, name).geometry.addEventListener("dispose", () => disposed.push(name));
    factory.dispose();
    expect(disposed.sort()).toEqual(["body", "top"]);
  });
});
