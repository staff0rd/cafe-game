import { Group, type Object3D } from "three";
import type { Day } from "../cafe/day";
import { type Layout, PAVING, WALL_THICKNESS } from "../cafe/layout";
import { outdoors } from "../cafe/floor";
import type { DishId } from "../cafe/menu";
import type { Guest, Worker } from "../cafe/shift";
import { type Role, STARTING_STAFF } from "../cafe/staff";
import { blend, type Walker } from "../cafe/walking";
import { PART_CATALOG } from "../core/catalog";
import { pickCatalogCharacter } from "../core/compose";
import { createRandom } from "../core/random";
import { strideLength } from "../scene/animation";
import { CharacterFactory } from "../scene/character";
import type { Flat } from "../three/avoidance";
import { outfitFor } from "../three/outfit";
import { PoseLibrary } from "../three/poses";
import { headingAt, type Seat, seatPoint } from "../three/seating";
import { foodModel } from "./food";

const VOXEL = 0.017;
const SCULPT_SEED = 1;
const LOOKS = 16;
const FIRST_LOOK = 100;

const STAFF_LOOKS = 5;
const UNIFORMS: Record<Role, string> = { barista: "#1f5a4c", cook: "#f4ede0", waiter: "#c7472f" };
/** In front of a waiter's chest, and on the table in front of a guest. */
const CARRIED = { up: 0.95, ahead: 0.36 };
const SERVED = { up: 0.662, out: 0.27 };

interface Actor {
  look: string;
  object: Group;
  stride: number;
  show: (clip: string, cycle: number) => void;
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

/** A dish that comes and goes, such as one in a waiter's hands. */
class Plate {
  private shown?: { dish: DishId; model: Group };

  constructor(private readonly holder: Object3D) {}

  show(dish: DishId | undefined, place: (model: Group) => void): void {
    if (this.shown && this.shown.dish !== dish) {
      this.holder.remove(this.shown.model);
      this.shown = undefined;
    }
    if (!dish || this.shown) return;
    const model = foodModel(dish);
    place(model);
    this.holder.add(model);
    this.shown = { dish, model };
  }
}

/** Dresses the guests and staff and shows them, keeping people who have left to use again. */
export class People {
  private readonly factory = new CharacterFactory(SCULPT_SEED, VOXEL);
  private readonly poses = new PoseLibrary();
  private readonly spare = new Map<string, Actor[]>();
  private readonly present = new Map<string, Actor>();
  /** What each person has in their hands, or on the table in front of them. */
  private readonly plates = new Map<string, Plate>();

  constructor(private readonly scene: Object3D) {}

  /** Sculpts everyone before the doors open, so nobody stutters into view. */
  async prepare(): Promise<void> {
    const looks = [...STARTING_STAFF.map(staffLook), ...Array.from({ length: LOOKS }, (_, look) => guestLook(look))];
    for (const look of looks) {
      await new Promise((resolve) => setTimeout(resolve));
      this.putAway(this.dress(look));
    }
  }

  /** Shows everyone part-way through a step of a day, and says where the chairs they are using stand. */
  show(before: Day | undefined, day: Day | undefined, t: number): Map<number, number> {
    const chairs = new Map<number, number>();
    const [guests, staff] = [day?.guests ?? [], day?.staff ?? []];
    this.clear(new Set([...guests.map(({ id }) => `guest${id}`), ...staff.map(({ id }) => `staff${id}`)]));
    if (!day) return chairs;

    for (const guest of guests) {
      const from = before?.guests.find(({ id }) => id === guest.id) ?? guest;
      this.stand(`guest${guest.id}`, guestLook(guest.look), day.layout, from, guest, t);
      const { activity, order } = guest;
      if (!("seat" in activity)) continue;
      if (guest.chair !== undefined) chairs.set(activity.seat.id, (from.chair ?? guest.chair) * (1 - t) + guest.chair * t);
      this.serve(guest, activity.seat, order?.stage === "eating" ? order.dish : undefined);
    }
    for (const worker of staff) {
      const from = before?.staff.find(({ id }) => id === worker.id) ?? worker;
      const { object } = this.stand(`staff${worker.id}`, staffLook(worker), day.layout, from, worker, t);
      const { job } = worker;
      const carried = job?.kind === "serving" ? guests.find(({ id }) => id === job.guest)?.order : undefined;
      this.plateOf(`staff${worker.id}`, object).show(carried?.stage === "carried" ? carried.dish : undefined, (model) =>
        model.position.set(0, CARRIED.up, CARRIED.ahead),
      );
    }
    return chairs;
  }

  private serve({ id }: Guest, seat: Seat, dish: DishId | undefined): void {
    this.plateOf(`guest${id}`, this.scene).show(dish, (model) => {
      const { x, z } = seatPoint(seat, { out: SERVED.out, across: 0 });
      model.position.set(x, SERVED.up, z);
      model.rotation.y = headingAt(seat, { out: 1, across: 0 });
    });
  }

  private stand(key: string, look: Look, layout: Layout, from: Walker, to: Walker, t: number): Actor {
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
    return actor;
  }

  private clear(staying: ReadonlySet<string>): void {
    for (const [key, actor] of this.present) {
      if (staying.has(key)) continue;
      this.plates.get(key)?.show(undefined, () => {});
      this.plates.delete(key);
      this.scene.remove(actor.object);
      this.present.delete(key);
      this.putAway(actor);
    }
  }

  private plateOf(key: string, holder: Object3D): Plate {
    let plate = this.plates.get(key);
    if (!plate) this.plates.set(key, (plate = new Plate(holder)));
    return plate;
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
    return { look: name, object, stride: strideLength(rig.shape), show: this.poses.adopt(rig) };
  }
}
