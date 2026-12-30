import { Group, type Object3D, Quaternion, Vector3 } from "three";
import type { DishId } from "../cafe/menu";
import { MATERIALS as M } from "./materials";
import { ball, Kit, lathe, roundedBox, tube } from "./shapes";

type Tool = "fork" | "knife" | "jug" | "morsel";

/** Lying along +z from the hand, a hand's width of handle behind it. */
function fork(kit: Kit): void {
  kit.add(M.steel, tube([[0, 0, -0.05], [0, 0.004, 0.04], [0, 0, 0.09]], 0.005, 8));
  kit.add(M.steel, roundedBox(0.026, 0.005, 0.03, 0.002), { at: [0, 0, 0.1] });
  for (const x of [-0.01, 0, 0.01]) kit.add(M.steel, roundedBox(0.004, 0.004, 0.035, 0.0015), { at: [x, 0, 0.128] });
}

function knife(kit: Kit): void {
  kit.add(M.black, roundedBox(0.02, 0.028, 0.11, 0.008), { at: [0, 0, 0.01] });
  kit.add(M.steel, roundedBox(0.004, 0.045, 0.17, 0.0018), { at: [0, -0.01, 0.15] });
}

function jug(kit: Kit): void {
  kit.add(M.steel, lathe([[0, 0], [0.045, 0], [0.05, 0.035], [0.036, 0.095], [0.043, 0.11], [0.037, 0.108], [0, 0.085]], 20), { at: [0.05, -0.05, 0.03] });
  kit.add(M.foam, lathe([[0, 0], [0.034, 0]], 16), { at: [0.05, 0.04, 0.03] });
  kit.add(M.steel, tube([[0.01, 0.03, 0.03], [-0.015, 0.015, 0.02], [-0.01, -0.02, 0.02], [0.006, -0.03, 0.03]], 0.006, 12));
}

const MORSELS: Partial<Record<DishId, (kit: Kit) => void>> = {
  cake: (kit) => {
    kit.add(M.cake, roundedBox(0.036, 0.03, 0.036, 0.008));
    kit.add(M.cream, roundedBox(0.036, 0.009, 0.036, 0.004), { at: [0, 0.018, 0] });
  },
  toastie: (kit) => {
    for (const y of [-0.013, 0.013]) kit.add(M.bread, roundedBox(0.055, 0.016, 0.05, 0.007), { at: [0, y, 0] });
    kit.add(M.yolk, roundedBox(0.054, 0.01, 0.049, 0.004));
  },
  eggs: (kit) => {
    kit.add(M.bread, roundedBox(0.038, 0.016, 0.036, 0.006));
    kit.add(M.cream, ball(0.018, 10), { at: [0, 0.012, 0], scale: [1, 0.5, 1] });
    kit.add(M.yolk, ball(0.009, 8), { at: [0, 0.02, 0] });
  },
};

const models = new Map<string, Group>();
const FORWARD = new Vector3(0, 0, 1);

/** Something in someone's hand, given in metres from between their feet. */
export class InHand {
  private shown?: { name: string; model: Group };

  constructor(private readonly holder: Object3D) {}

  show(tool: Tool, at: Vector3, towards?: Vector3, dish?: DishId): void {
    const name = `${tool}${dish ?? ""}`;
    if (this.shown?.name !== name) {
      this.hide();
      this.shown = { name, model: copyOf(tool, dish) };
      this.holder.add(this.shown.model);
    }
    const { model } = this.shown!;
    model.position.copy(at);
    if (towards) model.quaternion.copy(new Quaternion().setFromUnitVectors(FORWARD, towards.clone().normalize()));
  }

  hide(): void {
    if (this.shown) this.holder.remove(this.shown.model);
    this.shown = undefined;
  }
}

function copyOf(tool: Tool, dish?: DishId): Group {
  const name = `${tool}${dish ?? ""}`;
  let model = models.get(name);
  if (!model) {
    const kit = new Kit();
    const build = tool === "morsel" ? MORSELS[dish!] : { fork, knife, jug }[tool];
    build?.(kit);
    models.set(name, (model = kit.build()));
  }
  return model.clone();
}
