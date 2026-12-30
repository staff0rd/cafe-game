import type { Flat } from "../three/avoidance";
import { createFloor } from "./floor";
import { type CafeState, startCafe, stepCafe } from "./guests";
import { STARTING_LAYOUT } from "./layout";

export const TICK = 1 / 60;
export const floor = createFloor(STARTING_LAYOUT);
const open = (seed: number): CafeState => startCafe(STARTING_LAYOUT, floor, seed);

/** Runs the starting cafe for some seconds, showing every step. */
export function watch(seed: number, seconds: number, look: (state: CafeState, before: CafeState) => void): CafeState {
  let state = open(seed);
  for (let tick = 0; tick < seconds / TICK; tick++) {
    const next = stepCafe(state, TICK);
    look(next, state);
    state = next;
  }
  return state;
}

export const gap = (a: Flat, b: Flat): number => Math.hypot(a.x - b.x, a.z - b.z);
