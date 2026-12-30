import { BODY_WIDTH, type Flat } from "../three/avoidance";
import { approachOf, DISH_AT, type Seat, seatPoint } from "../three/seating";
import { feetPath, type Floor, outdoors } from "./floor";
import { DOOR, type Layout, type Piece, type PieceType } from "./layout";
import { ROLES, type StaffMember } from "./staff";
import { apart } from "./walking";

const PITCH = 0.125;
/** Room to spare between someone standing and someone using a seat or bench. */
const CLEARANCE = BODY_WIDTH + 0.03;
/** How far people waiting around keep from where staff need to stand. */
const OUT_OF_THE_WAY = 0.85;
const MOST_QUEUEING = 3;
/** The way in from the door, where nobody should stand. */
const LANE = { long: 1.3, half: 0.8 };
const INSIDE_DOOR: Flat = { x: DOOR.c, z: DOOR.r };

interface Bench {
  id: number;
  type: PieceType;
  /** The middle of the bench. */
  centre: Flat;
  /** Where whoever works at it stands. */
  at: Flat;
  /** Where on the worktop a dish waits to be picked up. */
  counter: Flat;
  /** Where a waiter stands to pick up what is made. */
  pickup: Flat;
}

/** What can be used to serve guests, and where staff stand to do it. */
export interface ServiceSpots {
  /** Seats a waiter can get to. */
  seats: readonly Seat[];
  /** Where a waiter stands to serve each seat, by its id. */
  service: ReadonlyMap<number, Flat>;
  /** Benches that can be worked at and picked up from. */
  benches: readonly Bench[];
}

/** Where everyone stands during a day. None of these spots is in the way of someone using a seat. */
export interface Spots extends ServiceSpots {
  /** Where staff without a bench wait for something to do, by their id. */
  rests: ReadonlyMap<number, Flat>;
  /** Where guests wait for a seat, nearest the door first. */
  queue: readonly Flat[];
}

/** A clear part of the worktop of either kind of bench, as they stand unturned. */
const COUNTER: Flat = { x: -0.3, z: 0.2 };

function counterOf({ c, r, rot }: Piece): Flat {
  const turn = (rot * Math.PI) / 2;
  return { x: c + COUNTER.x * Math.cos(turn) + COUNTER.z * Math.sin(turn), z: r - COUNTER.x * Math.sin(turn) + COUNTER.z * Math.cos(turn) };
}

const centreOf = ({ c, r }: Piece): Flat => ({ x: c, z: r });
const inLane = ({ x, z }: Flat): boolean => x < DOOR.c + LANE.long && Math.abs(z - DOOR.r) < LANE.half;

function placesToStand(layout: Layout, floor: Floor): Flat[] {
  const keepClear = [...floor.seats.flatMap(feetPath), ...floor.stations.map(({ at }) => at)];
  const places: Flat[] = [];
  for (let x = 0; x <= layout.cols - 1; x += PITCH) {
    for (let z = 0; z <= layout.rows - 1; z += PITCH) {
      const point = { x, z };
      if (!inLane(point) && floor.open(point) && !outdoors(layout, point) && keepClear.every((other) => apart(point, other) > CLEARANCE)) {
        places.push(point);
      }
    }
  }
  return places;
}

/** Gives each member of staff who works at a bench one of their own. */
export function assignBenches<B extends { type: PieceType }>(staff: readonly StaffMember[], benches: readonly B[]): Map<number, B> {
  const free = [...benches];
  const assigned = new Map<number, B>();
  for (const { id, role } of staff) {
    const at = free.findIndex(({ type }) => type === ROLES[role].bench);
    if (at >= 0) assigned.set(id, free.splice(at, 1)[0]);
  }
  return assigned;
}

/** Ways to choose somewhere to stand that is in nobody's way. */
function standing(layout: Layout, floor: Floor) {
  const places = placesToStand(layout, floor);
  const workers = floor.stations.map(({ at }) => at);
  return {
    workers,
    nearest: (to: Flat, suits: (place: Flat) => boolean): Flat | undefined =>
      [...places].sort((a, b) => apart(a, to) - apart(b, to)).find(suits),
    reachable: (place: Flat): boolean => floor.route(place, INSIDE_DOOR, workers) !== undefined,
  };
}

export function findServiceSpots(layout: Layout, floor: Floor, { nearest, reachable } = standing(layout, floor)): ServiceSpots {
  const service = new Map<number, Flat>();
  for (const seat of floor.seats) {
    const spot = nearest(seatPoint(seat, DISH_AT), reachable);
    if (spot) service.set(seat.id, spot);
  }
  const seats = floor.seats.filter(({ id }) => service.has(id));
  const benches = floor.stations.flatMap(({ id, at }): Bench[] => {
    const piece = layout.pieces.find((other) => other.id === id)!;
    const counter = counterOf(piece);
    const pickup = nearest(counter, reachable);
    return pickup ? [{ id, type: piece.type, centre: centreOf(piece), at, counter, pickup }] : [];
  });
  return { seats, service, benches };
}

export function findSpots(layout: Layout, floor: Floor, staff: readonly StaffMember[]): Spots {
  const ways = standing(layout, floor);
  const { workers, nearest, reachable } = ways;
  const { seats, service, benches } = findServiceSpots(layout, floor, ways);

  const busy = [...service.values(), ...benches.map(({ pickup }) => pickup)];
  const goals = [...busy, ...seats.map(approachOf)];
  const waiting: Flat[] = [];
  /** A place to wait that leaves everyone else a way past. */
  const waitNear = (to: Flat): Flat | undefined => {
    const spot = nearest(
      to,
      (place) =>
        busy.every((other) => apart(place, other) > OUT_OF_THE_WAY) &&
        waiting.every((other) => apart(place, other) > OUT_OF_THE_WAY) &&
        reachable(place) &&
        goals.every((goal) => floor.route(INSIDE_DOOR, goal, [...workers, ...waiting, place])),
    );
    if (spot) waiting.push(spot);
    return spot;
  };

  const atBenches = assignBenches(staff, benches);
  const rests = new Map<number, Flat>();
  const middle = { x: (layout.cols - 1) / 2, z: 1 };
  for (const { id } of staff) {
    if (atBenches.has(id)) continue;
    const cramped = () => nearest(middle, (place) => reachable(place) && [...rests.values()].every((other) => apart(place, other) > CLEARANCE));
    rests.set(id, waitNear(middle) ?? cramped() ?? INSIDE_DOOR);
  }
  const queue = Array.from({ length: MOST_QUEUEING }, () => waitNear(INSIDE_DOOR)).filter((spot) => spot !== undefined);
  return { seats, service, benches, rests, queue };
}
