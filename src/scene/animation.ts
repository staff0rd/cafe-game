import { MathUtils } from "three";
import {
  ARM_HANG,
  blendPose,
  ease,
  flatFootedLeg,
  HANGING,
  LEG_LENGTH,
  ON_CHAIR_BACK,
  ON_CHAIR_SEAT,
  ON_TABLE,
  onChair,
  type Pose,
  SEATED_LEAN,
  SEATED_THIGH,
  steps,
  upperBody,
} from "./pose";
import { type BodyShape, SIDES } from "./rig";
import { type Clip, serviceClips } from "./service";

const WALK_THIGH = [26, 20, 5, -10, -22, -8, 24, 33];
const WALK_KNEE = [4, 14, 5, 3, 14, 50, 64, 28];
const WALK_FOOT = [18, 0, 0, -10, -34, -48, -16, 8];
const WALK_ARM = [-26, -21, -7, 9, 22, 19, 7, -10];
const WALK_FRAMES = WALK_THIGH.length;
const IDLE_FRAMES = 6;
const IDLE_LIFT = 0.022;

function walkPose(frame: number): Pose {
  const phase = (2 * Math.PI * frame) / WALK_FRAMES;
  const cos = Math.cos(phase);
  const sin = Math.sin(phase);
  const pose: Pose = {
    hips: [0, -3 * sin, -7 * cos],
    spine: [-3, 2 * sin, 6 * cos],
    chest: [-2, 0, 8 * cos],
    head: [3, 1.5 * sin, -6 * cos],
  };
  for (const [index, side] of SIDES.entries()) {
    const step = (frame + (index * WALK_FRAMES) / 2) % WALK_FRAMES;
    const swing = WALK_ARM[step];
    pose[side.thigh] = [WALK_THIGH[step], 0, 0];
    pose[side.shin] = [-WALK_KNEE[step], 0, 0];
    pose[side.foot] = [WALK_FOOT[step] - WALK_THIGH[step] + WALK_KNEE[step], 0, 0];
    pose[side.upperArm] = [swing, ARM_HANG * side.sign, 0];
    pose[side.forearm] = [16 + Math.max(0, swing) * 0.5, 6 * side.sign, 0];
  }
  return pose;
}

function idlePose(phase: number): Pose {
  const breath = (1 - Math.cos(phase)) / 2;
  const pose: Pose = {
    lift: IDLE_LIFT * breath,
    chest: [2 * breath, 0, 0],
    head: [-2 * breath, 0, 3 * Math.sin(phase)],
  };
  for (const side of SIDES) {
    pose[side.upperArm] = [2 + 3 * breath, (ARM_HANG - 3 * breath) * side.sign, 0];
    pose[side.forearm] = [12 + 3 * breath, 6 * side.sign, 0];
  }
  return pose;
}

const HAUL_LEAN = -9;
const SEATED_FRAMES = 8;

/** How far the two backward steps of the "haul" clip go. */
export const HAUL_DISTANCE = 0.66;
/** Where each foot is ahead of the hips, in eighths of that distance, and whether it is off the ground. */
const HAUL_STEPS: readonly (readonly [ahead: number, raised: boolean])[][] = [
  [[0, false], [-1.25, true], [-2, false], [-1, false], [0, false], [1, false], [2, false], [1.25, true], [0, false]],
  [[0, false], [1, false], [2, false], [1.25, true], [0, true], [-1.25, true], [-2, false], [-1, false], [0, false]],
];

function haulPose(frame: number): Pose {
  const pose = upperBody(HAUL_LEAN, ON_CHAIR_BACK);
  for (const [index, side] of SIDES.entries()) {
    const [ahead, raised] = HAUL_STEPS[index][frame];
    const swing = MathUtils.radToDeg(Math.asin((ahead * HAUL_DISTANCE) / 8 / LEG_LENGTH));
    flatFootedLeg(pose, side, swing + (raised ? 14 : 0), raised ? -28 : 0);
  }
  return pose;
}

const SIT_KEYS: readonly (readonly [thigh: number, shin: number, lean: number, arms: number])[] = [
  [0, 0, 0, 0],
  [22, -34, -9, 0.1],
  [48, -66, -16, 0.5],
  [72, -84, -13, 1],
  [SEATED_THIGH, -SEATED_THIGH, SEATED_LEAN, 1],
];

function sitPose([thigh, shin, lean, arms]: (typeof SIT_KEYS)[number]): Pose {
  const pose: Pose = { ...upperBody(lean, HANGING, ON_CHAIR_SEAT, arms), planted: true };
  for (const side of SIDES) flatFootedLeg(pose, side, thigh, shin);
  return pose;
}

