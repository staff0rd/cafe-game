import { type Business, newBusiness } from "./business";
import { type Day, isOver, openDay, stepDay } from "./day";
import { createFloor } from "./floor";
import { STEP_SECONDS } from "./game";

/** Runs a whole day, showing every step. */
export function watchDay(seed: number, changes: Partial<Business> = {}, look: (day: Day, before: Day) => void = () => {}): Day {
  const business = { ...newBusiness(), ...changes };
  let day = openDay(business, createFloor(business.layout), seed);
  while (!isOver(day)) {
    const next = stepDay(day, STEP_SECONDS);
    look(next, day);
    day = next;
  }
  return day;
}
