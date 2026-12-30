import { type BufferGeometry, Euler, ExtrudeGeometry, Group, MathUtils, Matrix4, type Material, type Mesh, type Object3D, Quaternion, Shape, Vector3 } from "three";
import type { DishId } from "../cafe/menu";
import { MATERIALS as M } from "./materials";
import { addMug, ball, cylinder, disc, Kit, lathe, ring, roundedBox, tube } from "./shapes";

/** Food that goes as it is eaten. */
interface Portion {
  build: (kit: Kit) => void;
  /** The point it shrinks towards, and which way round it lies. */
  at: readonly [x: number, y: number, z: number];
  turn?: readonly [x: number, y: number, z: number];
  /** Whether it goes a slice at a time from one end, rather than all over. */
  sliced?: boolean;
  /** The shares of the dish eaten when this starts to go, and when it has gone. */
  goes: readonly [from: number, to: number];
}

interface Mug {
  at: readonly [x: number, y: number, z: number];
  scale: number;
  body: Material;
  drink: Material;
  topping?: (kit: Kit) => void;
}

interface Recipe {
  /** What is still there at the end. */
  plate: (kit: Kit) => void;
  portions?: readonly Portion[];
  mug?: Mug;
}

function plate(kit: Kit, radius: number): void {
  kit.add(M.cream, lathe([[0, 0.004], [radius * 0.6, 0], [radius, 0.022], [radius, 0.03], [radius * 0.62, 0.01], [0, 0.012]]));
}

function teapot(kit: Kit): void {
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
  for (const [material, thickness, up] of [[M.cake, 0.03, 0], [M.cream, 0.01, 0.036], [M.cake, 0.03, 0.052], [M.cream, 0.01, 0.088]] as const) {
    kit.add(material, wedge(0.17, thickness), { at: [-0.085, 0.02 + up, 0], turn: [-Math.PI / 2, 0, 0] });
  }
  kit.add(M.terracotta, ball(0.014, 10), { at: [0.04, 0.118, 0] });
}

/** Half a toastie, shrinking towards the end furthest from its middle. */
function toastieHalf(x: number, turned: number, goes: Portion["goes"]): Portion {
  const turn = [0.35, turned, 0] as const;
  const end = new Vector3(0.075, 0, 0).applyEuler(new Euler(...turn));
  return {
    build: (kit) => {
      kit.add(M.bread, roundedBox(0.15, 0.024, 0.13, 0.012), { at: [x, 0.05, 0], turn });
      kit.add(M.yolk, roundedBox(0.146, 0.012, 0.126, 0.006), { at: [x, 0.066, -0.004], turn });
      kit.add(M.bread, roundedBox(0.15, 0.024, 0.13, 0.012), { at: [x, 0.083, -0.008], turn });
    },
    at: [x + end.x, 0.05 + end.y, end.z],
    turn,
    sliced: true,
    goes,
  };
}

const TOAST_TURN = [0, 0.3, 0] as const;

function toast(kit: Kit): void {
  kit.add(M.bread, roundedBox(0.17, 0.03, 0.14, 0.014), { at: [0, 0.032, 0], turn: TOAST_TURN });
  kit.add(M.crumb, roundedBox(0.145, 0.008, 0.115, 0.004), { at: [0, 0.047, 0], turn: TOAST_TURN });
}

const egg = (x: number, z: number, goes: Portion["goes"]): Portion => ({
  build: (kit) => {
    kit.add(M.cream, ball(0.045), { at: [x, 0.05, z], scale: [1, 0.25, 0.9] });
    kit.add(M.yolk, ball(0.02, 12), { at: [x, 0.06, z], scale: [1, 0.7, 1] });
  },
  at: [x, 0.045, z],
  goes,
});

