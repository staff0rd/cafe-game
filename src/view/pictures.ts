import { ACESFilmicToneMapping, Box3, DirectionalLight, Group, HemisphereLight, type Object3D, OrthographicCamera, PMREMGenerator, Scene, WebGLRenderer } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { SHOP } from "../cafe/business";
import { type PieceType, STARTING_LAYOUT } from "../cafe/layout";
import { pieceModel } from "./furniture";
import { buildRoom } from "./room";

const WIDTH = 216;
const HEIGHT = 180;
const MARGIN = 1.04;
const FAR = 100;

/** Looks at a model from the side the player first sees the cafe from, as close as it fits. */
export function cameraFor(model: Object3D): OrthographicCamera {
  const camera = new OrthographicCamera();
  camera.position.set(0.6, 0.53, 0.6);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const seen = new Group().add(model);
  seen.applyMatrix4(camera.matrixWorldInverse);
  const { min, max } = new Box3().setFromObject(seen, true);
  seen.remove(model);
  const [x, y] = [(min.x + max.x) / 2, (min.y + max.y) / 2];
  const half = (Math.max((max.x - min.x) / WIDTH, (max.y - min.y) / HEIGHT) / 2) * MARGIN;
  Object.assign(camera, { left: x - half * WIDTH, right: x + half * WIDTH, top: y + half * HEIGHT, bottom: y - half * HEIGHT, near: -FAR, far: FAR });
  camera.updateProjectionMatrix();
  return camera;
}

/** Pictures of everything in the shop and of an empty room, as image addresses. */
export function drawPictures(): Record<PieceType | "room", string> {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(WIDTH, HEIGHT);
  renderer.toneMapping = ACESFilmicToneMapping;
  const scene = new Scene();
  const studio = new PMREMGenerator(renderer);
  scene.environment = studio.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.6;
  studio.dispose();
  const sun = new DirectionalLight(0xffe2b8, 2.8);
  sun.position.set(-4, 18, 13);
  scene.add(new HemisphereLight(0xfff1df, 0xb98a68, 1.1), sun);

  const draw = (model: Object3D): string => {
    const camera = cameraFor(model);
    scene.add(model);
    renderer.render(scene, camera);
    scene.remove(model);
    return renderer.domElement.toDataURL();
  };
  const pieces = Object.fromEntries((Object.keys(SHOP) as PieceType[]).map((type) => [type, draw(pieceModel(type))])) as Record<PieceType, string>;
  const pictures = { ...pieces, room: draw(buildRoom(STARTING_LAYOUT)) };
  renderer.dispose();
  renderer.forceContextLoss();
  return pictures;
}
