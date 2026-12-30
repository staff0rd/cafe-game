import {
  type BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Euler,
  Group,
  LatheGeometry,
  type Material,
  Matrix4,
  Mesh,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MATERIALS } from "./materials";

type Triple = readonly [x: number, y: number, z: number];

export function roundedBox(width: number, height: number, depth: number, radius = 0.02): BufferGeometry {
  return new RoundedBoxGeometry(width, height, depth, 3, Math.min(radius, width / 2.01, height / 2.01, depth / 2.01));
}

export function cylinder(top: number, bottom: number, height: number, sides = 28): BufferGeometry {
  return new CylinderGeometry(top, bottom, height, sides);
}

export function ball(radius: number, sides = 20): BufferGeometry {
  return new SphereGeometry(radius, sides, Math.ceil(sides * 0.7));
}

export function ring(radius: number, thickness: number, sides = 8, around = 32): BufferGeometry {
  return new TorusGeometry(radius, thickness, sides, around);
}

/** A profile of distances from the middle and heights, spun round. */
export function lathe(profile: readonly (readonly [radius: number, height: number])[], sides = 32): BufferGeometry {
  return new LatheGeometry(profile.map(([radius, height]) => new Vector2(radius, height)), sides);
}

export function tube(points: readonly Triple[], radius: number, steps = 28): BufferGeometry {
  return new TubeGeometry(new CatmullRomCurve3(points.map((point) => new Vector3(...point))), steps, radius, 10);
}

/** A disc with softened edges, its underside at zero. */
export function disc(radius: number, height: number, edge = height / 2): BufferGeometry {
  const corner = (middle: number, from: number): [number, number][] =>
    Array.from({ length: 5 }, (_, index) => {
      const angle = from + (index / 4) * (Math.PI / 2);
      return [radius - edge + edge * Math.cos(angle), middle + edge * Math.sin(angle)];
    });
  return lathe([[0, 0], ...corner(edge, -Math.PI / 2), ...corner(height - edge, 0), [0, height]], 40);
}

interface Placing {
  at?: Triple;
  turn?: Triple;
  scale?: number | Triple;
}

/** Gathers shapes by material so a whole piece draws in a few calls. */
export class Kit {
  private readonly parts = new Map<Material, BufferGeometry[]>();

  add(material: Material, shape: BufferGeometry, { at = [0, 0, 0], turn = [0, 0, 0], scale = 1 }: Placing = {}): void {
    const geometry = shape.index ? shape.toNonIndexed() : shape.clone();
    shape.dispose();
    for (const name of Object.keys(geometry.attributes)) {
      if (name !== "position" && name !== "normal") geometry.deleteAttribute(name);
    }
    const size = typeof scale === "number" ? new Vector3(scale, scale, scale) : new Vector3(...scale);
    geometry.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), size));
    const list = this.parts.get(material);
    if (list) list.push(geometry);
    else this.parts.set(material, [geometry]);
  }

  build(): Group {
    const group = new Group();
    for (const [material, geometries] of this.parts) {
      const mesh = new Mesh(mergeGeometries(geometries), material);
      for (const geometry of geometries) geometry.dispose();
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
}

export function addMug(kit: Kit, at: Triple, material: Material, { fill, scale = 1 }: { fill?: Material; scale?: number } = {}): void {
  const [x, y, z] = at;
  const body = lathe([[0, 0], [0.034, 0], [0.05, 0.03], [0.056, 0.085], [0.05, 0.085], [0.044, 0.03], [0, 0.02]], 20);
  kit.add(material, body, { at, scale });
  kit.add(material, ring(0.024, 0.008, 8, 16), { at: [x + 0.06 * scale, y + 0.045 * scale, z], scale });
  if (fill) kit.add(fill, cylinder(0.048, 0.048, 0.004, 20), { at: [x, y + 0.07 * scale, z], scale });
}

/** A sprig of leaves trailing from a pot. */
export function trailingPlant(): Group {
  const { terracotta, leaf, leafLight } = MATERIALS;
  const kit = new Kit();
  kit.add(terracotta, lathe([[0, 0], [0.06, 0], [0.085, 0.13], [0.075, 0.13], [0, 0.11]], 20));
  for (let stem = 0; stem < 14; stem++) {
    const angle = stem * 0.45 - 0.3;
    const length = 0.14 + (stem % 4) * 0.07;
    const [x, z] = [Math.cos(angle), Math.abs(Math.sin(angle))];
    kit.add(leaf, tube([[0, 0.12, 0], [x * 0.09, 0.17, z * 0.09], [x * 0.13, 0.17 - length, z * 0.12]], 0.005, 8));
    for (let index = 1; index < 5; index++) {
      kit.add(index % 2 ? leafLight : leaf, ball(0.03, 8), {
        at: [x * (0.07 + index * 0.016), 0.19 - (length * index * index) / 18, z * (0.07 + index * 0.014)],
        turn: [0.4, angle, 0],
        scale: [1, 0.35, 1.3],
      });
    }
  }
  return kit.build();
}