const RECIPES: Record<DishId, Recipe> = {
  flatwhite: {
    plate: (kit) => plate(kit, 0.1),
    mug: {
      at: [0, 0.012, 0],
      scale: 1.15,
      body: M.green,
      drink: M.foam,
      topping: (kit) => kit.add(M.cream, ball(0.02, 10), { at: [0, 0.0025, 0.002], scale: [1, 0.12, 1.5] }),
    },
  },
  tea: { plate: teapot, mug: { at: [0.1, 0, 0.05], scale: 1, body: M.cream, drink: M.tea } },
  cake: { plate: (kit) => plate(kit, 0.13), portions: [{ build: carrotCake, at: [0.085, 0.02, 0], sliced: true, goes: [0, 1] }] },
  toastie: { plate: (kit) => plate(kit, 0.15), portions: [toastieHalf(-0.035, 0.5, [0, 0.5]), toastieHalf(0.05, 0.95, [0.5, 1])] },
  eggs: {
    plate: (kit) => {
      plate(kit, 0.16);
      kit.add(M.leafLight, ball(0.022, 8), { at: [0.1, 0.034, 0.05], scale: [1.3, 0.6, 1] });
    },
    portions: [
      { build: toast, at: [0.081, 0.032, -0.025], turn: TOAST_TURN, sliced: true, goes: [0, 1] },
      egg(-0.035, 0.015, [0.1, 0.55]),
      egg(0.04, -0.015, [0.45, 0.85]),
    ],
  },
};

/** The height of what is in a full mug, and the share of its width and height left near the bottom. */
const FULL = 0.07;
const DREGS = { width: 0.88, height: 0.4 };

function portionModel({ build, at, turn = [0, 0, 0] }: Portion): Group {
  const kit = new Kit();
  build(kit);
  const model = kit.build();
  model.position.set(...at);
  model.rotation.set(...turn);
  const back = new Matrix4().compose(model.position, new Quaternion().setFromEuler(model.rotation), new Vector3(1, 1, 1)).invert();
  for (const child of model.children) (child as Mesh).geometry.applyMatrix4(back);
  return model;
}

function mugModel({ at, scale, body, drink, topping }: Mug): Group {
  const [outside, inside] = [new Kit(), new Kit()];
  addMug(outside, [0, 0, 0], body, { scale });
  inside.add(drink, cylinder(0.048, 0.048, 0.004, 20), { scale });
  topping?.(inside);
  const model = new Group();
  model.add(outside.build(), inside.build());
  model.children[1].position.y = FULL * scale;
  model.position.set(...at);
  return model;
}

const models = new Map<DishId, Group>();

/** A model whose parts come in the order of the recipe: the plate, each portion, then the mug. Copies share their geometry. */
function copyOf(dish: DishId): Group {
  let model = models.get(dish);
  if (!model) {
    const { plate, portions = [], mug } = RECIPES[dish];
    const kit = new Kit();
    plate(kit);
    model = new Group();
    model.add(kit.build(), ...portions.map(portionModel), ...(mug ? [mugModel(mug)] : []));
    models.set(dish, model);
  }
  return model.clone();
}

/** A dish standing on whatever is at zero. */
export class Serving {
  readonly model: Group;
  private readonly mug?: Object3D;
  private readonly portions: { model: Object3D; portion: Portion }[];
  private readonly scale: number;

  constructor(readonly dish: DishId) {
    const { portions = [], mug } = RECIPES[dish];
    this.model = copyOf(dish);
    this.portions = portions.map((portion, index) => ({ portion, model: this.model.children[index + 1] }));
    this.mug = mug && this.model.children[portions.length + 1];
    this.scale = mug?.scale ?? 1;
  }

  get hasMug(): boolean {
    return this.mug !== undefined;
  }

  /** Lifts the mug this far, in the dish's own directions, and tips it towards whoever the dish faces. */
  lift({ x, y, z }: Vector3, tilt: number): void {
    const rest = RECIPES[this.dish].mug?.at;
    if (!rest) return;
    this.mug?.position.set(rest[0] + x, rest[1] + y, rest[2] + z);
    this.mug?.rotation.set(tilt, 0, 0);
  }

  /** Shows it with only some of the food or drink left, from 1 to 0. */
  leave(left: number): void {
    for (const { portion, model } of this.portions) {
      const [from, to] = portion.goes;
      const size = 1 - MathUtils.clamp((1 - left - from) / (to - from), 0, 1);
      model.visible = size > 0.02;
      if (portion.sliced) model.scale.x = size;
      else model.scale.setScalar(size);
    }
    const drink = this.mug?.children[1];
    if (!drink) return;
    drink.visible = left > 0.02;
    drink.position.y = FULL * this.scale * MathUtils.lerp(DREGS.height, 1, left);
    drink.scale.set(MathUtils.lerp(DREGS.width, 1, left), 1, MathUtils.lerp(DREGS.width, 1, left));
  }
}
