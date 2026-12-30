import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { fitLens, standBack } from "./framing";

const ROWS = 7;

/** How far down the window the back and front corners of the floor show, from 0 to 1. */
function floorOn(width: number, height: number, cols: number): { back: number; front: number } {
  const camera = new PerspectiveCamera(28, 1, 1, 120);
  fitLens(camera, width, height);
  camera.lookAt(standBack(camera, { cols, rows: ROWS }).target);
  camera.updateMatrixWorld();
  const down = (x: number, z: number): number => (1 - new Vector3(x, 0, z).project(camera).y) / 2;
  return { back: down(-0.5, -0.5), front: down(cols - 0.5, ROWS - 0.5) };
}

describe("framing the room", () => {
  it.each([[390, 844], [390, 664], [375, 667]])("shows some of the floor over an open panel at %i by %i", (width, height) => {
    // The tallest panel is half the window, over the bar and the gaps around it.
    const panelTop = 0.5 - 88 / height;
    for (const cols of [9, 11, 13]) {
      const { back, front } = floorOn(width, height, cols);
      expect((panelTop - back) / (front - back)).toBeGreaterThan(0.3);
    }
  });

  it("looks straight at the middle of the room in a wide window", () => {
    const camera = new PerspectiveCamera(28, 1, 1, 120);
    fitLens(camera, 390, 844);
    fitLens(camera, 1440, 900);
    const { target } = standBack(camera, { cols: 9, rows: ROWS });
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const { x, y } = target.project(camera);
    expect(x).toBeCloseTo(0);
    expect(y).toBeCloseTo(0);
  });
});
