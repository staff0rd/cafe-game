import { MathUtils, Matrix4, Quaternion, Vector3 } from "three";
import { type BodyShape, bodyShape, BONES, type BoneName, DEFAULT_BODY_PARAMS, type Rig, SIDES } from "./rig";
import type { Vec3 } from "./sculpt/fields";

/** Degrees: swing forward/back, lean to the character's right, turn to its left. */
type Turn = readonly [swing: number, lean: number, turn: number];

export type Hand = "left" | "right";

/** Somewhere to put the middle of a hand, whatever the size of the body. */
export interface Reach {
  /** In metres from the ground between their feet: to their left, up and ahead. */
  to: Vec3;
  /** How far, from 0 to 1, the hand has gone from there to near the mouth. */
  lifted?: number;
  /** Where near the mouth, from the mouth itself. */
  nearMouth?: Vec3;
  /** How much of the way, from 0 to 1, the arm has turned from how the pose has it. */
  held: number;
}

export type Pose = Partial<Record<BoneName, Turn>> & {
  hands?: Partial<Record<Hand, Reach>>;
  lift?: number;
  /** Keeps the feet where they stand and moves the hips instead. */
  planted?: boolean;
  /** Keeps the hips where they are on a chair, whatever the feet do. */
  onChair?: boolean;
};

const REST: Turn = [0, 0, 0];
export const ARM_HANG = 20;

/** Degrees: upper arm swing and lean, then forearm swing and turn inwards. */
export type Arms = readonly [upperSwing: number, upperLean: number, foreSwing: number, foreTurn: number];

export const HANGING: Arms = [2, ARM_HANG, 12, 0];
/** Hands on top of a chair back a short reach in front. */
export const ON_CHAIR_BACK: Arms = [13, 33, 69, -35];
/** Hands holding the sides of the seat underneath. */
export const ON_CHAIR_SEAT: Arms = [-6, ARM_HANG, 9, -6];
export const ON_TABLE: Arms = [34, ARM_HANG, 62, -38];

const { hip: HIP, knee: KNEE, ankle: ANKLE } = bodyShape(DEFAULT_BODY_PARAMS);
export const LEG_LENGTH = HIP[1] - ANKLE[1];

export const SEATED_THIGH = 88;
export const SEATED_LEAN = 2;

export const ease = (t: number): number => t * t * (3 - 2 * t);
export const steps = (count: number): number[] => Array.from({ length: count + 1 }, (_, index) => index / count);

export function upperBody(lean: number, from: Arms, to: Arms = from, t = 0): Pose {
  const pose: Pose = { spine: [lean, 0, 0], chest: [lean * 0.6, 0, 0], head: [-lean, 0, 0] };
  const [upperSwing, upperLean, foreSwing, foreTurn] = from.map((angle, index) => MathUtils.lerp(angle, to[index], t));
  for (const side of SIDES) {
    pose[side.upperArm] = [upperSwing, upperLean * side.sign, 0];
    pose[side.forearm] = [foreSwing, 6 * side.sign, foreTurn * side.sign];
  }
  return pose;
}

export function flatFootedLeg(pose: Pose, side: (typeof SIDES)[number], thigh: number, shin: number): void {
  pose[side.thigh] = [thigh, 0, 0];
  pose[side.shin] = [shin, 0, 0];
  pose[side.foot] = [-thigh - shin, 0, 0];
}

const THIGH: Bend = { length: Math.hypot(HIP[1] - KNEE[1], KNEE[2] - HIP[2]), rest: Math.atan2(KNEE[2] - HIP[2], HIP[1] - KNEE[1]) };
const SHIN: Bend = { length: Math.hypot(KNEE[1] - ANKLE[1], ANKLE[2] - KNEE[2]), rest: Math.atan2(ANKLE[2] - KNEE[2], KNEE[1] - ANKLE[1]) };

/** A leg bone's length and the angle it leans forward at rest. */
interface Bend {
  length: number;
  rest: number;
}

