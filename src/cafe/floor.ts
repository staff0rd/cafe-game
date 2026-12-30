import { BODY_WIDTH, type Flat } from "../three/avoidance";
import { approachOf, CHAIR, CHAIR_REACH, FEET_AT, type Seat, seatPoint, TABLE_RADIUS, VISIT_PATH } from "../three/seating";
import { DOOR, DOORWAY_HALF, isInside, type Layout, PAVING, pavingSlabs, type Piece, tableBeside, tileInFront, WALL_THICKNESS } from "./layout";
import { findRoute } from "./route";

const BODY_RADIUS = BODY_WIDTH / 2;
/** Slightly less than the room someone leaves behind a chair they are pulling out. */
const CHAIR_GAP = 0.28;
const FRAME = 0.05;
/** How far from the middle of a bench someone stands to work at it, close enough to reach what is on it. */
const AT_BENCH = 0.71;
const STEP = 0.04;
/** Where the walking line along the pavement beside the left wall runs. */
const PATH_X = -1.08;

interface Box {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

type Shape = { kind: "box"; box: Box } | { kind: "circle"; centre: Flat; radius: number };

interface Obstacle {
  /** Pieces used together: a table and its chairs, or any other piece alone. */
  group: number;
  shape: Shape;
}

interface Station {
  /** The bench's piece id. */
  id: number;
  at: Flat;
}

/** The parts of a layout that people move about in. Every point is for the middle of a person. */
export interface Floor {
  /** Chairs someone can walk to and sit on. */
  seats: readonly Seat[];
  /** Where someone stands to work at each bench they can get to. */
  stations: readonly Station[];
  /** Where guests appear, and where they go out of sight. */
  arrival: Flat;
  exit: Flat;
  /** Where people who don't come in walk on to. */
  onward: Flat;
  open: (point: Flat) => boolean;
  /** Whether someone can walk straight from one point to another. */
  clear: (from: Flat, to: Flat) => boolean;
  /** A way round the furniture, ending exactly at the goal, or undefined when there is none. */
  route: (from: Flat, to: Flat, avoid?: readonly Flat[]) => Flat[] | undefined;
  /** Whether people getting in or out of these two seats at once would bump into each other. */
  tight: (a: Seat, b: Seat) => boolean;
}

const distance = (a: Flat, b: Flat): number => Math.hypot(a.x - b.x, a.z - b.z);
const within = ({ x, z }: Flat, { x0, x1, z0, z1 }: Box): boolean => x >= x0 && x <= x1 && z >= z0 && z <= z1;
const covers = (shape: Shape, point: Flat): boolean =>
  shape.kind === "box" ? within(point, shape.box) : distance(point, shape.centre) < shape.radius;

const overlaps = (a: Box, b: Box): boolean => a.x0 <= b.x1 && a.x1 >= b.x0 && a.z0 <= b.z1 && a.z1 >= b.z0;

function extent(shape: Shape): Box {
  if (shape.kind === "box") return shape.box;
  const { centre, radius } = shape;
  return { x0: centre.x - radius, x1: centre.x + radius, z0: centre.z - radius, z1: centre.z + radius };
}

/** Whether a point is on the pavement rather than in the room. */
export function outdoors({ rows }: Pick<Layout, "rows">, { x, z }: Flat): boolean {
  return x < -0.5 || z > rows - 0.5;
}

function walkways({ cols, rows }: Layout): Box[] {
  const { deep, across } = pavingSlabs({ cols, rows });
  const start = -0.5 - PAVING.margin;
  const outer = start + BODY_RADIUS;
  const front = start + deep * PAVING.slab - BODY_RADIUS;
  const wall = -0.5 - WALL_THICKNESS - BODY_RADIUS;
  const gap = DOORWAY_HALF - FRAME - BODY_RADIUS;
  return [
    { x0: -0.5 + BODY_RADIUS, x1: cols - 0.5 - BODY_RADIUS, z0: -0.5 + BODY_RADIUS, z1: rows - 0.5 - BODY_RADIUS },
    { x0: outer, x1: 0, z0: DOOR.r - gap, z1: DOOR.r + gap },
    { x0: outer, x1: wall, z0: DOOR.r - gap, z1: front },
    { x0: outer, x1: start + across * PAVING.slab - BODY_RADIUS, z0: rows - 0.5 + WALL_THICKNESS + BODY_RADIUS, z1: front },
  ];
}

function square({ c, r }: Piece, half: number): Shape {
  return { kind: "box", box: { x0: c - half, x1: c + half, z0: r - half, z1: r + half } };
}

function obstacleFor(layout: Layout, piece: Piece): Obstacle {
  const { id, c, r } = piece;
  const centre = { x: c, z: r };
  switch (piece.type) {
    case "table":
      return { group: id, shape: { kind: "circle", centre, radius: TABLE_RADIUS + BODY_RADIUS } };
    case "plant":
    case "lamp":
      return { group: id, shape: { kind: "circle", centre, radius: 0.4 + BODY_RADIUS } };
    case "coffee":
    case "kitchen":
      return { group: id, shape: square(piece, 0.5 + BODY_RADIUS) };
    case "chair": {
      const table = tableBeside(layout, piece);
      if (!table) return { group: id, shape: square(piece, CHAIR.width / 2 + CHAIR_GAP) };
      const [dx, dz] = [c - table.c, r - table.r];
      const side = CHAIR.width / 2 + CHAIR_GAP;
      const reach = CHAIR_REACH + CHAIR_GAP;
      const span = (at: number, towards: number): [number, number] => {
        if (towards === 0) return [at - side, at + side];
        return towards > 0 ? [at, at + reach] : [at - reach, at];
      };
      const [x0, x1] = span(table.c, dx);
      const [z0, z1] = span(table.r, dz);
      return { group: table.id, shape: { kind: "box", box: { x0, x1, z0, z1 } } };
    }
  }
}

/** Everywhere someone's feet go while they use a seat. */
export const feetPath = (seat: Seat): Flat[] => VISIT_PATH.map((spot) => seatPoint(seat, spot));
const sittingAt = (seat: Seat): Flat => seatPoint(seat, { out: FEET_AT, across: 0 });

/** Where a chair stands at the table it is drawn up to, or undefined when it touches none. */
export function drawnUp(layout: Pick<Layout, "pieces">, chair: Piece): Pick<Seat, "id" | "centre" | "side"> | undefined {
  const table = chair.type === "chair" ? tableBeside(layout, chair) : undefined;
  return table && { id: chair.id, centre: { x: table.c, z: table.r }, side: { x: chair.c - table.c, z: chair.r - table.r } };
}

export function createFloor(layout: Layout): Floor {
  const areas = walkways(layout);
  const obstacles = layout.pieces.map((piece) => obstacleFor(layout, piece));
  const { rows } = layout;
  const front = areas[2].z1;

  const open = (point: Flat, using?: number, among = obstacles): boolean =>
    areas.some((area) => within(point, area)) && !among.some(({ group, shape }) => group !== using && covers(shape, point));

  const clear = (from: Flat, to: Flat): boolean => {
    const line = { x0: Math.min(from.x, to.x), x1: Math.max(from.x, to.x), z0: Math.min(from.z, to.z), z1: Math.max(from.z, to.z) };
    const nearby = obstacles.filter(({ shape }) => overlaps(extent(shape), line));
    const samples = Math.ceil(distance(from, to) / STEP);
    for (let index = 0; index <= samples; index++) {
      const t = samples === 0 ? 0 : index / samples;
      if (!open({ x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t }, undefined, nearby)) return false;
    }
    return true;
  };

  const bounds = {
    x0: Math.min(...areas.map(({ x0 }) => x0)),
    x1: Math.max(...areas.map(({ x1 }) => x1)),
    z0: Math.min(...areas.map(({ z0 }) => z0)),
    z1: Math.max(...areas.map(({ z1 }) => z1)),
  };
  const route: Floor["route"] = (from, to, avoid = []) =>
    findRoute({
      from,
      to,
      bounds,
      open: (point) => open(point) && !avoid.some((person) => distance(person, point) < BODY_WIDTH),
      clear: (a, b) => clear(a, b) && !avoid.some((person) => distanceToLine(person, a, b) < BODY_WIDTH),
    });

  const arrival = { x: PATH_X - 0.12, z: front };
  const exit = { x: 0.4, z: front };
  const onward = { x: areas[3].x1, z: front };

  /** Searches from the far end, which soon gives up on a corner that is closed off, and only as far as somewhere already joined to the door. */
  const joining = (avoid: readonly Flat[]): ((point: Flat) => boolean) => {
    const joined: Flat[] = [arrival];
    return (point) => {
      const nearest = joined.reduce((best, other) => (distance(other, point) < distance(best, point) ? other : best));
      if (!route(point, nearest, avoid)) return false;
      joined.push(point);
      return true;
    };
  };

  const benchReachable = joining([]);
  const stations = layout.pieces.flatMap((piece): Station[] => {
    if (piece.type !== "coffee" && piece.type !== "kitchen") return [];
    const front = tileInFront(piece);
    const before = { x: front.c, z: front.r };
    const at = { x: piece.c + (front.c - piece.c) * AT_BENCH, z: piece.r + (front.r - piece.r) * AT_BENCH };
    return isInside(layout, front) && open(before) && benchReachable(before) ? [{ id: piece.id, at }] : [];
  });

  // Whoever works at a bench stands there all day, so nobody can go through them to a seat.
  const workers = stations.map(({ at }) => at);
  const seatReachable = joining(workers);
  const seats: Seat[] = [];
  for (const chair of layout.pieces) {
    const base = drawnUp(layout, chair);
    if (!base) continue;
    const table = tableBeside(layout, chair);
    const seat = ([1, -1] as const)
      .map((round): Seat => ({ ...base, round }))
      .find((option) => {
        const path = feetPath(option);
        // The path was shaped to clear the other chairs at the same table.
        const roomToMove = path.every((point) => open(point, table?.id) && !outdoors({ rows }, point));
        const pastOthers = seats.every((other) => {
          const [mine, theirs] = [sittingAt(option), sittingAt(other)];
          return path.every((point) => distance(point, theirs) > BODY_WIDTH) && feetPath(other).every((point) => distance(point, mine) > BODY_WIDTH);
        });
        const pastWorkers = path.every((point) => workers.every((worker) => distance(point, worker) > BODY_WIDTH));
        return roomToMove && pastOthers && pastWorkers;
      });
    if (seat && seatReachable(approachOf(seat))) seats.push(seat);
  }

  const crowded = new Set<string>();
  for (const a of seats) {
    for (const b of seats) {
      if (a === b) continue;
      const theirs = feetPath(b);
      if (feetPath(a).some((point) => theirs.some((other) => distance(point, other) < BODY_WIDTH))) crowded.add(`${a.id}:${b.id}`);
    }
  }

  return { seats, stations, arrival, exit, onward, open: (point) => open(point), clear, route, tight: (a, b) => crowded.has(`${a.id}:${b.id}`) };
}

function distanceToLine(point: Flat, from: Flat, to: Flat): number {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const length = dx * dx + dz * dz;
  const t = length === 0 ? 0 : Math.min(1, Math.max(0, ((point.x - from.x) * dx + (point.z - from.z) * dz) / length));
  return distance(point, { x: from.x + dx * t, z: from.z + dz * t });
}
