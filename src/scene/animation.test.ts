import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { clipPose, findClip, SCOOT_DISTANCE, scootTravel, strideLength } from "./animation";
import { applyPose, blendPose } from "./pose";
import { bodyShape, BONES, createRig, DEFAULT_BODY_PARAMS, type Rig, SIDES } from "./rig";

const walk = findClip("walk");
const idle = findClip("idle");
const shape = bodyShape(DEFAULT_BODY_PARAMS);

function soles(rig: Rig): number[] {
  rig.root.updateMatrixWorld(true);
  return SIDES.flatMap(({ foot, sign }) =>
    [shape.heel, shape.toe].map(
      ([x, y, z]) =>
        rig.bones[foot].localToWorld(new Vector3((x - shape.ankle[0]) * sign, y - shape.ankle[1], z - shape.ankle[2])).y,
    ),
  );
}

describe("applyPose", () => {
  it("keeps the lowest foot exactly on the ground in every frame", () => {
    const rig = createRig(shape);
    for (const pose of [...idle.poses, ...walk.poses]) {
      applyPose(rig, pose);
      expect(Math.min(...soles(rig))).toBeCloseTo(0);
    }
  });

  it("swings opposite legs in the walk and lifts the passing foot", () => {
    const rig = createRig(shape);
    applyPose(rig, walk.poses[0]);
    expect(rig.bones.thighLeft.rotation.x).toBeLessThan(0);
    expect(rig.bones.thighRight.rotation.x).toBeGreaterThan(0);
    applyPose(rig, walk.poses[2]);
    expect(Math.min(...soles(rig).slice(2))).toBeGreaterThan(0.03);
  });

  it("breathes while idle with both feet planted", () => {
    const rig = createRig(shape);
    const heights = idle.poses.map((pose) => {
      applyPose(rig, pose);
      for (const height of soles(rig)) expect(height).toBeCloseTo(0);
      return rig.bones.head.getWorldPosition(new Vector3()).y;
    });
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(0.01);
  });

  it("resets bones the pose leaves unset", () => {
    const rig = createRig(shape);
    applyPose(rig, walk.poses[1]);
    applyPose(rig, {});
    for (const name of BONES) {
      expect(rig.bones[name].rotation.x).toBeCloseTo(0);
      expect(rig.bones[name].position.y).toBeCloseTo(rig.rest[name][1]);
    }
  });
});

describe("blendPose", () => {
  it("hits each clip pose on its frame and blends between them", () => {
    expect(blendPose(walk.poses, 1)).toEqual({ ...walk.poses[0], lift: 0 });
    const half = blendPose(walk.poses, 0.5 / walk.poses.length);
    expect(half.thighLeft![0]).toBeCloseTo((walk.poses[0].thighLeft![0] + walk.poses[1].thighLeft![0]) / 2);
  });

  it("wraps cycles past one", () => {
    expect(blendPose(walk.poses, 2.25)).toEqual(blendPose(walk.poses, 0.25));
  });
});

describe("strideLength", () => {
  it("scales with body height", () => {
    const stride = strideLength(shape);
    expect(stride).toBeGreaterThan(1);
    expect(strideLength(bodyShape({ ...DEFAULT_BODY_PARAMS, height: 1.2 }))).toBeCloseTo(stride * 1.2);
  });
});

describe("sitting", () => {
  const sit = findClip("sit");
  const seated = findClip("seated");

  it("plays once from standing to seated without wrapping", () => {
    expect(clipPose(sit, 0).thighLeft![0]).toBe(0);
    expect(clipPose(sit, 1).thighLeft![0]).toBeCloseTo(seated.poses[0].thighLeft![0]);
    expect(clipPose(sit, 1.5)).toEqual(clipPose(sit, 1));
    expect(clipPose(sit, -1)).toEqual(clipPose(sit, 0));
  });

  it("keeps the feet flat and still while the hips sink back", () => {
    const rig = createRig(shape);
    const ankle = () => rig.bones.footLeft.getWorldPosition(new Vector3());
    applyPose(rig, clipPose(sit, 0));
    rig.root.updateMatrixWorld(true);
    const start = ankle();
    let hips = Infinity;
    for (let cycle = 0; cycle <= 1; cycle += 0.05) {
      applyPose(rig, clipPose(sit, cycle));
      for (const height of soles(rig)) expect(height).toBeCloseTo(0);
      expect(ankle().distanceTo(start)).toBeLessThan(1e-6);
      const { y } = rig.bones.hips.position;
      expect(y).toBeLessThanOrEqual(hips + 1e-9);
      hips = y;
    }
    expect(rig.bones.hips.position.z).toBeLessThan(-0.3);
  });

  it("pushes the chair in with feet that stay put while it moves", () => {
    const rig = createRig(shape);
    const scoot = findClip("scoot");
    const ankles = (cycle: number, clip = scoot) => {
      applyPose(rig, clipPose(clip, cycle));
      rig.root.updateMatrixWorld(true);
      return SIDES.map(({ foot }) => rig.bones[foot].getWorldPosition(new Vector3()).z + (clip === scoot ? scootTravel(cycle) : SCOOT_DISTANCE));
    };
    const segments = scoot.poses.length - 1;
    let moved = 0;
    for (let index = 0; index < segments; index++) {
      const [from, to] = [index / segments, (index + 1) / segments];
      const travel = scootTravel(to) - scootTravel(from);
      if (travel < 1e-9) continue;
      moved += travel;
      const start = ankles(from);
      for (const t of [0.25, 0.5, 0.75, 1]) {
        const now = ankles(from + (to - from) * t);
        for (const foot of [0, 1]) expect(Math.abs(now[foot] - start[foot])).toBeLessThan(0.004);
      }
    }
    expect(moved).toBeCloseTo(SCOOT_DISTANCE);
    expect(ankles(1, findClip("settle"))[0] - ankles(0)[0]).toBeCloseTo(SCOOT_DISTANCE);
  });

  it("joins each clip of a visit to the next without a jump", () => {
    const rig = createRig(shape);
    const joints = (name: string, cycle: number) => {
      applyPose(rig, clipPose(findClip(name), cycle));
      rig.root.updateMatrixWorld(true);
      return BONES.map((bone) => rig.bones[bone].getWorldPosition(new Vector3()));
    };
    for (const [from, to] of [["reach", "haul"], ["sit", "scoot"], ["scoot", "settle"], ["settle", "seated"]]) {
      const [end, start] = [joints(from, 1), joints(to, 0)];
      for (const index of BONES.keys()) expect(end[index].distanceTo(start[index]), `${from} to ${to}`).toBeLessThan(0.01);
    }
  });
});
