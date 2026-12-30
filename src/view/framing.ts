import { MathUtils, type PerspectiveCamera, Vector3 } from "three";
import type { Layout } from "../cafe/layout";

type Room = Pick<Layout, "cols" | "rows">;

/** Matches the width in style.css where panels start to open across the whole window. */
const NARROW = 760;
/** How much of a narrow window's height the room is drawn above the middle, to show over an open panel. */
const LIFT = 0.12;

/** Suits the camera's lens to the window, whether or not a panel is open, so opening one moves nothing. */
export function fitLens(camera: PerspectiveCamera, width: number, height: number): void {
  camera.aspect = width / height;
  if (width <= NARROW) camera.setViewOffset(width, height, 0, height * LIFT, width, height);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}

/** Stands the camera where the whole room can be seen, and says what it should look at and from how far. */
export function standBack(camera: PerspectiveCamera, { cols, rows }: Room): { target: Vector3; distance: number } {
  const target = new Vector3((cols - 1) / 2, 0.5, (rows - 1) / 2);
  const span = (cols + rows) * 0.74;
  const tan = Math.tan(MathUtils.degToRad(camera.fov / 2));
  const distance = Math.max(span / 2 / (tan * camera.aspect), (span * 0.55 + 2.6) / 2 / tan) * 1.06;
  camera.position.set(target.x + distance * 0.6, 0.55 + distance * 0.53, target.z + distance * 0.6);
  return { target, distance };
}
