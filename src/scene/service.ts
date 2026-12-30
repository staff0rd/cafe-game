import { MathUtils } from "three";
import { blendPose, ease, HANGING, onChair, ON_TABLE, type Pose, type Reach, steps, upperBody } from "./pose";
import type { Vec3 } from "./sculpt/fields";

export interface Clip {
  name: string;
  fps: number;
  poses: Pose[];
  /** Plays from the first pose to the last and holds, instead of looping. */
  once?: boolean;
}

/** Metres above the ground, and ahead of whoever it belongs to. */
interface Place {
  up: number;
  ahead: number;
}

/** Where a dish is held, and where it stands in front of a guest. */
const HELD: Place = { up: 0.985, ahead: 0.34 };
export const SERVED: Place = { up: 0.662, ahead: 0.14 };

const LOOP_POSES = 32;
const loop = (name: string, seconds: number, poseAt: (cycle: number) => Pose): Clip => ({
  name,
  fps: LOOP_POSES / seconds,
  poses: Array.from({ length: LOOP_POSES }, (_, index) => poseAt(index / LOOP_POSES)),
});
const once = (name: string, seconds: number, poseAt: (t: number) => Pose): Clip => {
  const count = Math.ceil(seconds * 15);
  return { name, fps: count / seconds, once: true, poses: steps(count).map(poseAt) };
};

/** Getting from one pose to the first of a loop. */
const into = (from: Pose, { name, poses }: Clip): Clip => once(`start ${name}`, 0.45, (t) => blendPose([from, poses[0]], ease(t) / 2));

/** How far through a stretch of a cycle it is, easing in and out. */
const during = (cycle: number, from: number, to: number): number => ease(MathUtils.clamp((cycle - from) / (to - from), 0, 1));

/** From the middle of the hands up to the dish they hold. */
export const PALM_TO_DISH = 0.035;
const HOLD: Vec3 = [0.09, HELD.up - PALM_TO_DISH, HELD.ahead];
const AT_BENCH: Vec3 = [0.1, 0.87, 0.56];
const AT_TABLE: Vec3 = [0.1, 0.71, 0.5];

function bothHands([x, y, z]: Vec3, held = 1): Pose["hands"] {
  return { left: { to: [x, y, z], held }, right: { to: [-x, y, z], held } };
}

const between = (a: Vec3, b: Vec3, t: number): Vec3 => [MathUtils.lerp(a[0], b[0], t), MathUtils.lerp(a[1], b[1], t), MathUtils.lerp(a[2], b[2], t)];

/** Reaching out with empty hands for the first half, then drawing the dish in. */
function pickUpPose(t: number): Pose {
  const [out, back] = [during(t, 0, 0.5), during(t, 0.5, 1)];
  return { ...upperBody(-16 * (out - back), HANGING), hands: bothHands(between(AT_BENCH, HOLD, back), out) };
}

const TABLE_LEAN = -24;
const setDownPose = (t: number): Pose => ({ ...upperBody(TABLE_LEAN * ease(t), HANGING), hands: bothHands(between(HOLD, AT_TABLE, ease(t))) });
const letGoPose = (t: number): Pose => ({ ...upperBody(TABLE_LEAN * (1 - ease(t)), HANGING), hands: bothHands(AT_TABLE, 1 - ease(t)) });

/** Looking down at what the hands are doing. */
function busy(lean: number, down: number, turn: number, left: Vec3, right: Vec3): Pose {
  const pose = upperBody(lean, HANGING);
  return { ...pose, head: [-lean - down, 0, turn], hands: { left: { to: left, held: 1 }, right: { to: right, held: 1 } } };
}

/** One hand on a handle of the machine, the other swirling a jug of milk under the steam. */
function brewPose(cycle: number): Pose {
  const angle = 2 * Math.PI * cycle;
  const pull = during(cycle, 0.05, 0.3) - during(cycle, 0.6, 0.85);
  return busy(
    -9 + Math.cos(angle),
    8,
    -12 + 14 * pull,
    [0.2 + 0.07 * pull, 1.065 - 0.02 * pull, 0.55],
    [-0.25 + 0.022 * Math.cos(2 * angle), 0.985 + 0.02 * Math.cos(angle), 0.5 + 0.022 * Math.sin(2 * angle)],
  );
}

const CHOPS = 4;
/** One hand shaking the pan, the other cutting at the board. */
function cookPose(cycle: number): Pose {
  const angle = 2 * Math.PI * cycle;
  const chop = Math.abs(Math.sin(CHOPS * Math.PI * cycle));
  return busy(-11 + Math.cos(angle), 12, -14 + 5 * Math.cos(angle), [0.12, 0.945, 0.48 + 0.018 * Math.cos(2 * angle)], [
    -0.27 - 0.03 * Math.cos(angle),
    0.93 + 0.075 * chop,
    0.49,
  ]);
}

