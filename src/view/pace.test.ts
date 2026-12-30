import { expect, it } from "vitest";
import { Pace } from "./pace";

function run(...stretches: [seconds: number, frames: number][]): string[] {
  const given: string[] = [];
  const pace = new Pace([() => given.push("sharpness"), () => given.push("shading")]);
  for (const [seconds, frames] of stretches) for (let frame = 0; frame < frames; frame++) pace.frame(seconds);
  return given;
}

it("gives things up one at a time for as long as drawing stays slow", () => {
  expect(run([1 / 30, 44])).toEqual([]);
  expect(run([1 / 30, 45])).toEqual(["sharpness"]);
  expect(run([1 / 30, 500])).toEqual(["sharpness", "shading"]);
});

it("keeps everything on a computer that keeps up, whatever pauses there are", () => {
  expect(run([1 / 60, 1000], [1 / 30, 30], [1 / 60, 30], [1 / 30, 30])).toEqual([]);
  expect(run([5, 200])).toEqual([]);
});
