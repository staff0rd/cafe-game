import { createRandom, type Random } from "../core/random";
import { type Body, bumps, type Flat, Neighbourhood, steer } from "../three/avoidance";
import { approachOf, gettingUp, headingAt, type Seat, seated, SEATED_SECONDS, seatPoint, sittingDown } from "../three/seating";
import { type Floor, outdoors } from "./floor";
import { DOOR, type Layout } from "./layout";

const WALK_SPEED = 1.3;
const TURN_SPEED = 3 * Math.PI;
const IDLE_SECONDS = 2;
const STANDING: Flat = { x: 0, z: 0 };

/** How long someone stands still once they decide to wait, so they don't flicker between standing and walking. */
const WAIT_SECONDS = 0.4;
const IMPATIENT_AFTER_SECONDS = 1;
const REROUTE_AFTER_SECONDS = 2;
const HEADWAY = 0.05;

/** The doorway and the pavement beside it are too narrow to pass in, so people take turns. */
const DOORSTEP: Flat = { x: -0.4, z: DOOR.r };
const DOORSTEP_REACH = 0.8;
/** How far back people going out stand to let someone in. */
const HOLD_BACK = 1.3;
/** Nobody sets off for the door from outside while someone this close to it is on their way out. */
const LEAVING_REACH = 3;
const ARRIVAL_GAP = 1.2;

const FIRST_ARRIVAL = 1;
const MIN_BETWEEN_ARRIVALS = 2;
const MAX_BETWEEN_ARRIVALS = 6;
const MIN_BREATHS = 3;
const MAX_BREATHS = 8;

interface ShownPose {
  clip: string;
  cycle: number;
  /** Distance covered, when the clip is a walk paced by it. */
  walked?: number;
}

/** How someone is getting on with their route. */
interface Progress {
  /** Seconds left standing still to let others by. */
  wait: number;
  /** Seconds since they last got closer to the next turn. */
  stuck: number;
  closest: number;
}

const FRESH: Progress = { wait: 0, stuck: 0, closest: Infinity };

interface Visit {
  seat: Seat;
  elapsed: number;
}

type Activity =
  | { kind: "arriving"; seat: Seat; route: readonly Flat[]; progress: Progress }
  | ({ kind: "sittingDown" } & Visit)
  | ({ kind: "seated"; stay: number } & Visit)
  | ({ kind: "gettingUp" } & Visit)
  | { kind: "leaving"; route: readonly Flat[]; progress: Progress };

type Walking = Extract<Activity, { route: readonly Flat[] }>;

export interface Guest {
  readonly id: number;
  /** Seeds how they look. */
  readonly look: number;
  readonly position: Flat;
  readonly velocity: Flat;
  readonly yaw: number;
  readonly pose: ShownPose;
  /** Distance of the chair they are using from its table's centre. */
  readonly chair?: number;
  readonly activity: Activity;
}

/** Everything that decides what happens next. Steps never change one, so any can be kept. */
export interface CafeState {
  readonly layout: Layout;
  readonly floor: Floor;
  readonly guests: readonly Guest[];
  /** Where the random sequence has got to. */
  readonly random: number;
  readonly nextId: number;
  readonly untilArrival: number;
}

const apart = (a: Flat, b: Flat): number => Math.hypot(a.x - b.x, a.z - b.z);
const isWalking = (activity: Activity): activity is Walking => activity.kind === "arriving" || activity.kind === "leaving";
export const seatOf = ({ activity }: Guest): Seat | undefined => (activity.kind === "leaving" ? undefined : activity.seat);

export function startCafe(layout: Layout, floor: Floor, seed: number): CafeState {
  return { layout, floor, guests: [], random: seed, nextId: 1, untilArrival: FIRST_ARRIVAL };
}

/** Carries on in a cafe whose furniture has changed. Everyone inside has gone, as their seats and ways round may have too. */
export function refurnish({ random, nextId }: CafeState, layout: Layout, floor: Floor): CafeState {
  return { ...startCafe(layout, floor, random), nextId };
}

function turnToward(current: number, target: number, maxStep: number): number {
  const delta = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return Math.abs(delta) <= maxStep ? target : current + Math.sign(delta) * maxStep;
}

/** Turns more gently the smaller the turn, so weaving round people doesn't make anyone twitch. */
function easeToward(yaw: number, heading: number, seconds: number): number {
  const turn = Math.abs(Math.atan2(Math.sin(heading - yaw), Math.cos(heading - yaw)));
  return turnToward(yaw, heading, TURN_SPEED * seconds * Math.min(1, turn));
}

/** Everyone and everything shared by the guests during one step. */
interface Surroundings {
  layout: Layout;
  floor: Floor;
  random: Random;
  people: Neighbourhood;
  /** Kept up to date as each guest takes their step. */
  guests: Guest[];
}

