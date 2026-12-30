import type { Flat } from "../three/avoidance";

const PITCH = 0.125;

interface Ground {
  bounds: { x0: number; x1: number; z0: number; z1: number };
  open: (point: Flat) => boolean;
  clear: (from: Flat, to: Flat) => boolean;
  /** How far to keep from the people in the way. */
  berth: number;
}

/** The turns to make on a short way between two points, ending with the goal, or undefined when there is no way. */
type FindRoute = (from: Flat, to: Flat, people: readonly Flat[]) => Flat[] | undefined;

const NEIGHBOURS = [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => ({ i, j, cost: Math.hypot(i, j) }))).filter(({ cost }) => cost > 0);
const LONGEST_STEP = PITCH * Math.SQRT2;
const [UNKNOWN, YES, NO] = [0, 1, 2];

function distanceToLine(point: Flat, from: Flat, to: Flat): number {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const length = dx * dx + dz * dz;
  const t = length === 0 ? 0 : Math.min(1, Math.max(0, ((point.x - from.x) * dx + (point.z - from.z) * dz) / length));
  return Math.hypot(point.x - (from.x + dx * t), point.z - (from.z + dz * t));
}

/** Finds ways over ground that stays the same, remembering what it learns about it from one search to the next. */
export function createRouter({ bounds, open, clear: groundClear, berth }: Ground): FindRoute {
  const [firstColumn, firstRow] = [Math.ceil(bounds.x0 / PITCH), Math.ceil(bounds.z0 / PITCH)];
  const width = Math.floor(bounds.x1 / PITCH) - firstColumn + 1;
  const depth = Math.floor(bounds.z1 / PITCH) - firstRow + 1;
  const points = Array.from({ length: width * depth }, (_, node): Flat => ({ x: (firstColumn + (node % width)) * PITCH, z: (firstRow + Math.floor(node / width)) * PITCH }));
  const pointAt = (node: number): Flat => points[node];
  const nodesOpen = new Uint8Array(points.length);
  const stepsClear = new Uint8Array(points.length * NEIGHBOURS.length);

  return (from, to, people) => {
    const clear = (a: Flat, b: Flat): boolean => people.every((person) => distanceToLine(person, a, b) >= berth) && groundClear(a, b);
    if (clear(from, to)) return [to];
    /** How far each grid point is from the nearest person, or -1 before it is worked out. */
    const gaps = new Float64Array(people.length > 0 ? points.length : 0).fill(-1);
    const gapAt = (node: number): number => {
      if (people.length === 0) return Infinity;
      if (gaps[node] < 0) {
        const { x, z } = points[node];
        gaps[node] = people.reduce((least, person) => Math.min(least, Math.hypot(person.x - x, person.z - z)), Infinity);
      }
      return gaps[node];
    };
    const passable = (node: number): boolean => {
      if (nodesOpen[node] === UNKNOWN) nodesOpen[node] = open(points[node]) ? YES : NO;
      return nodesOpen[node] === YES && gapAt(node) >= berth;
    };
    const canStep = (node: number, next: number, direction: number): boolean => {
      const step = node * NEIGHBOURS.length + direction;
      if (stepsClear[step] === UNKNOWN) stepsClear[step] = groundClear(points[node], points[next]) ? YES : NO;
      if (stepsClear[step] === NO) return false;
      return gapAt(node) > berth + LONGEST_STEP || people.every((person) => distanceToLine(person, points[node], points[next]) >= berth);
    };
    /** The grid points beside somewhere off the grid that can be walked to directly. */
    const beside = (point: Flat): number[] => {
      const column = Math.floor(point.x / PITCH) - firstColumn;
      const row = Math.floor(point.z / PITCH) - firstRow;
      const nodes: number[] = [];
      for (let j = row - 1; j <= row + 2; j++) {
        for (let i = column - 1; i <= column + 2; i++) {
          if (i < 0 || j < 0 || i >= width || j >= depth) continue;
          const node = j * width + i;
          if (passable(node) && clear(point, pointAt(node))) nodes.push(node);
        }
      }
      return nodes;
    };

    const goals = new Set(beside(to));
    if (goals.size === 0) return undefined;
    const toGoal = (node: number): number => {
      const { x, z } = pointAt(node);
      return Math.hypot(to.x - x, to.z - z);
    };
    const costs = new Float64Array(points.length).fill(Infinity);
    const cameFrom = new Map<number, number>();
    const queue = new Queue();
    for (const node of beside(from)) {
      const { x, z } = pointAt(node);
      const cost = Math.hypot(from.x - x, from.z - z);
      costs[node] = cost;
      queue.push(node, cost + toGoal(node));
    }

    const done = new Uint8Array(points.length);
    for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
      if (done[node]) continue;
      done[node] = 1;
      if (goals.has(node)) {
        const way = [to];
        for (let at: number | undefined = node; at !== undefined; at = cameFrom.get(at)) way.unshift(pointAt(at));
        return straightened(from, way, clear);
      }
      const [column, row] = [node % width, Math.floor(node / width)];
      for (let direction = 0; direction < NEIGHBOURS.length; direction++) {
        const { i, j, cost } = NEIGHBOURS[direction];
        if (column + i < 0 || column + i >= width || row + j < 0 || row + j >= depth) continue;
        const next = node + j * width + i;
        if (done[next] || !passable(next)) continue;
        const total = costs[node] + cost * PITCH;
        if (total >= costs[next] || !canStep(node, next, direction)) continue;
        costs[next] = total;
        cameFrom.set(next, node);
        queue.push(next, total + toGoal(next));
      }
    }
    return undefined;
  };
}

function straightened(from: Flat, points: readonly Flat[], clear: Ground["clear"]): Flat[] {
  const turns: Flat[] = [];
  let at = from;
  for (let index = 0; index < points.length; index++) {
    let furthest = index;
    for (let ahead = points.length - 1; ahead > index; ahead--) {
      if (clear(at, points[ahead])) {
        furthest = ahead;
        break;
      }
    }
    at = points[furthest];
    turns.push(at);
    index = furthest;
  }
  return turns;
}

/** Hands back the lowest-ranked item first. */
class Queue {
  private readonly items: { node: number; rank: number }[] = [];

  push(node: number, rank: number): void {
    const { items } = this;
    let at = items.length;
    items.push({ node, rank });
    while (at > 0) {
      const parent = (at - 1) >> 1;
      if (items[parent].rank <= items[at].rank) break;
      [items[parent], items[at]] = [items[at], items[parent]];
      at = parent;
    }
  }

  pop(): number | undefined {
    const { items } = this;
    const [first] = items;
    const last = items.pop();
    if (!first || !last) return undefined;
    if (items.length === 0) return first.node;
    items[0] = last;
    for (let at = 0; ; ) {
      const [left, right] = [2 * at + 1, 2 * at + 2];
      let least = at;
      if (left < items.length && items[left].rank < items[least].rank) least = left;
      if (right < items.length && items[right].rank < items[least].rank) least = right;
      if (least === at) return first.node;
      [items[at], items[least]] = [items[least], items[at]];
      at = least;
    }
  }
}
