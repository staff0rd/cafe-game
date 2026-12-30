import { describe, expect, it } from "vitest";
import type { Body } from "../three/avoidance";
import { createFloor } from "./floor";
import { furnish } from "./furnish";
import { apart, blend, type Journey, setOff, STILL, type Walker, walkOn } from "./walking";

const SECONDS = 1 / 60;
const standing: Walker = { position: { x: 3, z: 3 }, velocity: STILL, yaw: 0, pose: { clip: "idle", cycle: 0 } };

describe("walkOn", () => {
  it("steps back from someone who can't be passed", () => {
    // A corridor one person wide, ending in a wall behind the goal.
    const benches = [1, 2, 3, 4, 5, 6].flatMap((c) => [["kitchen", c, 2], ["kitchen", c, 4]] as const);
    const floor = createFloor(furnish(...benches));
    const other: Body = { position: { x: 3.58, z: 3 }, velocity: STILL };
    let walker = standing;
    let journey: Journey | undefined = setOff([{ x: 6, z: 3 }]);
    let furthest = 0;
    for (let tick = 0; tick < 5 / SECONDS && journey; tick++) {
      const from = walker.position;
      ({ walker, journey } = walkOn(walker, journey, { floor, others: [other], seconds: SECONDS, speed: 1.3 }));
      walker = { ...walker, velocity: { x: (walker.position.x - from.x) / SECONDS, z: (walker.position.z - from.z) / SECONDS } };
      furthest = Math.max(furthest, apart(walker.position, other.position));
    }
    expect(furthest).toBeGreaterThan(1.3);
  });
});

describe("blend", () => {
  it("turns the short way round", () => {
    expect(blend({ ...standing, yaw: 3 }, { ...standing, yaw: -3 }, 0.5).yaw).toBeCloseTo(Math.PI);
  });

  it("blends within a clip but not across a restart", () => {
    const posed = (clip: string, cycle: number): Walker => ({ ...standing, pose: { clip, cycle } });
    expect(blend(posed("idle", 1), posed("idle", 1.02), 0.5).pose.cycle).toBeCloseTo(1.01);
    expect(blend(posed("sit", 0.99), posed("sit", 0.01), 0.4).pose.cycle).toBe(0.99);
    expect(blend(posed("walk", 7.3), posed("idle", 0), 0.6).pose).toEqual({ clip: "idle", cycle: 0 });
  });
});