interface ScootKey {
  /** How far the feet are in front of where they rest. */
  reach: number;
  height: number;
  lean: number;
  travelled: number;
}

export const SCOOT_DISTANCE = 0.34;
const FOOT_REACH = SCOOT_DISTANCE / 2;
const FOOT_LIFT = 0.03;

/** Put the feet forward, then draw the chair up over them in one slide. */
const SCOOT_KEYS: readonly ScootKey[] = [
  { reach: 0, height: 0, lean: SEATED_LEAN, travelled: 0 },
  { reach: FOOT_REACH / 2, height: FOOT_LIFT, lean: SEATED_LEAN, travelled: 0 },
  ...steps(6).map((t) => ({
    reach: FOOT_REACH - SCOOT_DISTANCE * ease(t),
    height: 0,
    lean: SEATED_LEAN - 8 * Math.sin(Math.PI * t),
    travelled: SCOOT_DISTANCE * ease(t),
  })),
];

/** How far the chair has moved when the "scoot" clip is at this point. */
export function scootTravel(cycle: number): number {
  const at = Math.min(1, Math.max(0, cycle)) * (SCOOT_KEYS.length - 1);
  const index = Math.min(SCOOT_KEYS.length - 2, Math.floor(at));
  return MathUtils.lerp(SCOOT_KEYS[index].travelled, SCOOT_KEYS[index + 1].travelled, at - index);
}

function seatedPose(phase: number): Pose {
  const breath = (1 - Math.cos(phase)) / 2;
  return {
    ...onChair(upperBody(SEATED_LEAN, ON_TABLE)),
    chest: [SEATED_LEAN * 0.6 + 2 * breath, 0, 0],
    head: [-SEATED_LEAN - 3 * breath, 0, 16 * Math.sin(phase)],
  };
}

const IDLE: Clip = {
  name: "idle",
  fps: 3,
  poses: Array.from({ length: IDLE_FRAMES }, (_, frame) => idlePose((frame / IDLE_FRAMES) * 2 * Math.PI)),
};
const WALK: Clip = { name: "walk", fps: 8, poses: Array.from({ length: WALK_FRAMES }, (_, frame) => walkPose(frame)) };

const CLIPS: readonly Clip[] = [
  IDLE,
  WALK,
  ...serviceClips(IDLE, WALK, seatedPose(0)),
  { name: "reach", fps: 12, once: true, poses: steps(4).map((t) => upperBody(HAUL_LEAN * ease(t), HANGING, ON_CHAIR_BACK, ease(t))) },
  { name: "haul", fps: 9, once: true, poses: HAUL_STEPS[0].map((_, frame) => haulPose(frame)) },
  { name: "sit", fps: 5, once: true, poses: SIT_KEYS.map(sitPose) },
  {
    name: "scoot",
    fps: 12,
    once: true,
    poses: SCOOT_KEYS.map(({ reach, height, lean }) => onChair(upperBody(lean, ON_CHAIR_SEAT), reach, height)),
  },
  {
    name: "settle",
    fps: 8,
    once: true,
    poses: steps(4).map((t) =>
      onChair(upperBody(SEATED_LEAN, ON_CHAIR_SEAT, ON_TABLE, ease(t)), -FOOT_REACH * (1 - ease(t)), FOOT_LIFT * Math.sin(Math.PI * t)),
    ),
  },
  {
    name: "seated",
    fps: 1.5,
    poses: Array.from({ length: SEATED_FRAMES }, (_, frame) => seatedPose((frame / SEATED_FRAMES) * 2 * Math.PI)),
  },
];

export function findClip(name: string): Clip {
  const found = CLIPS.find((candidate) => candidate.name === name);
  if (!found) throw new Error(`No ${name} clip`);
  return found;
}

export function clipSeconds({ poses, fps, once }: Clip): number {
  return (once ? poses.length - 1 : poses.length) / fps;
}

export function clipPose({ poses, once }: Clip, cycle: number): Pose {
  if (!once) return blendPose(poses, cycle);
  const last = poses.length - 1;
  return blendPose(poses, (Math.min(1, Math.max(0, cycle)) * last) / poses.length);
}

export function strideLength(shape: BodyShape): number {
  const leg = shape.hip[1] - shape.heel[1];
  const reach = Math.sin(MathUtils.degToRad(WALK_THIGH[0])) - Math.sin(MathUtils.degToRad(WALK_THIGH[WALK_FRAMES / 2]));
  return 2 * leg * reach * shape.height;
}