const inDoorway = (layout: Layout, { activity, position }: Guest): boolean =>
  activity.kind === "arriving" && (outdoors(layout, position) || apart(position, DOORSTEP) < DOORSTEP_REACH);

function mustLetIn(guest: Guest, to: Flat, { layout, guests }: Surroundings): boolean {
  if (guest.activity.kind !== "leaving" || outdoors(layout, guest.position)) return false;
  const distance = apart(to, DOORSTEP);
  return distance < HOLD_BACK && distance < apart(guest.position, DOORSTEP) && guests.some((other) => inDoorway(layout, other));
}

function stand(guest: Guest, seconds: number): ShownPose {
  const { clip, cycle } = guest.pose;
  return { clip: "idle", cycle: (clip === "idle" ? cycle : 0) + seconds / IDLE_SECONDS };
}

/** Leaves out turns that can already be cut, and finds another way for someone who has been stuck for too long. */
function replan(activity: Walking, guest: Guest, near: readonly Body[], { floor }: Surroundings): Walking {
  let { route, progress } = activity;
  while (route.length > 1 && floor.clear(guest.position, route[1])) {
    route = route.slice(1);
    progress = FRESH;
  }
  if (progress.stuck > REROUTE_AFTER_SECONDS) {
    const goal = route[route.length - 1];
    route = floor.route(guest.position, goal, near.map(({ position }) => position)) ?? floor.route(guest.position, goal) ?? route;
    progress = FRESH;
  }
  return { ...activity, route, progress };
}

function walk(guest: Guest, before: Walking, index: number, seconds: number, around: Surroundings): Guest | undefined {
  const { floor, people } = around;
  const { position } = guest;
  const others = people.near(index).map((other) => people.bodies[other]);
  const activity = replan(before, guest, others, around);
  const { route, progress } = activity;
  const [goal, ...rest] = route;
  const stuck = progress.stuck + seconds;
  const waiting = (next: Progress): Guest => ({ ...guest, pose: stand(guest, seconds), activity: { ...activity, progress: next } });
  if (progress.wait > seconds) return waiting({ ...progress, stuck, wait: progress.wait - seconds });

  const to = steer({
    from: position,
    goal,
    velocity: guest.velocity,
    seconds,
    speed: () => WALK_SPEED,
    allowed: floor.open,
    others,
    impatience: Math.min(1, progress.stuck / IMPATIENT_AFTER_SECONDS),
  });
  if (!to) return waiting({ ...progress, stuck, wait: WAIT_SECONDS });
  if (mustLetIn(guest, to, around)) return waiting(FRESH);

  const covered = apart(position, to);
  const pose = { clip: "walk", cycle: 0, walked: (guest.pose.walked ?? 0) + covered };
  const yaw = covered > 0 ? easeToward(guest.yaw, Math.atan2(to.x - position.x, to.z - position.z), seconds) : guest.yaw;
  const moved = { ...guest, position: to, yaw, pose };
  if (to.x === goal.x && to.z === goal.z) {
    if (rest.length > 0) return { ...moved, activity: { ...activity, route: rest, progress: FRESH } };
    if (activity.kind === "leaving") return undefined;
    return { ...moved, activity: { kind: "sittingDown", seat: activity.seat, elapsed: 0 } };
  }
  const left = apart(to, goal);
  const headway = left < progress.closest - HEADWAY;
  return {
    ...moved,
    activity: { ...activity, progress: { wait: 0, stuck: headway ? 0 : stuck, closest: headway ? left : progress.closest } },
  };
}

/** Whether nobody is heading for, or getting in or out of, a seat too close to use at the same time. */
function clearOfOthers(seat: Seat, { floor, guests }: Pick<Surroundings, "floor" | "guests">): boolean {
  return guests.every((guest) => {
    const other = seatOf(guest);
    return !other || guest.activity.kind === "seated" || !floor.tight(seat, other);
  });
}

