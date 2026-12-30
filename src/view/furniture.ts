import { BufferGeometry, Float32BufferAttribute, type Group } from "three";
import type { PieceType } from "../cafe/layout";
import { MATERIALS as M } from "./materials";
import { scatter } from "./scatter";
import { addMug, ball, cylinder, disc, Kit, lathe, ring, roundedBox, tube } from "./shapes";

const QUARTER = Math.PI / 2;
/** The height of a bench's worktop. */
export const WORKTOP = 0.843;
const TOP = WORKTOP;

function table(kit: Kit): void {
  kit.add(M.marble, disc(0.46, 0.04, 0.016), { at: [0, 0.622, 0] });
  kit.add(M.brass, disc(0.464, 0.022, 0.008), { at: [0, 0.606, 0] });
  kit.add(
    M.iron,
    lathe([[0, 0], [0.24, 0], [0.24, 0.018], [0.17, 0.04], [0.07, 0.07], [0.04, 0.13], [0.034, 0.32], [0.045, 0.36], [0.034, 0.4], [0.036, 0.55], [0.09, 0.6], [0.09, 0.612], [0, 0.612]]),
  );
  kit.add(M.cream, lathe([[0, 0], [0.026, 0], [0.034, 0.03], [0.02, 0.07], [0.024, 0.085], [0.018, 0.085], [0, 0.08]], 18), { at: [0, 0.662, 0] });
  for (const [angle, height, petals] of [[0.4, 0.09, M.red], [2.3, 0.11, M.red], [4.4, 0.08, M.yolk]] as const) {
    const [x, z] = [Math.cos(angle) * 0.025, Math.sin(angle) * 0.025];
    kit.add(M.leaf, tube([[0, 0.72, 0], [x * 0.7, 0.72 + height * 0.6, z * 0.7], [x, 0.72 + height, z]], 0.004, 6));
    kit.add(petals, ball(0.02, 10), { at: [x, 0.725 + height, z], scale: [1, 0.8, 1] });
  }
}

/** Faces +z like the characters, with its origin under the sitter's hips. */
function chair(kit: Kit): void {
  kit.add(M.bentwood, ring(0.2, 0.02, 12, 40), { at: [0, 0.318, 0], turn: [QUARTER, 0, 0], scale: [1, 1, 1.1] });
  kit.add(M.cane, disc(0.196, 0.022, 0.01), { at: [0, 0.31, 0] });
  kit.add(M.bentwood, ring(0.155, 0.01), { at: [0, 0.12, 0], turn: [QUARTER, 0, 0] });
  for (const side of [-1, 1]) {
    kit.add(M.bentwood, tube([[side * 0.13, 0.31, 0.13], [side * 0.14, 0.15, 0.145], [side * 0.165, 0.012, 0.175]], 0.016, 10));
  }
  kit.add(
    M.bentwood,
    tube(
      [[-0.165, 0.012, -0.2], [-0.155, 0.31, -0.165], [-0.165, 0.6, -0.215], [-0.12, 0.79, -0.24], [0, 0.85, -0.248], [0.12, 0.79, -0.24], [0.165, 0.6, -0.215], [0.155, 0.31, -0.165], [0.165, 0.012, -0.2]],
      0.017,
      72,
    ),
  );
  kit.add(
    M.bentwood,
    tube(
      [[-0.09, 0.33, -0.17], [-0.1, 0.52, -0.205], [-0.065, 0.66, -0.225], [0, 0.71, -0.232], [0.065, 0.66, -0.225], [0.1, 0.52, -0.205], [0.09, 0.33, -0.17]],
      0.011,
      40,
    ),
  );
}

function cabinet(kit: Kit, front: (typeof M)["green"]): void {
  kit.add(M.greenDark, roundedBox(0.92, 0.08, 0.7, 0.01), { at: [0, 0.04, -0.12] });
  kit.add(front, roundedBox(0.98, 0.72, 0.76), { at: [0, 0.43, -0.1] });
  kit.add(M.marble, roundedBox(1.02, 0.055, 0.84, 0.022), { at: [0, 0.815, -0.08] });
}

