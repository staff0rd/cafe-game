import { clipSeconds, findClip } from "../scene/animation";
import { BITE, SIP, type SipClip } from "../scene/service";
import type { DishId } from "./menu";
import type { ShownPose } from "./walking";

export const EATING_SECONDS = 12;

const MEALS: Record<DishId, { clip: "eat with fork" | "eat by hand" } | { clip: SipClip }> = {
  flatwhite: { clip: "sip coffee" },
  tea: { clip: "sip tea" },
  cake: { clip: "eat with fork" },
  toastie: { clip: "eat by hand" },
  eggs: { clip: "eat with fork" },
};

interface Routine extends ShownPose {
  /** How many times the clip has gone round so far, and how many it goes round in all. */
  done: number;
  rounds: number;
}

/** Getting ready, doing something over and over as many whole times as there is room for, then stopping. */
export function routineAt(name: string, elapsed: number, total: number): Routine {
  const starting = clipSeconds(findClip(`start ${name}`));
  const middle = total - 2 * starting;
  const rounds = Math.max(1, Math.round(middle / clipSeconds(findClip(name))));
  if (elapsed < starting) return { clip: `start ${name}`, cycle: elapsed / starting, done: 0, rounds };
  if (elapsed >= total - starting) return { clip: `start ${name}`, cycle: Math.max(0, (total - elapsed) / starting), done: rounds, rounds };
  const done = ((elapsed - starting) / middle) * rounds;
  return { clip: name, cycle: done, done, rounds };
}

interface Meal {
  clip: string;
  /** How far through a mouthful they are, from 0 to 1, or undefined before the first and after the last. */
  mouthful?: number;
  /** How much is left on the plate or in the mug, from 1 to 0. */
  left: number;
}

const SCOOP = 0.05;
const share = (value: number, from: number, to: number): number => Math.min(1, Math.max(0, (value - from) / (to - from)));

export const mealPose = (dish: DishId, eaten: number): ShownPose => {
  const { clip, cycle } = routineAt(MEALS[dish].clip, eaten, EATING_SECONDS);
  return { clip, cycle };
};

/** How a meal looks after some seconds of eating it. */
export function mealAt(dish: DishId, eaten: number): Meal {
  const { clip } = MEALS[dish];
  const { clip: shown, done, rounds } = routineAt(clip, eaten, EATING_SECONDS);
  const whole = Math.floor(done);
  const mouthful = done - whole;
  const gone = clip.startsWith("sip") ? share(mouthful, SIP.from, SIP.to) : share(mouthful, BITE.taken - SCOOP, BITE.taken);
  return { clip, mouthful: shown === clip ? mouthful : undefined, left: 1 - (whole + gone) / rounds };
}
