import { Group, type Object3D } from "three";
import { blendGuest, type Guest } from "../cafe/guests";
import { type Layout, PAVING, WALL_THICKNESS } from "../cafe/layout";
import { outdoors } from "../cafe/floor";
import { PART_CATALOG } from "../core/catalog";
import { pickCatalogCharacter } from "../core/compose";
import { createRandom } from "../core/random";
import { strideLength } from "../scene/animation";
import { CharacterFactory } from "../scene/character";
import type { Flat } from "../three/avoidance";
import { outfitFor } from "../three/outfit";
import { PoseLibrary } from "../three/poses";

const VOXEL = 0.017;
const SCULPT_SEED = 1;
const LOOKS = 16;
const FIRST_LOOK = 100;

interface Actor {
  look: number;
  object: Group;
  stride: number;
  show: (clip: string, cycle: number) => void;
}

/** The height of the ground: up a step from the pavement at the door. */
function groundAt(layout: Layout, position: Flat): number {
  if (!outdoors(layout, position)) return 0;
  const step = -0.5 - WALL_THICKNESS;
  const onto = position.z > layout.rows - 0.5 ? 0 : Math.min(1, Math.max(0, (position.x - (step - 0.2)) / 0.3));
  return PAVING.top * (1 - onto);
}

/** Dresses the guests and shows them, keeping people who have left to use again. */
export class People {
  private readonly factory = new CharacterFactory(SCULPT_SEED, VOXEL);
  private readonly poses = new PoseLibrary();
  private readonly spare = new Map<number, Actor[]>();
  private readonly present = new Map<number, Actor>();

  constructor(private readonly scene: Object3D) {}

  /** Sculpts everyone before the doors open, so nobody stutters into view. */
  async prepare(): Promise<void> {
    for (let look = 0; look < LOOKS; look++) {
      await new Promise((resolve) => setTimeout(resolve));
      this.spare.set(look, [this.dress(look)]);
    }
  }

  /** Shows everyone part-way through a step, and says where the chairs they are using stand. */
  show(layout: Layout, from: readonly Guest[], to: readonly Guest[], t: number): Map<number, number> {
    const chairs = new Map<number, number>();
    const before = new Map(from.map((guest) => [guest.id, guest]));
    const staying = new Set(to.map(({ id }) => id));
    for (const [id, actor] of this.present) {
      if (staying.has(id)) continue;
      this.scene.remove(actor.object);
      this.present.delete(id);
      this.spare.get(actor.look)?.push(actor);
    }
    for (const guest of to) {
      const actor = this.present.get(guest.id) ?? this.enter(guest);
      const { position, yaw, pose, chair } = blendGuest(before.get(guest.id) ?? guest, guest, t);
      actor.object.position.set(position.x, groundAt(layout, position), position.z);
      actor.object.rotation.y = yaw;
      actor.show(pose.clip, pose.walked === undefined ? pose.cycle : pose.walked / actor.stride);
      if (chair !== undefined && "seat" in guest.activity) chairs.set(guest.activity.seat.id, chair);
    }
    return chairs;
  }

  private enter({ id, look }: Guest): Actor {
    const actor = this.spare.get(look % LOOKS)?.pop() ?? this.dress(look % LOOKS);
    this.present.set(id, actor);
    this.scene.add(actor.object);
    return actor;
  }

  private dress(look: number): Actor {
    const { body, parts } = outfitFor(PART_CATALOG, pickCatalogCharacter(PART_CATALOG, createRandom(FIRST_LOOK + look)));
    const rig = this.factory.dress(body, parts);
    const object = new Group();
    object.add(rig.root);
    return { look, object, stride: strideLength(rig.shape), show: this.poses.adopt(rig) };
  }
}