function espressoMachine(kit: Kit): void {
  for (const x of [-0.24, 0.24]) {
    for (const z of [-0.3, 0]) kit.add(M.black, cylinder(0.02, 0.025, 0.04, 14), { at: [x - 0.08, TOP + 0.02, z] });
  }
  kit.add(M.steel, roundedBox(0.62, 0.07, 0.42, 0.025), { at: [-0.08, TOP + 0.07, -0.15] });
  kit.add(M.black, roundedBox(0.54, 0.012, 0.16, 0.005), { at: [-0.08, TOP + 0.108, -0.02] });
  kit.add(M.red, roundedBox(0.62, 0.26, 0.2, 0.05), { at: [-0.08, TOP + 0.22, -0.27] });
  kit.add(M.red, roundedBox(0.66, 0.15, 0.42, 0.06), { at: [-0.08, TOP + 0.37, -0.15] });
  kit.add(M.steel, roundedBox(0.6, 0.02, 0.38, 0.01), { at: [-0.08, TOP + 0.452, -0.15] });
  kit.add(M.brass, disc(0.032, 0.014), { at: [-0.08, TOP + 0.37, 0.058], turn: [QUARTER, 0, 0] });
  kit.add(M.cream, disc(0.026, 0.006), { at: [-0.08, TOP + 0.37, 0.071], turn: [QUARTER, 0, 0] });
  for (const x of [-0.22, 0.06]) {
    kit.add(M.steel, cylinder(0.045, 0.04, 0.05, 20), { at: [x, TOP + 0.28, -0.03] });
    kit.add(M.steel, cylinder(0.04, 0.03, 0.03, 20), { at: [x, TOP + 0.245, -0.03] });
    kit.add(M.black, tube([[x, 0.245, -0.01], [x, 0.24, 0.08], [x, 0.23, 0.13]], 0.014, 8), { at: [0, TOP, 0] });
    addMug(kit, [x, TOP + 0.112, -0.03], M.cream, { fill: M.coffee, scale: 0.85 });
  }
  kit.add(M.steel, tube([[0.26, 0.35, -0.02], [0.29, 0.28, 0.03], [0.285, 0.16, 0.05]], 0.008, 12), { at: [0, TOP, 0] });
  for (const [x, z] of [[-0.28, -0.2], [-0.16, -0.24], [-0.04, -0.18], [0.08, -0.22]]) {
    addMug(kit, [x, TOP + 0.46, z], x < -0.1 ? M.cream : M.green, { scale: 0.95 });
  }
}

function coffee(kit: Kit): void {
  cabinet(kit, M.green);
  for (let slat = 0; slat < 9; slat++) kit.add(M.green, cylinder(0.045, 0.045, 0.6, 14), { at: [-0.42 + slat * 0.105, 0.43, 0.275] });
  espressoMachine(kit);
  // The grinder, with a jug of milk beside it
  kit.add(M.black, roundedBox(0.14, 0.24, 0.18, 0.03), { at: [0.38, TOP + 0.12, -0.18] });
  kit.add(M.steel, cylinder(0.035, 0.045, 0.05, 16), { at: [0.38, TOP + 0.265, -0.18] });
  kit.add(M.coffee, cylinder(0.07, 0.04, 0.11, 20), { at: [0.38, TOP + 0.34, -0.18] });
  kit.add(M.black, disc(0.074, 0.016), { at: [0.38, TOP + 0.395, -0.18] });
  kit.add(M.steel, lathe([[0, 0], [0.04, 0], [0.045, 0.03], [0.032, 0.085], [0.038, 0.1], [0, 0.09]], 18), { at: [0.36, TOP, 0.14] });
}

function hob(kit: Kit): void {
  kit.add(M.black, roundedBox(0.46, 0.016, 0.42, 0.007), { at: [-0.23, TOP + 0.006, -0.16] });
  for (const [x, z] of [[-0.33, -0.27], [-0.13, -0.06]]) {
    kit.add(M.iron, ring(0.075, 0.007, 6, 28), { at: [x, TOP + 0.018, z], turn: [QUARTER, 0, 0] });
  }
  kit.add(M.iron, lathe([[0, 0], [0.09, 0], [0.12, 0.04], [0.113, 0.04], [0.085, 0.008], [0, 0.008]], 28), { at: [-0.13, TOP + 0.022, -0.06] });
  kit.add(M.oakDark, tube([[-0.13, 0.055, 0.05], [-0.12, 0.07, 0.14], [-0.115, 0.072, 0.23]], 0.012, 8), { at: [0, TOP, 0] });
  for (const [x, z] of [[-0.16, -0.08], [-0.1, -0.04]]) {
    kit.add(M.cream, ball(0.036), { at: [x, TOP + 0.034, z], scale: [1, 0.22, 1] });
    kit.add(M.yolk, ball(0.015, 10), { at: [x, TOP + 0.042, z] });
  }
  kit.add(M.red, lathe([[0, 0], [0.09, 0], [0.105, 0.02], [0.105, 0.11], [0, 0.11]], 28), { at: [-0.33, TOP + 0.022, -0.27] });
  kit.add(M.red, disc(0.108, 0.02), { at: [-0.33, TOP + 0.13, -0.27] });
  kit.add(M.brass, ball(0.018, 12), { at: [-0.33, TOP + 0.165, -0.27] });
}

