import { type BufferGeometry, ExtrudeGeometry, type Group, Shape } from "three";
import type { DishId } from "../cafe/menu";
import { MATERIALS as M } from "./materials";
import { addMug, ball, disc, Kit, lathe, ring, roundedBox, tube } from "./shapes";

function plate(kit: Kit, radius: number): void {
  kit.add(M.cream, lathe([[0, 0.004], [radius * 0.6, 0], [radius, 0.022], [radius, 0.03], [radius * 0.62, 0.01], [0, 0.012]]));
}

function flatWhite(kit: Kit): void {
  plate(kit, 0.1);
  addMug(kit, [0, 0.012, 0], M.green, { fill: M.foam, scale: 1.15 });
  kit.add(M.cream, ball(0.02, 10), { at: [0, 0.095, 0.002], scale: [1, 0.12, 1.5] });
}

function potOfTea(kit: Kit): void {
  addMug(kit, [0.1, 0, 0.05], M.cream, { fill: M.tea });
  kit.add(M.blue, ball(0.078), { at: [-0.06, 0.072, 0], scale: [1, 0.9, 1] });
  kit.add(M.blue, disc(0.045, 0.02), { at: [-0.06, 0.133, 0] });
  kit.add(M.blue, ball(0.014, 10), { at: [-0.06, 0.162, 0] });
  kit.add(M.blue, tube([[0, 0.06, 0], [0.05, 0.075, 0], [0.075, 0.125, 0]], 0.013, 10));
  kit.add(M.blue, ring(0.036, 0.009, 8, 18), { at: [-0.145, 0.08, 0] });
}

function wedge(radius: number, height: number): BufferGeometry {
  const slice = new Shape();
  slice.moveTo(0, 0);
  slice.absarc(0, 0, radius, -0.36, 0.36, false);
  slice.closePath();
  return new ExtrudeGeometry(slice, { depth: height, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 });
}

function carrotCake(kit: Kit): void {
  plate(kit, 0.13);
  for (const [material, thickness, up] of [[M.cake, 0.03, 0], [M.cream, 0.01, 0.036], [M.cake, 0.03, 0.052], [M.cream, 0.01, 0.088]] as const) {
    kit.add(material, wedge(0.17, thickness), { at: [-0.085, 0.02 + up, 0], turn: [-Math.PI / 2, 0, 0] });
  }
  kit.add(M.terracotta, ball(0.014, 10), { at: [0.04, 0.118, 0] });
}

function cheeseToastie(kit: Kit): void {
  plate(kit, 0.15);
  for (const [x, turned] of [[-0.035, 0.5], [0.05, 0.95]]) {
    const turn = [0.35, turned, 0] as const;
    kit.add(M.bread, roundedBox(0.15, 0.024, 0.13, 0.012), { at: [x, 0.05, 0], turn });
    kit.add(M.yolk, roundedBox(0.146, 0.012, 0.126, 0.006), { at: [x, 0.066, -0.004], turn });
    kit.add(M.bread, roundedBox(0.15, 0.024, 0.13, 0.012), { at: [x, 0.083, -0.008], turn });
  }
}

function eggsOnToast(kit: Kit): void {
  plate(kit, 0.16);
  kit.add(M.bread, roundedBox(0.17, 0.03, 0.14, 0.014), { at: [0, 0.032, 0], turn: [0, 0.3, 0] });
  kit.add(M.crumb, roundedBox(0.145, 0.008, 0.115, 0.004), { at: [0, 0.047, 0], turn: [0, 0.3, 0] });
  for (const [x, z] of [[-0.035, 0.015], [0.04, -0.015]]) {
    kit.add(M.cream, ball(0.045), { at: [x, 0.05, z], scale: [1, 0.25, 0.9] });
    kit.add(M.yolk, ball(0.02, 12), { at: [x, 0.06, z], scale: [1, 0.7, 1] });
  }
  kit.add(M.leafLight, ball(0.022, 8), { at: [0.1, 0.034, 0.05], scale: [1.3, 0.6, 1] });
}

const MAKERS: Record<DishId, (kit: Kit) => void> = {
  flatwhite: flatWhite,
  tea: potOfTea,
  cake: carrotCake,
  toastie: cheeseToastie,
  eggs: eggsOnToast,
};
const models = new Map<DishId, Group>();

/** A copy of a dish's model, standing on whatever is at zero. Copies share their geometry. */
export function foodModel(dish: DishId): Group {
  let model = models.get(dish);
  if (!model) {
    const kit = new Kit();
    MAKERS[dish](kit);
    model = kit.build();
    models.set(dish, model);
  }
  return model.clone();
}
