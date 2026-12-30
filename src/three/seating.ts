import { CatmullRomCurve3, Vector3 } from "three";
import { clipSeconds, findClip, HAUL_DISTANCE, SCOOT_DISTANCE, scootTravel } from "../scene/animation";
import { bodyShape, DEFAULT_BODY_PARAMS } from "../scene/rig";
import { SERVED } from "../scene/service";
import type { Flat } from "./avoidance";

export const TABLE_RADIUS = 0.46;
export const CHAIR = { width: 0.42, depth: 0.42, back: 0.05 } as const;

const { hip, knee } = bodyShape(DEFAULT_BODY_PARAMS);
const HIPS_BEHIND_FEET = hip[1] - knee[1];
/** An occupied chair's centre from the table's centre: near its own tile's centre, drawn up to the table. */
const CHAIR_AT = 0.76;
export const FEET_AT = CHAIR_AT - HIPS_BEHIND_FEET;
/** Where a guest's dish stands on the table. */
export const DISH_AT: Spot = { out: FEET_AT - SERVED.ahead, across: 0 };
const PULL = SCOOT_DISTANCE;
const PULLED_CHAIR = CHAIR_AT + PULL;
/** Where an empty chair waits, its seat under the table, just clear of the chairs either side. */
export const TUCKED_CHAIR = PULLED_CHAIR - HAUL_DISTANCE;
const BACK_OF_CHAIR = CHAIR.depth / 2 + CHAIR.back;
/** From the chair's centre back to the feet of someone with their hands on its back. */
const BEHIND_CHAIR = CHAIR.depth / 2 + CHAIR.back / 2 + 0.31;
const GRIP_AT = TUCKED_CHAIR + BEHIND_CHAIR;
const APPROACH_AT = PULLED_CHAIR + BEHIND_CHAIR;
/** The furthest a chair's back ever gets from the table's centre. */
export const CHAIR_REACH = PULLED_CHAIR + BACK_OF_CHAIR;

/** Distances from the table's centre: out along the chair's side, and across it towards the side people walk round. */
export interface Spot {
  out: number;
  across: number;
}

export interface Seat {
  /** The chair's piece id. */
  id: number;
  /** The middle of its table. */
  centre: Flat;
  /** The way from the table to the chair. */
  side: Flat;
  /** Which side of the chair people walk round. */
  round: 1 | -1;
}

export function seatPoint({ centre, side, round }: Seat, { out, across }: Spot): Flat {
  const aside = across * round;
  return { x: centre.x + side.x * out + side.z * aside, z: centre.z + side.z * out - side.x * aside };
}

/** The yaw of someone at this seat facing along a heading. */
export function headingAt({ side, round }: Seat, { out, across }: Spot): number {
  const aside = across * round;
  return Math.atan2(side.x * out + side.z * aside, side.z * out - side.x * aside);
}

/** Where someone stands to start using a seat, and ends up when they are done with it. */
export function approachOf(seat: Seat): Flat {
  return seatPoint(seat, { out: APPROACH_AT, across: 0 });
}

/** From behind the pulled-out chair, round its side, to standing in front of it. */
const ROUND = new CatmullRomCurve3(
  [
    [APPROACH_AT, 0],
    [APPROACH_AT - 0.08, 0.4],
    [PULLED_CHAIR, 0.54],
    [FEET_AT + PULL + 0.06, 0.42],
    [FEET_AT + PULL, 0],
  ].map(([out, across]) => new Vector3(out, 0, across)),
  false,
  "centripetal",
);

const PATH_SAMPLES = 24;
/** Everywhere someone's feet go between the approach and sitting down. */
export const VISIT_PATH: readonly Spot[] = [
  ...Array.from({ length: PATH_SAMPLES + 1 }, (_, index) => ROUND.getPointAt(index / PATH_SAMPLES)).map(({ x, z }) => ({ out: x, across: z })),
  { out: GRIP_AT, across: 0 },
  { out: FEET_AT + PULL / 2, across: 0 },
  { out: FEET_AT, across: 0 },
];

const WALK_SPEED = 0.95;
const TURN_SECONDS = 0.18;
const seconds = (clip: string): number => clipSeconds(findClip(clip));

const STAGES = [
  { name: "approach", seconds: HAUL_DISTANCE / WALK_SPEED },
  { name: "reach", seconds: seconds("reach") },
  { name: "haul", seconds: seconds("haul") },
  { name: "release", seconds: seconds("reach") },
  { name: "turnAside", seconds: TURN_SECONDS },
  { name: "round", seconds: ROUND.getLength() / WALK_SPEED },
  { name: "turnBack", seconds: TURN_SECONDS },
  { name: "sit", seconds: seconds("sit") },
  { name: "scoot", seconds: seconds("scoot") },
  { name: "settle", seconds: seconds("settle") },
] as const;
type Stage = (typeof STAGES)[number]["name"];

