import type { Flat } from "../three/avoidance";

const PITCH = 0.125;

interface Search {
  from: Flat;
  to: Flat;
  bounds: { x0: number; x1: number; z0: number; z1: number };
  open: (point: Flat) => boolean;
  clear: (from: Flat, to: Flat) => boolean;
}

const NEIGHBOURS = [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => ({ i, j, cost: Math.hypot(i, j) }))).filter(({ cost }) => cost > 0);

/** The turns to make on a short way between two points, ending with the goal, or undefined when there is no way. */
export function findRoute({ from, to, bounds, open, clear }: Search): Flat[] | undefined {
  if (clear(from, to)) return [to];
  const [firstColumn, firstRow] = [Math.ceil(bounds.x0 / PITCH), Math.ceil(bounds.z0 / PITCH)];
  const width = Math.floor(bounds.x1 / PITCH) - firstColumn + 1;
  const depth = Math.floor(bounds.z1 / PITCH) - firstRow + 1;
  const pointAt = (node: number): Flat => ({ x: (firstColumn + (node % width)) * PITCH, z: (firstRow + Math.floor(node / width)) * PITCH });

  const known = new Map<number, boolean>();
  const passable = (node: number): boolean => {
    let answer = known.get(node);
    if (answer === undefined) known.set(node, (answer = open(pointAt(node))));
    return answer;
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
  const costs = new Map<number, number>();
  const cameFrom = new Map<number, number>();
  const queue = new Queue();
  for (const node of beside(from)) {
    const { x, z } = pointAt(node);
    const cost = Math.hypot(from.x - x, from.z - z);
    costs.set(node, cost);
    queue.push(node, cost + toGoal(node));
  }

  const done = new Set<number>();
  for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
    if (done.has(node)) continue;
    done.add(node);
    if (goals.has(node)) {
      const points = [to];
      for (let at: number | undefined = node; at !== undefined; at = cameFrom.get(at)) points.unshift(pointAt(at));
      return straightened(from, points, clear);
    }
    const [column, row] = [node % width, Math.floor(node / width)];
    for (const { i, j, cost } of NEIGHBOURS) {
      if (column + i < 0 || column + i >= width || row + j < 0 || row + j >= depth) continue;
      const next = node + j * width + i;
      if (done.has(next) || !passable(next)) continue;
      const total = costs.get(node)! + cost * PITCH;
      if (total >= (costs.get(next) ?? Infinity) || !clear(pointAt(node), pointAt(next))) continue;
      costs.set(next, total);
      cameFrom.set(next, node);
      queue.push(next, total + toGoal(next));
    }
  }
  return undefined;
}

function straightened(from: Flat, points: readonly Flat[], clear: Search["clear"]): Flat[] {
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