function sit(guest: Guest, activity: Exclude<Activity, Walking>, index: number, seconds: number, around: Surroundings): Guest {
  const { floor, people, random } = around;
  const { seat } = activity;
  const elapsed = activity.elapsed + seconds;
  if (activity.kind === "seated") {
    const breath = Math.floor(elapsed / SEATED_SECONDS) > Math.floor(activity.elapsed / SEATED_SECONDS);
    if (breath && elapsed >= activity.stay && clearOfOthers(seat, around)) {
      return { ...guest, activity: { kind: "gettingUp", seat, elapsed: 0 } };
    }
    const { clip, cycle } = seated(elapsed);
    return { ...guest, pose: { clip, cycle }, activity: { ...activity, elapsed } };
  }

  const moment = activity.kind === "sittingDown" ? sittingDown(elapsed) : gettingUp(elapsed);
  if (!moment && activity.kind === "sittingDown") {
    const stay = SEATED_SECONDS * (MIN_BREATHS + Math.floor(random() * (MAX_BREATHS - MIN_BREATHS + 1)));
    const { clip, cycle, chair, feet } = seated(0);
    return { ...guest, position: seatPoint(seat, feet), pose: { clip, cycle }, chair, activity: { kind: "seated", seat, elapsed: 0, stay } };
  }
  const position = moment ? seatPoint(seat, moment.feet) : approachOf(seat);
  const others = people.near(index).map((other) => people.bodies[other]);
  if (bumps(guest.position, position, others)) {
    return guest.pose.clip === "walk" ? { ...guest, pose: stand(guest, seconds) } : guest;
  }
  if (!moment) {
    const route = floor.route(position, floor.exit) ?? [floor.exit];
    return { ...guest, position, chair: undefined, pose: stand(guest, seconds), activity: { kind: "leaving", route, progress: FRESH } };
  }
  const { clip, cycle, walked, chair } = moment;
  return {
    ...guest,
    position,
    yaw: turnToward(guest.yaw, headingAt(seat, moment.heading), TURN_SPEED * seconds),
    pose: { clip, cycle, walked },
    chair,
    activity: { ...activity, elapsed },
  };
}

function wayIn({ layout, floor, guests }: CafeState): boolean {
  return guests.every(({ position, activity }) => {
    if (apart(position, floor.arrival) < ARRIVAL_GAP) return false;
    if (activity.kind !== "leaving") return true;
    return outdoors(layout, position) ? position.x >= 0 : apart(position, DOORSTEP) > LEAVING_REACH;
  });
}

function arrive(state: CafeState, random: Random): CafeState {
  const { floor, guests, nextId } = state;
  if (!wayIn(state)) return state;
  const taken = new Set(guests.map((guest) => seatOf(guest)?.id));
  const free = floor.seats.filter((seat) => !taken.has(seat.id) && clearOfOthers(seat, { floor, guests: [...guests] }));
  if (free.length === 0) return state;
  const seat = free[Math.floor(random() * free.length)];
  const route = floor.route(floor.arrival, approachOf(seat));
  if (!route) return state;
  const guest: Guest = {
    id: nextId,
    look: Math.floor(random() * 2 ** 32),
    position: floor.arrival,
    velocity: STANDING,
    yaw: Math.atan2(route[0].x - floor.arrival.x, route[0].z - floor.arrival.z),
    pose: { clip: "idle", cycle: 0 },
    activity: { kind: "arriving", seat, route, progress: FRESH },
  };
  const untilArrival = MIN_BETWEEN_ARRIVALS + random() * (MAX_BETWEEN_ARRIVALS - MIN_BETWEEN_ARRIVALS);
  return { ...state, guests: [...guests, guest], nextId: nextId + 1, untilArrival };
}

export function stepCafe(state: CafeState, seconds: number): CafeState {
  const { layout, floor } = state;
  const random = createRandom(state.random);
  const around: Surroundings = {
    layout,
    floor,
    random,
    people: new Neighbourhood(state.guests.map(({ position, velocity }) => ({ position, velocity }))),
    guests: [...state.guests],
  };
  const gone = new Set<number>();
  for (const [index, guest] of state.guests.entries()) {
    const { activity, position: from } = guest;
    const next = isWalking(activity) ? walk(guest, activity, index, seconds, around) : sit(guest, activity, index, seconds, around);
    if (!next) {
      gone.add(guest.id);
      continue;
    }
    const velocity = { x: (next.position.x - from.x) / seconds, z: (next.position.z - from.z) / seconds };
    around.guests[index] = { ...next, velocity };
    around.people.bodies[index] = { position: next.position, velocity };
  }
  const stepped = {
    ...state,
    guests: around.guests.filter(({ id }) => !gone.has(id)),
    untilArrival: Math.max(0, state.untilArrival - seconds),
  };
  const next = stepped.untilArrival > 0 ? stepped : arrive(stepped, random);
  return { ...next, random: random.state() };
}

const lerp = (from: number, to: number, t: number): number => from + (to - from) * t;

/** How a guest looks part-way through a step. */
export function blendGuest(from: Guest, to: Guest, t: number): Pick<Guest, "position" | "yaw" | "pose" | "chair"> {
  const nearest = t < 0.5 ? from : to;
  const [a, b] = [from.pose, to.pose];
  const sameClip = a.clip === b.clip;
  let { pose } = nearest;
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
    chair: from.chair !== undefined && to.chair !== undefined ? lerp(from.chair, to.chair, t) : (from.chair ?? to.chair),
  };
}
