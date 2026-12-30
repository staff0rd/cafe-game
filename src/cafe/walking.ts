import { type Body, type Flat, steer } from "../three/avoidance";
import type { Floor } from "./floor";

export const TURN_SPEED = 3 * Math.PI;
const IDLE_SECONDS = 2;

/** How long someone stands still once they decide to wait, so they don't flicker between standing and walking. */
const WAIT_SECONDS = 0.4;
const IMPATIENT_AFTER_SECONDS = 1;
const REROUTE_AFTER_SECONDS = 2;
const HEADWAY = 0.05;
const RETREAT = 0.9;
const RETREAT_DIRECTIONS = 16;

export interface ShownPose {
  clip: string;
  cycle: number;
  /** Distance covered, when the clip is a walk paced by it. */
  walked?: number;
}

export interface Walker {
  readonly position: Flat;
  readonly velocity: Flat;
  readonly yaw: number;
  readonly pose: ShownPose;
}

/** How someone is getting on with their route. */
interface Progress {
  /** Seconds left standing still to let others by. */
  wait: number;
  /** Seconds since they last got closer to the next turn. */
  stuck: number;
  closest: number;
}

export interface Journey {
  readonly route: readonly Flat[];
  readonly progress: Progress;
  /** Whether the next turn only makes room for others, so it can't be cut. */
  readonly retreating?: boolean;
}

const FRESH: Progress = { wait: 0, stuck: 0, closest: Infinity };
export const STILL: Flat = { x: 0, z: 0 };

export const apart = (a: Flat, b: Flat): number => Math.hypot(a.x - b.x, a.z - b.z);
export const setOff = (route: readonly Flat[]): Journey => ({ route, progress: FRESH });
export const yawTowards = (from: Flat, to: Flat): number => Math.atan2(to.x - from.x, to.z - from.z);

export function turnToward(current: number, target: number, maxStep: number): number {
  const delta = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return Math.abs(delta) <= maxStep ? target : current + Math.sign(delta) * maxStep;
}

/** Turns more gently the smaller the turn, so weaving round people doesn't make anyone twitch. */
function easeToward(yaw: number, heading: number, seconds: number): number {
  const turn = Math.abs(Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw)));
  return turnToward(yaw, heading, TURN_SPEED * seconds * Math.min(1, turn));
}

export function stand({ pose: { clip, cycle } }: Walker, seconds: number, standing: "idle" | "hold" = "idle"): ShownPose {
  return { clip: standing, cycle: (clip === standing ? cycle : 0) + seconds / IDLE_SECONDS };
}

/** Somewhere close by with more room between them and everyone near. */
function retreatFrom(from: Flat, near: readonly Body[], floor: Floor): Flat | undefined {
  const room = (point: Flat): number => Math.min(...near.map(({ position }) => apart(point, position)));
  const steps = Array.from({ length: RETREAT_DIRECTIONS }, (_, index) => {
    const angle = (index / RETREAT_DIRECTIONS) * 2 * Math.PI;
    return { x: from.x + Math.sin(angle) * RETREAT, z: from.z + Math.cos(angle) * RETREAT };
  });
  return steps.filter((point) => room(point) > room(from) && floor.clear(from, point)).sort((a, b) => room(b) - room(a))[0];
}

/** Leaves out turns that can already be cut, and finds another way for someone who has been stuck for too long. */
function replan({ route, progress, retreating = false }: Journey, from: Flat, near: readonly Body[], floor: Floor): Journey {
  while (route.length > 1 && !retreating && floor.clear(from, route[1])) {
    route = route.slice(1);
    progress = FRESH;
  }
  if (progress.stuck > REROUTE_AFTER_SECONDS) {
    const goal = route[route.length - 1];
    const round = floor.route(from, goal, near.map(({ position }) => position));
    // Two people can each be in the other's way, such as beside someone getting up from a chair.
    const retreat = round ? undefined : retreatFrom(from, near, floor);
    route = round ?? [...(retreat ? [retreat] : []), ...(floor.route(retreat ?? from, goal) ?? [goal])];
    progress = FRESH;
    retreating = retreat !== undefined;
  }
  return { route, progress, retreating };
}

interface Surroundings {
  floor: Floor;
  others: readonly Body[];
  seconds: number;
  speed: number;
  /** Whether someone has to stop and let others by before moving there. */
  heldBack?: (to: Flat) => boolean;
  /** Whether they have a dish in their hands. */
  carrying?: boolean;
}

/** One step of a journey. There is no journey left once they arrive. */
export function walkOn<W extends Walker>(
  walker: W,
  before: Journey,
  { floor, others, seconds, speed, heldBack, carrying = false }: Surroundings,
): { walker: W; journey?: Journey } {
  const { position } = walker;
  const { route, progress, retreating } = replan(before, position, others, floor);
  const [goal, ...rest] = route;
  const stuck = progress.stuck + seconds;
  const waiting = (next: Progress) => ({ walker: { ...walker, pose: stand(walker, seconds, carrying ? "hold" : "idle") }, journey: { route, progress: next, retreating } });
  if (progress.wait > seconds) return waiting({ ...progress, stuck, wait: progress.wait - seconds });

  const to = steer({
    from: position,
    goal,
    velocity: walker.velocity,
    seconds,
    speed: () => speed,
    allowed: floor.open,
    others,
    impatience: Math.min(1, progress.stuck / IMPATIENT_AFTER_SECONDS),
  });
  if (!to) return waiting({ ...progress, stuck, wait: WAIT_SECONDS });
  if (heldBack?.(to)) return waiting(FRESH);

  const covered = apart(position, to);
  const pose = { clip: carrying ? "carry" : "walk", cycle: 0, walked: (walker.pose.walked ?? 0) + covered };
  const yaw = covered > 0 ? easeToward(walker.yaw, yawTowards(position, to), seconds) : walker.yaw;
  const moved = { ...walker, position: to, yaw, pose };
  if (to.x === goal.x && to.z === goal.z) return { walker: moved, journey: rest.length > 0 ? setOff(rest) : undefined };
  const left = apart(to, goal);
  const headway = left < progress.closest - HEADWAY;
  return {
    walker: moved,
    journey: { route, retreating, progress: { wait: 0, stuck: headway ? 0 : stuck, closest: headway ? left : progress.closest } },
  };
}

const lerp = (from: number, to: number, t: number): number => from + (to - from) * t;

/** How someone looks part-way through a step. */
export function blend(from: Walker, to: Walker, t: number): Pick<Walker, "position" | "yaw" | "pose"> {
  const [a, b] = [from.pose, to.pose];
  const sameClip = a.clip === b.clip;
  let pose = t < 0.5 ? a : b;
  if (sameClip && a.walked !== undefined && b.walked !== undefined && Math.abs(b.walked - a.walked) < 0.5) {
    pose = { ...b, walked: lerp(a.walked, b.walked, t) };
  } else if (sameClip && Math.abs(b.cycle - a.cycle) < 0.5) {
    // A clip that starts again jumps to a new cycle, which must not be swept through.
    pose = { ...b, cycle: lerp(a.cycle, b.cycle, t) };
  }
  const turn = Math.atan2(Math.sin(to.yaw - from.yaw), Math.cos(to.yaw - from.yaw));
  return {
    position: { x: lerp(from.position.x, to.position.x, t), z: lerp(from.position.z, to.position.z, t) },
    yaw: from.yaw + turn * t,
    pose,
  };
}
