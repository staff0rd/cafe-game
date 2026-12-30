import { Box3, Group } from "three";
import { describe, expect, it } from "vitest";
import { STARTING_LAYOUT } from "../cafe/layout";
import { pieceModel } from "./furniture";
import { cameraFor } from "./pictures";
import { buildRoom } from "./room";

describe("cameraFor", () => {
  it.each([
    ["chair", () => pieceModel("chair")],
    ["lamp", () => pieceModel("lamp")],
    ["room", () => buildRoom(STARTING_LAYOUT)],
  ])("fits the whole %s in the picture, and fills it one way", (_, make) => {
    const model = make();
    const camera = cameraFor(model);
    expect(model.parent).toBeNull();
    const seen = new Group().add(model);
    seen.applyMatrix4(camera.matrixWorldInverse);
    const { min, max } = new Box3().setFromObject(seen, true);
    for (const [low, high, from, to] of [[min.x, max.x, camera.left, camera.right], [min.y, max.y, camera.bottom, camera.top]]) {
      expect(low).toBeGreaterThan(from);
      expect(high).toBeLessThan(to);
      expect((low + high) / 2).toBeCloseTo((from + to) / 2);
    }
    const filled = Math.max((max.x - min.x) / (camera.right - camera.left), (max.y - min.y) / (camera.top - camera.bottom));
    expect(filled).toBeGreaterThan(0.95);
  });
});