/** How long sitting down takes, and getting up again. */
export const ARRIVE_SECONDS = STAGES.reduce((total, stage) => total + stage.seconds, 0);
/** One breath. Someone who gets up after whole breaths is back where the "seated" clip began. */
export const SEATED_SECONDS = seconds("seated");

interface VisitMoment {
  feet: Spot;
  /** Distance of the chair from the table's centre. */
  chair: number;
  /** The way they face, as a direction between two spots. */
  heading: Spot;
  clip: string;
  cycle: number;
  /** Distance covered, when the clip is a walk paced by it. */
  walked?: number;
}

const TOWARDS_TABLE: Spot = { out: -1, across: 0 };
const AWAY: Spot = { out: 1, across: 0 };

function roundMoment(t: number, leaving: boolean): Pick<VisitMoment, "feet" | "heading"> {
  const at = ROUND.getPointAt(t);
  const along = ROUND.getTangentAt(t).multiplyScalar(leaving ? -1 : 1);
  return { feet: { out: at.x, across: at.z }, heading: { out: along.x, across: along.z } };
}

function stageMoment(stage: Stage, t: number, leaving: boolean): VisitMoment {
  const behind = (out: number) => ({ feet: { out, across: 0 }, heading: TOWARDS_TABLE });
  const seated = (pull: number) => ({ feet: { out: FEET_AT + pull, across: 0 }, heading: TOWARDS_TABLE, chair: CHAIR_AT + pull });
  const idle = { clip: "idle", cycle: 0 };
  switch (stage) {
    case "approach":
      return {
        ...behind(APPROACH_AT - HAUL_DISTANCE * t),
        ...(leaving && { heading: AWAY }),
        chair: TUCKED_CHAIR,
        clip: "walk",
        cycle: 0,
        walked: HAUL_DISTANCE * (leaving ? 1 - t : t),
      };
    case "reach":
      return { ...behind(GRIP_AT), chair: TUCKED_CHAIR, clip: "reach", cycle: t };
    case "haul":
      return { ...behind(GRIP_AT + HAUL_DISTANCE * t), chair: TUCKED_CHAIR + HAUL_DISTANCE * t, clip: "haul", cycle: t };
    case "release":
      return { ...behind(APPROACH_AT), chair: PULLED_CHAIR, clip: "reach", cycle: 1 - t };
    case "turnAside":
      return { ...roundMoment(0, leaving), ...(leaving && { heading: TOWARDS_TABLE }), chair: PULLED_CHAIR, ...idle };
    case "round":
      return {
        ...roundMoment(t, leaving),
        chair: PULLED_CHAIR,
        clip: "walk",
        cycle: 0,
        walked: ROUND.getLength() * (leaving ? 1 - t : t),
      };
    case "turnBack":
      return { ...roundMoment(1, leaving), ...(!leaving && { heading: TOWARDS_TABLE }), chair: PULLED_CHAIR, ...idle };
    case "sit":
      return { ...seated(PULL), clip: "sit", cycle: t };
    case "scoot":
      return { ...seated(PULL - scootTravel(t)), clip: "scoot", cycle: t };
    case "settle":
      return { ...seated(0), clip: "settle", cycle: t };
  }
}

function momentBefore(left: number, leaving: boolean): VisitMoment {
  for (const stage of STAGES) {
    if (left < stage.seconds) return stageMoment(stage.name, left / stage.seconds, leaving);
    left -= stage.seconds;
  }
  return stageMoment("settle", 1, leaving);
}

/** Someone pulling out the chair, walking round it and sitting down, or undefined once they have. */
export function sittingDown(elapsed: number): VisitMoment | undefined {
  return elapsed < ARRIVE_SECONDS ? momentBefore(elapsed, false) : undefined;
}

export function seated(elapsed: number): VisitMoment {
  return { ...stageMoment("settle", 1, false), clip: "seated", cycle: elapsed / SEATED_SECONDS };
}

/** The same as sitting down, in reverse, or undefined once they are back where they started. */
export function gettingUp(elapsed: number): VisitMoment | undefined {
  return elapsed < ARRIVE_SECONDS ? momentBefore(ARRIVE_SECONDS - elapsed, true) : undefined;
}
