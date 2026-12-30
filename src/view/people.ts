import { Group, type Object3D } from "three";
import type { Day } from "../cafe/day";
import { type Layout, PAVING, WALL_THICKNESS } from "../cafe/layout";
import { outdoors } from "../cafe/floor";
import type { Worker } from "../cafe/shift";
import { ROLES, type Role } from "../cafe/staff";
import { blend, type Walker } from "../cafe/walking";
import { PART_CATALOG } from "../core/catalog";
import { pickCatalogCharacter } from "../core/compose";
import { createRandom } from "../core/random";
import { strideLength } from "../scene/animation";
import { CharacterFactory } from "../scene/character";
import type { Flat } from "../three/avoidance";
import { outfitFor } from "../three/outfit";
import { PoseLibrary } from "../three/poses";
import { type Shown, Tableware } from "./tableware";

const VOXEL = 0.017;
const SCULPT_SEED = 1;
const LOOKS = 16;
const FIRST_LOOK = 100;

const STAFF_LOOKS = 5;
const UNIFORMS: Record<Role, string> = { barista: "#1f5a4c", cook: "#f4ede0", waiter: "#c7472f" };

interface Actor extends ReturnType<PoseLibrary["adopt"]> {
  look: string;
  object: Group;
  stride: number;
}

/** The outfits people come in: each of the guests' own, or a uniform on one of a few faces. */
interface Look {
  name: string;
  seed: number;
  uniform?: string;
}

const guestLook = (look: number): Look => ({ name: `guest${look % LOOKS}`, seed: FIRST_LOOK + (look % LOOKS) });
const staffLook = ({ role, look }: Pick<Worker, "role" | "look">): Look => ({
  name: `${role}${look % STAFF_LOOKS}`,
  seed: 11 + (look % STAFF_LOOKS) * 13,
  uniform: UNIFORMS[role],
});

/** The height of the ground: up a step from the pavement at the door. */
function groundAt(layout: Layout, position: Flat): number {
  if (!outdoors(layout, position)) return 0;
  const step = -0.5 - WALL_THICKNESS;
  const onto = position.z > layout.rows - 0.5 ? 0 : Math.min(1, Math.max(0, (position.x - (step - 0.2)) / 0.3));
  return PAVING.top * (1 - onto);
}

/** Dresses the guests and staff and shows them, keeping people who have left to use again. */
export class People {
  private readonly factory = new CharacterFactory(SCULPT_SEED, VOXEL);
  private readonly poses = new PoseLibrary();
  private readonly spare = new Map<string, Actor[]>();
  private readonly present = new Map<string, Actor>();
  private readonly tableware: Tableware;

  constructor(private readonly scene: Object3D) {
    this.tableware = new Tableware(scene);
  }

  /** Sculpts everyone who could come or be hired, then draws them and the food once, so nothing stutters into view later. */
  async prepare(progress: (ready: number, all: number) => void, draw: () => void): Promise<void> {
    const staff = (Object.keys(ROLES) as Role[]).flatMap((role) => Array.from({ length: STAFF_LOOKS }, (_, look) => staffLook({ role, look })));
    const looks = [...staff, ...Array.from({ length: LOOKS }, (_, look) => guestLook(look))];
    const actors: Actor[] = [];
    for (const [index, look] of looks.entries()) {
      progress(index, looks.length);
      await new Promise((resolve) => setTimeout(resolve));
      const actor = this.dress(look);
      actor.show("idle", 0);
      actors.push(actor);
    }
    const everything = [...actors.map(({ object }) => object), ...Tableware.samples()];
    this.scene.add(...everything);
    draw();
    this.scene.remove(...everything);
    for (const actor of actors) this.putAway(actor);
  }

  /** Shows everyone part-way through a step of a day, and says where the chairs they are using stand. */
  show(before: Day | undefined, day: Day | undefined, t: number): Map<number, number> {
    const chairs = new Map<number, number>();
    const [guests, staff] = [day?.guests ?? [], day?.staff ?? []];
    this.clear(new Set([...guests.map(({ id }) => `guest${id}`), ...staff.map(({ id }) => `staff${id}`)]));
    if (!day) {
      this.tableware.clear();
      return chairs;
    }
    const eaten = new Map<number, number>();
    const [seated, working] = [new Map<number, Shown>(), new Map<number, Shown>()];
    for (const guest of guests) {
      const from = before?.guests.find(({ id }) => id === guest.id) ?? guest;
      seated.set(guest.id, this.stand(`guest${guest.id}`, guestLook(guest.look), day.layout, from, guest, t));
      const { activity } = guest;
      if (!("seat" in activity)) continue;
      if (guest.chair !== undefined) chairs.set(activity.seat.id, (from.chair ?? guest.chair) * (1 - t) + guest.chair * t);
      if (activity.kind === "seated") {
        const was = from.activity.kind === "seated" ? from.activity.eaten : activity.eaten;
        eaten.set(guest.id, was + (activity.eaten - was) * t);
      }
    }
    for (const worker of staff) {
      const from = before?.staff.find(({ id }) => id === worker.id) ?? worker;
      working.set(worker.id, this.stand(`staff${worker.id}`, staffLook(worker), day.layout, from, worker, t));
    }
    this.tableware.show(day, eaten, seated, working);
    return chairs;
  }

  private stand(key: string, look: Look, layout: Layout, from: Walker, to: Walker, t: number): Shown {
    let actor = this.present.get(key);
    if (!actor) {
      actor = this.spare.get(look.name)?.pop() ?? this.dress(look);
      this.present.set(key, actor);
      this.scene.add(actor.object);
    }
    const { position, yaw, pose } = blend(from, to, t);
    actor.object.position.set(position.x, groundAt(layout, position), position.z);
    actor.object.rotation.y = yaw;
    actor.show(pose.clip, pose.walked === undefined ? pose.cycle : pose.walked / actor.stride);
    return { object: actor.object, pose, hand: actor.hand };
  }

  private clear(staying: ReadonlySet<string>): void {
    for (const [key, actor] of this.present) {
      if (staying.has(key)) continue;
      this.scene.remove(actor.object);
      this.present.delete(key);
      this.putAway(actor);
    }
  }

  private putAway(actor: Actor): void {
    this.spare.set(actor.look, [...(this.spare.get(actor.look) ?? []), actor]);
  }

  private dress({ name, seed, uniform }: Look): Actor {
    const character = pickCatalogCharacter(PART_CATALOG, createRandom(seed));
    if (uniform) {
      character.parts.top = { variant: "tshirt", tint: uniform };
      delete character.parts.hat;
    }
    const { body, parts } = outfitFor(PART_CATALOG, character);
    const rig = this.factory.dress(body, parts);
    const object = new Group();
    object.add(rig.root);
    return { look: name, object, stride: strideLength(rig.shape), ...this.poses.adopt(rig) };
  }
}