/** Bends both legs to put the feet this far in front of, and above, where they rest when seated. */
export function onChair(upper: Pose, reach = 0, height = 0): Pose {
  const resting = THIGH.rest + MathUtils.degToRad(SEATED_THIGH);
  const forward = THIGH.length * Math.sin(resting) + SHIN.length * Math.sin(SHIN.rest) + reach;
  const down = THIGH.length * Math.cos(resting) + SHIN.length * Math.cos(SHIN.rest) - height;
  const distance = Math.hypot(forward, down);
  const towards = Math.atan2(forward, down);
  const corner = (near: number, far: number): number => Math.acos((near ** 2 + distance ** 2 - far ** 2) / (2 * near * distance));
  const thigh = MathUtils.radToDeg(towards + corner(THIGH.length, SHIN.length) - THIGH.rest);
  const shin = MathUtils.radToDeg(towards - corner(SHIN.length, THIGH.length) - SHIN.rest) - thigh;
  const pose: Pose = { ...upper, onChair: true };
  for (const side of SIDES) flatFootedLeg(pose, side, thigh, shin);
  return pose;
}

const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [MathUtils.lerp(a[0], b[0], t), MathUtils.lerp(a[1], b[1], t), MathUtils.lerp(a[2], b[2], t)];

/** A hand that only one of the poses places turns towards that place, or away from it. */
function blendReach(from: Reach | undefined, to: Reach | undefined, t: number): Reach | undefined {
  const [a, b] = [from ?? (to && { ...to, held: 0 }), to ?? (from && { ...from, held: 0 })];
  if (!a || !b) return undefined;
  return {
    to: mix(a.to, b.to, t),
    lifted: MathUtils.lerp(a.lifted ?? 0, b.lifted ?? 0, t),
    nearMouth: a.nearMouth ?? b.nearMouth,
    held: MathUtils.lerp(a.held, b.held, t),
  };
}

export function blendPose(poses: readonly Pose[], cycle: number): Pose {
  const at = (((cycle % 1) + 1) % 1) * poses.length;
  const index = Math.floor(at);
  const t = at - index;
  const from = poses[index % poses.length];
  const to = poses[(index + 1) % poses.length];
  const pose: Pose = { lift: MathUtils.lerp(from.lift ?? 0, to.lift ?? 0, t) };
  if (from.planted) pose.planted = true;
  if (from.onChair) pose.onChair = true;
  if (from.hands || to.hands) {
    pose.hands = { left: blendReach(from.hands?.left, to.hands?.left, t), right: blendReach(from.hands?.right, to.hands?.right, t) };
  }
  for (const name of BONES) {
    const a = from[name];
    const b = to[name];
    if (!a && !b) continue;
    const [start, end] = [a ?? REST, b ?? REST];
    pose[name] = [MathUtils.lerp(start[0], end[0], t), MathUtils.lerp(start[1], end[1], t), MathUtils.lerp(start[2], end[2], t)];
  }
  return pose;
}

const contact = new Vector3();

function toRoot({ bones }: Rig, { foot, shin, thigh }: (typeof SIDES)[number], point: Vector3): Vector3 {
  for (const name of [foot, shin, thigh, "hips"] as const) point.applyEuler(bones[name].rotation).add(bones[name].position);
  return point;
}

function lowestFootContact(rig: Rig): number {
  const { shape } = rig;
  let lowest = Infinity;
  for (const side of SIDES) {
    for (const point of [shape.heel, shape.toe]) {
      contact.set((point[0] - shape.ankle[0]) * side.sign, point[1] - shape.ankle[1], point[2] - shape.ankle[2]);
      lowest = Math.min(lowest, toRoot(rig, side, contact).y);
    }
  }
  return lowest;
}

function footDrift(rig: Rig): number {
  const ankles = SIDES.map((side) => toRoot(rig, side, contact.set(0, 0, 0)).z);
  return (ankles[0] + ankles[1]) / 2 - rig.shape.ankle[2];
}

const SEATED_LEGS = onChair({});

function turnBones(rig: Rig, pose: Pose): void {
  for (const name of BONES) {
    const [swing, lean, turn] = pose[name] ?? REST;
    rig.bones[name].rotation.set(MathUtils.degToRad(-swing), MathUtils.degToRad(turn), MathUtils.degToRad(-lean));
  }
}

