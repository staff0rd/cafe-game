import { DetachedBindMode, Skeleton, SkinnedMesh, type Vector3 } from "three";
import { clipPose, clipSeconds, findClip } from "../scene/animation";
import { applyPose, type Hand, handAt } from "../scene/pose";
import { type BodyShape, BONES, createRig, type Rig } from "../scene/rig";

export const FRAMES_PER_CYCLE = 48;
const FRAMES_PER_SECOND = 60;
const LOOPED_FRAMES_PER_SECOND = 40;

/** Keeps the matrices it was built with, so three uploads them to the GPU once instead of every frame. */
class FrozenSkeleton extends Skeleton {
  private frozen = false;

  override update(): void {
    if (this.frozen) return;
    super.update();
    this.frozen = true;
  }
}

function freeze(shape: BodyShape, clip: string, frame: number): Skeleton {
  const rig = createRig(shape);
  applyPose(rig, clipPose(findClip(clip), frame / framesIn(clip)));
  rig.root.scale.setScalar(1);
  rig.root.updateMatrixWorld(true);
  const skeleton = new FrozenSkeleton(BONES.map((name) => rig.bones[name]), rig.skeleton.boneInverses);
  skeleton.update();
  return skeleton;
}

/** Clips that play once move against the furniture, so they get a frame for every screen refresh. */
function framesIn(clip: string): number {
  const found = findClip(clip);
  if (found.once) return Math.ceil(clipSeconds(found) * FRAMES_PER_SECOND);
  return Math.max(FRAMES_PER_CYCLE, Math.ceil(clipSeconds(found) * LOOPED_FRAMES_PER_SECOND));
}

function frameAt(clip: string, cycle: number): number {
  const frames = framesIn(clip);
  if (findClip(clip).once) return Math.round(Math.min(1, Math.max(0, cycle)) * frames);
  return Math.floor((((cycle % 1) + 1) % 1) * frames) % frames;
}

interface Puppet {
  /** Shows a point in a clip's cycle. */
  show: (clip: string, cycle: number) => void;
  /** Where the middle of a hand is in the pose being shown, in metres from between the feet. */
  hand: (hand: Hand) => Vector3;
}

const FOREARMS = { left: BONES.indexOf("forearmLeft"), right: BONES.indexOf("forearmRight") };

/** Every frame of every clip per body, shared by the whole crowd. */
export class PoseLibrary {
  private readonly skeletons = new Map<string, Map<string, Skeleton>>();

  /** Detaches a rig from its own bones, to be posed from the library. */
  adopt(rig: Rig): Puppet {
    const meshes = rig.root.children.filter((child) => child instanceof SkinnedMesh);
    rig.root.remove(rig.bones.hips);
    rig.skeleton.dispose();
    const body = JSON.stringify(rig.shape);
    const poses = this.skeletons.get(body) ?? new Map<string, Skeleton>();
    this.skeletons.set(body, poses);
    for (const mesh of meshes) mesh.bindMode = DetachedBindMode;
    let shown = rig.skeleton;
    return {
      show: (clip, cycle) => {
        const frame = frameAt(clip, cycle);
        const key = `${clip}:${frame}`;
        shown = poses.get(key) ?? freeze(rig.shape, clip, frame);
        poses.set(key, shown);
        for (const mesh of meshes) mesh.skeleton = shown;
      },
      hand: (hand) => handAt(shown.bones[FOREARMS[hand]].matrixWorld, rig.shape, hand),
    };
  }

  dispose(): void {
    for (const poses of this.skeletons.values()) for (const skeleton of poses.values()) skeleton.dispose();
    this.skeletons.clear();
  }
}
