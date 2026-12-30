import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  HalfFloatType,
  HemisphereLight,
  MathUtils,
  Mesh,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Raycaster,
  Scene,
  ShadowMaterial,
  Vector2,
  type Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { GTAOPass } from "three/examples/jsm/postprocessing/GTAOPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import type { Layout } from "../cafe/layout";
import { Pace } from "./pace";

const BACKDROP = 0xdc9f7c;
const FIELD_OF_VIEW = 28;
const CANVAS_LABEL =
  "Cafe floor. Arrow keys move over the tiles, Enter chooses a piece or places the one you are holding, R turns it, Escape cancels. While the cafe is open nothing can be moved. Drag to look around and scroll to zoom.";
const SOFTER_SHADOWS = 2048;

export interface Stage {
  scene: Scene;
  canvas: HTMLCanvasElement;
  /** The line of sight through a point on the canvas, in its own pixels. */
  sight: (x: number, y: number) => Raycaster;
  /** Where a point in the room shows on the canvas, in its own pixels. */
  onCanvas: (point: Vector3) => { x: number; y: number };
  /** Points the sun and the camera at a room of this size. */
  frame: (room: Pick<Layout, "cols" | "rows">) => void;
  render: (seconds: number) => void;
  onFrame: (draw: (milliseconds: number) => void) => void;
}

function addLights(scene: Scene): DirectionalLight {
  scene.add(new HemisphereLight(0xfff1df, 0xb98a68, 0.95));
  const sun = new DirectionalLight(0xffe2b8, 3.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.radius = 5;
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  return sun;
}

function addGround(scene: Scene): void {
  const ground = new Mesh(new PlaneGeometry(200, 200), new ShadowMaterial({ opacity: 0.22, color: 0x4a1f10 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.36;
  ground.receiveShadow = true;
  scene.add(ground);
}

export function createStage(container: HTMLElement): Stage {
  const scene = new Scene();
  scene.background = new Color(BACKDROP);
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  const studio = new PMREMGenerator(renderer);
  scene.environment = studio.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.42;
  studio.dispose();
  const sun = addLights(scene);
  addGround(scene);

  const canvas = renderer.domElement;
  canvas.setAttribute("aria-label", CANVAS_LABEL);
  canvas.tabIndex = 0;
  container.prepend(canvas);
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 1, 120);
  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { maxPolarAngle: 1.35, minDistance: 5, maxDistance: 40, enablePan: false, enableDamping: true });

  const composer = new EffectComposer(renderer, new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 }));
  const contactShading = new GTAOPass(scene, camera, 1, 1);
  contactShading.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1, thickness: 1, scale: 1.1, samples: 12 });
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(contactShading);
  composer.addPass(new OutputPass());

  let ratio = Math.min(2, window.devicePixelRatio);
  let room: Pick<Layout, "cols" | "rows"> | undefined;

  const placeCamera = ({ cols, rows }: Pick<Layout, "cols" | "rows">): void => {
    const [x, z] = [(cols - 1) / 2, (rows - 1) / 2];
    controls.target.set(x, 0.5, z);
    const span = (cols + rows) * 0.74;
    const tan = Math.tan(MathUtils.degToRad(FIELD_OF_VIEW / 2));
    const distance = Math.max(span / 2 / (tan * camera.aspect), (span * 0.55 + 2.6) / 2 / tan) * 1.06;
    camera.position.set(x + distance * 0.6, 0.55 + distance * 0.53, z + distance * 0.6);
    controls.maxDistance = distance * 1.6;
    controls.update();
  };

  const placeSun = ({ cols, rows }: Pick<Layout, "cols" | "rows">): void => {
    const [x, z] = [cols / 2, rows / 2];
    const half = Math.hypot(cols, rows) / 2 + 2;
    sun.target.position.set(x, 0, z);
    sun.position.set(x - 12, 18, z + 7);
    Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 50 });
    sun.shadow.camera.updateProjectionMatrix();
  };

  const setSize = (): void => {
    const [width, height] = [Math.max(1, container.clientWidth), Math.max(1, container.clientHeight)];
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height);
    composer.setPixelRatio(ratio);
    composer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const resize = (): void => {
    setSize();
    if (room) placeCamera(room);
  };
  new ResizeObserver(resize).observe(container);
  resize();

  const sharpen = (most: number) => (): void => {
    ratio = Math.min(ratio, most);
    setSize();
  };
  const pace = new Pace([
    ...[1.5, 1].filter((lower) => lower < ratio).map(sharpen),
    () => void (contactShading.enabled = false),
    () => {
      sun.shadow.mapSize.setScalar(SOFTER_SHADOWS);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    },
  ]);

  const raycaster = new Raycaster();
  return {
    scene,
    canvas,
    sight: (x, y) => {
      raycaster.setFromCamera(new Vector2((x / container.clientWidth) * 2 - 1, 1 - (y / container.clientHeight) * 2), camera);
      return raycaster;
    },
    onCanvas: (point) => {
      const { x, y } = point.clone().project(camera);
      return { x: ((x + 1) / 2) * container.clientWidth, y: ((1 - y) / 2) * container.clientHeight };
    },
    frame: (next) => {
      room = next;
      placeSun(next);
      placeCamera(next);
    },
    render: (seconds) => {
      controls.update();
      pace.frame(seconds);
      composer.render(seconds);
    },
    onFrame: (draw) => renderer.setAnimationLoop(draw),
  };
}