/** When in a mouthful the food leaves the plate and reaches the mouth. */
export const BITE = { taken: 0.26, eaten: 0.62 } as const;
/** While a sip is being drunk. */
export const SIP = { from: 0.42, to: 0.6 } as const;

/** From the hand to the end of what it eats with, at the plate and at the mouth. */
export const FORK = { atPlate: [0.05, -0.06, 0.09], atMouth: [0.06, 0.03, -0.1] } as const;
export const FINGERS = { atPlate: [0.03, -0.045, 0.06], atMouth: [0.045, 0.02, -0.07] } as const;
type Tool = typeof FORK | typeof FINGERS;

const biteLift = (cycle: number): number => during(cycle, 0.28, 0.54) - during(cycle, 0.68, 0.96);
const sipLift = (cycle: number): number => during(cycle, 0.08, 0.4) - during(cycle, SIP.to, 0.92);
/** How far a mug tips up as someone drinks from it, in radians. */
export const sipTilt = (cycle: number): number => 0.6 * (during(cycle, 0.3, 0.46) - during(cycle, 0.56, 0.7));
/** From the hand to what it holds out to eat, part-way through a mouthful. */
export const toMorsel = ({ atPlate, atMouth }: Tool, cycle: number): Vec3 => between(atPlate, atMouth, biteLift(cycle));

function seatedUpper(lean: number, down: number, right: Reach): Pose {
  return onChair({ ...upperBody(lean, ON_TABLE), head: [-lean - down, 0, 0], hands: { right } });
}

function bitePose(tool: Tool, cycle: number): Pose {
  const lifted = biteLift(cycle);
  const dig = during(cycle, 0, 0.14) - during(cycle, 0.14, BITE.taken);
  const [x, y, z] = tool.atPlate;
  return seatedUpper(-7 + 3 * lifted, 14 * (1 - lifted), {
    to: [-0.02 - x, SERVED.up + 0.06 - 0.025 * dig - y, SERVED.ahead - z + 0.02 * dig],
    lifted,
    nearMouth: [-tool.atMouth[0], -tool.atMouth[1], -tool.atMouth[2]],
    held: 1,
  });
}

/** Where a hand takes hold of the handle of a mug, from the middle of the mug's base. */
const GRIP: Vec3 = [-0.1, 0.06, -0.005];
/** Where each drink's mug stands, across and ahead of the middle of its dish. */
const MUGS = { "sip coffee": [0, 0.012, 0], "sip tea": [-0.1, 0, -0.05] } as const;
export type SipClip = keyof typeof MUGS;

/** Where the hand has to be to take hold of a mug on the table. */
export function gripFor(clip: SipClip): Vec3 {
  const [x, y, z] = MUGS[clip];
  return [x + GRIP[0], SERVED.up + y + GRIP[1], SERVED.ahead + z + GRIP[2]];
}

function sipPose(clip: SipClip, cycle: number): Pose {
  const lifted = sipLift(cycle);
  return seatedUpper(-4 + 4 * lifted, 8 * (1 - lifted) - 10 * sipTilt(cycle), {
    to: gripFor(clip),
    lifted,
    nearMouth: [GRIP[0], -0.02, 0.08],
    held: 1,
  });
}

/** Everything people do with food: working at a bench, carrying dishes, and eating and drinking in a chair. */
export function serviceClips(idle: Clip, walk: Clip, seated: Pose): Clip[] {
  const working = [loop("brew", 2.6, brewPose), loop("cook", 1.8, cookPose)];
  const meals = [
    loop("eat with fork", 2.4, (cycle) => bitePose(FORK, cycle)),
    loop("eat by hand", 2.4, (cycle) => bitePose(FINGERS, cycle)),
    ...(Object.keys(MUGS) as SipClip[]).map((name) => loop(name, 3.6, (cycle) => sipPose(name, cycle))),
  ];
  const laden = (name: string, { fps, poses }: Clip): Clip => ({ name, fps, poses: poses.map((pose) => ({ ...pose, hands: bothHands(HOLD) })) });
  return [
    laden("hold", idle),
    laden("carry", walk),
    once("pick up", 0.8, pickUpPose),
    once("set down", 0.6, setDownPose),
    once("let go", 0.4, letGoPose),
    ...working.flatMap((clip) => [into(idle.poses[0], clip), clip]),
    ...meals.flatMap((clip) => [into(seated, clip), clip]),
  ];
}