function breadAndCake(kit: Kit): void {
  kit.add(M.oakDark, roundedBox(0.34, 0.025, 0.24, 0.012), { at: [0.25, TOP + 0.012, 0.1] });
  kit.add(M.bread, roundedBox(0.2, 0.1, 0.11, 0.045), { at: [0.21, TOP + 0.075, 0.1] });
  for (const x of [0.33, 0.36]) kit.add(M.crumb, roundedBox(0.016, 0.09, 0.1, 0.008), { at: [x, TOP + 0.066, 0.1], turn: [0, 0, -0.35] });
  const [x, z] = [0.27, -0.24];
  kit.add(M.marble, disc(0.15, 0.014), { at: [x, TOP + 0.07, z] });
  kit.add(M.marble, cylinder(0.03, 0.06, 0.07, 18), { at: [x, TOP + 0.035, z] });
  kit.add(M.cake, cylinder(0.11, 0.11, 0.04), { at: [x, TOP + 0.105, z] });
  kit.add(M.cream, cylinder(0.112, 0.112, 0.014), { at: [x, TOP + 0.132, z] });
  kit.add(M.cake, cylinder(0.11, 0.11, 0.035), { at: [x, TOP + 0.156, z] });
  kit.add(M.cream, disc(0.115, 0.022), { at: [x, TOP + 0.172, z] });
  for (let index = 0; index < 7; index++) {
    kit.add(M.terracotta, ball(0.014, 8), { at: [x + Math.cos(index * 0.9) * 0.085, TOP + 0.198, z + Math.sin(index * 0.9) * 0.085] });
  }
}

function kitchen(kit: Kit): void {
  cabinet(kit, M.oak);
  for (const x of [-0.24, 0.24]) {
    kit.add(M.oakDark, roundedBox(0.44, 0.58, 0.012, 0.004), { at: [x, 0.43, 0.283] });
    kit.add(M.oak, roundedBox(0.42, 0.56, 0.02, 0.008), { at: [x, 0.43, 0.285] });
    kit.add(M.brass, tube([[-0.04, 0, 0], [-0.03, 0, 0.022], [0.03, 0, 0.022], [0.04, 0, 0]], 0.007, 10), { at: [x, 0.65, 0.293] });
  }
  hob(kit);
  breadAndCake(kit);
}

function leafBlade(length: number, width: number): BufferGeometry {
  const steps = 9;
  const point = (t: number, side: number): [number, number, number] => [
    side * width * Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.94)) ** 0.7 * (0.72 + 0.35 * t),
    Math.sin(t * 1.5) * length * 0.16 + Math.abs(side) * width * 0.28,
    t * length,
  ];
  const positions: number[] = [];
  for (let step = 0; step < steps; step++) {
    const [from, to] = [step / steps, (step + 1) / steps];
    for (const [left, right] of [[-1, 0], [0, 1]]) {
      const [a, b, c, d] = [point(from, left), point(from, right), point(to, right), point(to, left)];
      positions.push(...a, ...c, ...b, ...a, ...d, ...c);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

const LEAVES = 84;

function plant(kit: Kit): void {
  kit.add(M.terracotta, lathe([[0, 0], [0.13, 0], [0.18, 0.26], [0.2, 0.26], [0.2, 0.32], [0.17, 0.32], [0.16, 0.27], [0, 0.27]]), { at: [0, 0.02, 0] });
  kit.add(M.terracotta, disc(0.18, 0.025));
  kit.add(M.soil, cylinder(0.165, 0.165, 0.01), { at: [0, 0.3, 0] });
  kit.add(M.oakDark, tube([[0, 0.29, 0], [0.025, 0.55, 0.01], [-0.015, 0.85, 0], [0.01, 1.2, 0.01]], 0.018, 20));
  kit.add(M.oakDark, tube([[-0.01, 0.75, 0], [0.09, 0.9, 0.04], [0.14, 1.08, 0.06]], 0.012, 12));
  const random = scatter(7);
  for (let index = 0; index < LEAVES; index++) {
    const t = index / LEAVES;
    const onBranch = index % 4 === 0;
    const height = onBranch ? 0.9 + random() * 0.2 : 0.52 + t * 0.7;
    kit.add(random() < 0.35 ? M.leafLight : M.leaf, leafBlade(0.24 + random() * 0.1, 0.095 + random() * 0.03), {
      at: [onBranch ? 0.13 : 0.005, height, onBranch ? 0.05 : 0],
      turn: [-0.25 - t * 0.75 + random() * 0.3, index * 2.4, 0],
    });
  }
}

function lamp(kit: Kit): void {
  kit.add(M.brass, lathe([[0, 0], [0.17, 0], [0.17, 0.02], [0.05, 0.045], [0.016, 0.09], [0, 0.09]]));
  kit.add(M.brass, tube([[0, 0.06, 0], [0, 0.9, 0], [0, 1.32, 0], [0.07, 1.5, 0], [0.18, 1.5, 0], [0.22, 1.43, 0]], 0.013, 40));
  kit.add(M.green, lathe([[0.03, 0.17], [0.06, 0.16], [0.15, 0.07], [0.18, 0], [0.172, 0], [0.14, 0.065], [0.03, 0.15]]), { at: [0.22, 1.25, 0] });
  kit.add(M.glow, ball(0.06), { at: [0.22, 1.3, 0] });
}

const MAKERS: Record<PieceType, (kit: Kit) => void> = { table, chair, coffee, kitchen, plant, lamp };
const models = new Map<PieceType, Group>();

/** A copy of a piece's model, facing +z in the middle of its tile. Copies share their geometry. */
export function pieceModel(type: PieceType): Group {
  let model = models.get(type);
  if (!model) {
    const kit = new Kit();
    MAKERS[type](kit);
    model = kit.build();
    models.set(type, model);
  }
  return model.clone();
}
