import { DoubleSide, MeshPhysicalMaterial, MeshStandardMaterial, type MeshStandardMaterialParameters } from "three";

export function matte(color: number, roughness = 0.75, extra: MeshStandardMaterialParameters = {}): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness, ...extra });
}

export const MATERIALS = {
  oak: matte(0xb57a45, 0.6),
  oakDark: matte(0x7a4a2a, 0.6),
  bentwood: matte(0x5a3120, 0.45),
  cane: matte(0xd9b06c, 0.8),
  marble: matte(0xefe9e1, 0.25),
  iron: matte(0x25302d, 0.5, { metalness: 0.4 }),
  steel: matte(0xc4c8c8, 0.28, { metalness: 0.75 }),
  brass: matte(0xd19a3f, 0.3, { metalness: 0.7 }),
  green: matte(0x1d5a4a, 0.4),
  greenDark: matte(0x12392f, 0.5),
  plaster: matte(0xf1e6d6, 0.95),
  cream: matte(0xf7f0e4, 0.45),
  black: matte(0x1b1f1e, 0.5),
  red: matte(0xc7472f, 0.35),
  terracotta: matte(0xc56a43, 0.85),
  soil: matte(0x3a2519, 1),
  leaf: matte(0x3f7d3c, 0.6, { side: DoubleSide }),
  leafLight: matte(0x6ba04a, 0.6, { side: DoubleSide }),
  coffee: matte(0x3a1d10, 0.4),
  foam: matte(0xe9cfa6, 0.6),
  tea: matte(0xb5641f, 0.3),
  yolk: matte(0xf2a31c, 0.4),
  bread: matte(0xb8763a, 0.85),
  crumb: matte(0xf0d6a0, 0.9),
  cake: matte(0xb06a2c, 0.9),
  glow: matte(0xffe9bd, 0.5, { emissive: 0xffc873, emissiveIntensity: 0.9 }),
  stone: matte(0xb9ada0, 0.95),
  kerb: matte(0x988b80, 0.95),
  slate: matte(0x26302e, 0.9),
  chalk: matte(0xeee8dc, 1),
  blue: matte(0x4f7f95, 0.5),
  glass: new MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, opacity: 0.18, depthWrite: false }),
};