/** Just below the nose, from where the head turns. */
const MOUTH: Vec3 = [0, 0.135, 0.18];
/** The way elbows point when a hand is reaching for something, on the left. */
const ELBOW: Vec3 = [0.55, -1, -0.35];
const HANDS = [["left", SIDES[0]], ["right", SIDES[1]]] as const;

/** From the elbow to the middle of the hand. */
function forearmOf({ elbow, wrist }: BodyShape, sign: number): Vector3 {
  return new Vector3((wrist[0] + 0.022 - elbow[0]) * sign, wrist[1] - 0.055 - elbow[1], wrist[2] + 0.016 - elbow[2]);
}

/** Bends an arm to put its hand on a point given from the chest, or as near as it goes. */
function reachFor({ bones, rest, shape }: Rig, { sign, upperArm, forearm }: (typeof SIDES)[number], point: Vector3, held: number): void {
  const [upper, lower] = [new Vector3(...rest[forearm]), forearmOf(shape, sign)];
  const [a, b] = [upper.length(), lower.length()];
  const way = point.clone().sub(bones[upperArm].position);
  const distance = MathUtils.clamp(way.length(), Math.abs(a - b) + 1e-3, a + b - 1e-3);
  way.normalize();
  const along = (a * a + distance * distance - b * b) / (2 * distance);
  const bend = new Vector3(ELBOW[0] * sign, ELBOW[1], ELBOW[2]).projectOnPlane(way).setLength(Math.sqrt(Math.max(0, a * a - along * along)));
  const elbow = way.clone().multiplyScalar(along).add(bend);
  const wrist = way.multiplyScalar(distance).sub(elbow);
  const shoulderTurn = new Quaternion().setFromUnitVectors(upper.normalize(), elbow.normalize());
  const inUpperArm = wrist.applyQuaternion(shoulderTurn.clone().invert()).normalize();
  const elbowTurn = new Quaternion().setFromUnitVectors(lower.normalize(), inUpperArm);
  bones[upperArm].quaternion.slerp(shoulderTurn, held);
  bones[forearm].quaternion.slerp(elbowTurn, held);
}

function placeHands(rig: Rig, hands: NonNullable<Pose["hands"]>): void {
  const { bones, shape } = rig;
  const chest = new Matrix4();
  for (const name of ["hips", "spine", "chest"] as const) {
    bones[name].updateMatrix();
    chest.multiply(bones[name].matrix);
  }
  bones.head.updateMatrix();
  const toChest = chest.clone().invert();
  for (const [hand, side] of HANDS) {
    const reach = hands[hand];
    if (!reach || reach.held === 0) continue;
    const point = new Vector3(...reach.to).divideScalar(shape.height).applyMatrix4(toChest);
    if (reach.lifted) {
      const mouth = new Vector3(...MOUTH).applyMatrix4(bones.head.matrix).applyMatrix4(chest);
      point.lerp(mouth.add(new Vector3(...(reach.nearMouth ?? [0, 0, 0]))).applyMatrix4(toChest), reach.lifted);
    }
    reachFor(rig, side, point, reach.held);
  }
}

/** Where the middle of a hand is in metres from between their feet, given how their bones lie. */
export function handAt(forearm: Matrix4, shape: BodyShape, hand: Hand): Vector3 {
  return forearmOf(shape, hand === "left" ? 1 : -1)
    .applyMatrix4(forearm)
    .multiplyScalar(shape.height);
}

export function applyPose(rig: Rig, pose: Pose): void {
  for (const name of BONES) rig.bones[name].position.set(...rig.rest[name]);
  turnBones(rig, pose.onChair ? { ...pose, ...SEATED_LEGS } : pose);
  rig.bones.spine.position.y += pose.lift ?? 0;
  rig.bones.hips.position.y -= lowestFootContact(rig);
  if (pose.planted || pose.onChair) rig.bones.hips.position.z -= footDrift(rig);
  if (pose.onChair) turnBones(rig, pose);
  if (pose.hands) placeHands(rig, pose.hands);
}
