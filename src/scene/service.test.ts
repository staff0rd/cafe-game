import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { PART_CATALOG } from "../core/catalog";
import { clipPose, findClip } from "./animation";
import { applyPose, type Hand, handAt } from "./pose";
import { type BodyParams, bodyShape, BONES, createRig, DEFAULT_BODY_PARAMS, type Rig } from "./rig";
import { BITE, FINGERS, FORK, gripFor, PALM_TO_DISH, SERVED, SIP, toMorsel } from "./service";

const bodies = PART_CATALOG.categories[0].variants.map(({ id, params }) => [id, bodyShape({ ...DEFAULT_BODY_PARAMS, ...(params as Partial<BodyParams>) })] as const);

function posed(rig: Rig, clip: string, cycle: number): Rig {
  rig.root.scale.setScalar(1);
  applyPose(rig, clipPose(findClip(clip), cycle));
  rig.root.updateMatrixWorld(true);
  return rig;
}

const hand = (rig: Rig, side: Hand): Vector3 => handAt(rig.bones[side === "left" ? "forearmLeft" : "forearmRight"].matrixWorld, rig.shape, side);
const mouth = (rig: Rig): Vector3 => rig.bones.head.localToWorld(new Vector3(0, 0.135, 0.18)).multiplyScalar(rig.shape.height);
const cycles = Array.from({ length: 40 }, (_, index) => index / 40);

describe.each(bodies)("a %s body", (_, shape) => {
  const rig = createRig(shape);

  it.each(["carry", "hold"])("keeps both hands steady under a dish in the %s clip", (clip) => {
    for (const cycle of cycles) {
      posed(rig, clip, cycle);
      const [left, right] = [hand(rig, "left"), hand(rig, "right")];
      expect(left.distanceTo(right)).toBeCloseTo(0.18, 2);
      expect(left.add(right).multiplyScalar(0.5).distanceTo(new Vector3(0, 0.985 - PALM_TO_DISH, 0.34))).toBeLessThan(0.005);
    }
  });

  it("reaches over the worktop to work, without putting a hand through it", () => {
    for (const clip of ["brew", "cook"]) {
      for (const cycle of cycles) {
        posed(rig, clip, cycle);
        for (const side of ["left", "right"] as const) {
          expect(hand(rig, side).y).toBeGreaterThan(0.88);
          expect(hand(rig, side).z).toBeGreaterThan(0.4);
        }
      }
    }
  });

  it("takes food from the plate to the mouth", () => {
    for (const [clip, tool] of [["eat with fork", FORK], ["eat by hand", FINGERS]] as const) {
      const morsel = (cycle: number) => hand(posed(rig, clip, cycle), "right").add(new Vector3(...toMorsel(tool, cycle)));
      expect(morsel(BITE.taken).distanceTo(new Vector3(0, SERVED.up + 0.06, SERVED.ahead))).toBeLessThan(0.05);
      expect(morsel(BITE.eaten).distanceTo(mouth(rig))).toBeLessThan(0.03);
    }
  });

  it("lifts a mug by its handle and puts it back where it was", () => {
    for (const clip of ["sip coffee", "sip tea"] as const) {
      const grip = new Vector3(...gripFor(clip));
      for (const cycle of [0, 0.04, 0.96]) expect(hand(posed(rig, clip, cycle), "right").distanceTo(grip)).toBeLessThan(0.01);
      expect(hand(posed(rig, clip, (SIP.from + SIP.to) / 2), "right").distanceTo(mouth(rig))).toBeLessThan(0.15);
    }
  });
});

it("joins each movement to the one before without a jump", () => {
  const rig = createRig(bodyShape(DEFAULT_BODY_PARAMS));
  const joints = (clip: string, cycle: number) => {
    posed(rig, clip, cycle);
    return BONES.map((bone) => rig.bones[bone].getWorldPosition(new Vector3()));
  };
  const loops = ["brew", "cook", "eat with fork", "eat by hand", "sip coffee", "sip tea"];
  const joins: [string, number, string, number][] = [
    ["pick up", 1, "hold", 0],
    ["hold", 0, "set down", 0],
    ["set down", 1, "let go", 0],
    ["start brew", 0, "idle", 0],
    ["start eat with fork", 0, "seated", 0],
    ["start sip tea", 0, "seated", 0],
    ...loops.map((loop): [string, number, string, number] => [`start ${loop}`, 1, loop, 0]),
  ];
  for (const [from, end, to, start] of joins) {
    const [a, b] = [joints(from, end), joints(to, start)];
    for (const index of BONES.keys()) expect(a[index].distanceTo(b[index]), `${from} to ${to}, ${BONES[index]}`).toBeLessThan(0.015);
  }
  for (const clip of [...loops, "pick up", "set down", "let go"]) {
    let before = joints(clip, 0);
    for (let step = 1; step <= 200; step++) {
      const now = joints(clip, step / 200);
      for (const index of BONES.keys()) expect(now[index].distanceTo(before[index]), `${clip} at ${step / 200}`).toBeLessThan(0.05);
      before = now;
    }
  }
});
