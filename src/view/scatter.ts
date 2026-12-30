import type { Random } from "../core/random";

/** The number sequence the approved design was drawn with, so boards, tiles, crockery and leaves fall the same way. */
export function scatter(seed: number): Random {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}
