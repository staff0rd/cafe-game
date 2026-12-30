import { BoxGeometry, type BufferGeometry, Color, Group, InstancedMesh, type Material, Matrix4, Mesh } from "three";
import { DOOR, DOORWAY_HALF, type Layout, PAVING, pavingSlabs, WALL_THICKNESS } from "../cafe/layout";
import type { Random } from "../core/random";
import { MATERIALS as M, matte } from "./materials";
import { scatter } from "./scatter";
import { addMug, ball, cylinder, disc, Kit, lathe, ring, roundedBox, trailingPlant, tube } from "./shapes";

const WALL_HEIGHT = 2.7;
const DOOR_FROM = DOOR.r - DOORWAY_HALF;
const DOOR_TO = DOOR.r + DOORWAY_HALF;
const WINDOW = { from: 0.4, to: DOOR.r - 1.35, low: 1.12, high: 2.35 };
const TILE = { width: 0.24, height: 0.12, courses: 8, base: 0.1 };
const BOARD = 0.2;
/** The room's left and back edges. */
const EDGE = -0.5;

type Range = readonly [from: number, to: number];

interface Slab {
  at: readonly [x: number, y: number, z: number];
  size: readonly [width: number, height: number, depth: number];
  tint: Color;
}

function slabs(geometry: BufferGeometry, material: Material, list: readonly Slab[]): InstancedMesh {
  const mesh = new InstancedMesh(geometry, material, list.length);
  const matrix = new Matrix4();
  for (const [index, { at, size, tint }] of list.entries()) {
    mesh.setMatrixAt(index, matrix.makeScale(...size).setPosition(...at));
    mesh.setColorAt(index, tint);
  }
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

const blended = (from: number, to: number, share: number): Color => new Color(from).lerp(new Color(to), share);

class RoomBuilder {
  private readonly kit = new Kit();
  private readonly group = new Group();
  private readonly random: Random = scatter(11);
  private readonly right: number;
  private readonly front: number;

  constructor(private readonly layout: Layout) {
    this.right = layout.cols + EDGE;
    this.front = layout.rows + EDGE;
  }

  build(): Group {
    this.pavement();
    this.floorboards();
    this.walls();
    this.wallTiles();
    this.window();
    this.doorway();
    this.pendantLights();
    this.shelf(3, 1.9, 1.42);
    this.shelf(3, 1.9, 1.86);
    this.shelf(6, 1.5, 1.42);
    if (this.layout.cols > 7) this.chalkboard();
    this.poster();
    this.group.add(this.kit.build());
    return this.group;
  }

  private span(material: Material, [x0, x1]: Range, [y0, y1]: Range, [z0, z1]: Range, radius = 0.015): void {
    if (x1 - x0 <= 0.01 || z1 - z0 <= 0.01) return;
    this.kit.add(material, roundedBox(x1 - x0, y1 - y0, z1 - z0, radius), { at: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2] });
  }

  private pavement(): void {
    const { random, right, front } = this;
    const { slab, margin, top } = PAVING;
    const { across, deep } = pavingSlabs(this.layout);
    const start = EDGE - margin;
    const list: Slab[] = [];
    for (let column = 0; column < across; column++) {
      for (let row = 0; row < deep; row++) {
        list.push({
          tint: new Color(0x9c9186).multiplyScalar(0.9 + random() * 0.16),
          at: [start + (column + 0.5) * slab, top - 0.05 + random() * 0.006, start + (row + 0.5) * slab],
          size: [slab - 0.02, 1, slab - 0.02],
        });
      }
    }
    this.group.add(slabs(roundedBox(1, 0.1, 1, 0.012), matte(0xffffff, 0.95), list));
    this.span(M.kerb, [start - 0.12, start + across * slab + 0.12], [-0.36, -0.19], [start - 0.12, start + deep * slab + 0.12], 0.03);
    this.span(M.stone, [EDGE - WALL_THICKNESS, right + 0.16], [-0.2, -0.035], [EDGE - WALL_THICKNESS, front + 0.16], 0.02);
    this.span(M.oakDark, [right, right + 0.1], [-0.06, 0.035], [EDGE, front + 0.1], 0.02);
    this.span(M.oakDark, [EDGE, right + 0.1], [-0.06, 0.035], [front, front + 0.1], 0.02);
  }

  private floorboards(): void {
    const { random, right, front } = this;
    const boards: Slab[] = [];
    for (let row = 0; row < Math.round(this.layout.rows / BOARD); row++) {
      for (let x = EDGE - random() * 1.2; x < right; ) {
        const length = 1.1 + random() * 1.1;
        const [from, to] = [Math.max(EDGE, x), Math.min(right, x + length)];
        x += length;
        if (to - from <= 0.03) continue;
        boards.push({
          at: [(from + to) / 2, -0.015, EDGE + (row + 0.5) * BOARD],
          size: [to - from - 0.006, 1, BOARD - 0.006],
          tint: blended(0x946444, random() < 0.5 ? 0x744a2f : 0xac7f58, random() * 0.8),
        });
      }
    }
    this.group.add(slabs(new BoxGeometry(1, 0.03, 1), matte(0xffffff, 0.55), boards));
    this.span(M.soil, [EDGE, right], [-0.05, -0.025], [EDGE, front], 0.002);
  }

  private walls(): void {
    const { right, front } = this;
    const outside = EDGE - WALL_THICKNESS;
    const left: Range = [outside, EDGE];
    const { from, to, low, high } = WINDOW;
    this.span(M.plaster, [outside, right], [0, WALL_HEIGHT], [outside, EDGE]);
    this.span(M.plaster, left, [0, low], [EDGE, DOOR_FROM]);
    this.span(M.plaster, left, [low, high], [EDGE, from], 0.005);
    this.span(M.plaster, left, [low, high], [to, DOOR_FROM], 0.005);
    this.span(M.plaster, left, [high, WALL_HEIGHT], [EDGE, front], 0.005);
    this.span(M.plaster, left, [0, high], [DOOR_TO, front], 0.005);

    const rail = TILE.base + TILE.courses * TILE.height;
    for (const [bottom, height, depth] of [[0, 0.1, 0.045], [rail, 0.06, 0.06]]) {
      const tall: Range = [bottom, bottom + height];
      this.span(M.oakDark, [EDGE, right], tall, [EDGE, EDGE + depth]);
      this.span(M.oakDark, [EDGE, EDGE + depth], tall, [EDGE, DOOR_FROM - 0.06]);
      this.span(M.oakDark, [EDGE, EDGE + depth], tall, [DOOR_TO + 0.06, front]);
    }
    const coping: Range = [WALL_HEIGHT, WALL_HEIGHT + 0.07];
    this.span(M.greenDark, [outside - 0.03, right + 0.02], coping, [outside - 0.03, EDGE + 0.03], 0.02);
    this.span(M.greenDark, [outside - 0.03, EDGE + 0.03], coping, [EDGE, front + 0.02], 0.02);
  }

  /** Glossy tiles to waist height along the back and left walls. */
  private wallTiles(): void {
    const { random, right, front } = this;
    const tiles: Slab[] = [];
    const lay = ([from, to]: Range, back: boolean): void => {
      for (let course = 0; course < TILE.courses; course++) {
        for (let edge = from - (course % 2 ? TILE.width / 2 : 0); edge < to; edge += TILE.width) {
          const [start, end] = [Math.max(from, edge), Math.min(to, edge + TILE.width)];
          if (end - start < 0.02) continue;
          const tint = blended(0x1f6250, random() < 0.5 ? 0x123f33 : 0x348068, random() * 0.55);
          const [middle, length] = [(start + end) / 2, end - start - 0.008];
          const y = TILE.base + (course + 0.5) * TILE.height;
          const height = TILE.height - 0.008;
          tiles.push(
            back
              ? { at: [middle, y, EDGE + 0.012], size: [length, height, 0.024], tint }
              : { at: [EDGE + 0.012, y, middle], size: [0.024, height, length], tint },
          );
        }
      }
    };
    lay([EDGE, right], true);
    lay([EDGE, DOOR_FROM], false);
    lay([DOOR_TO, front], false);
    this.group.add(slabs(new BoxGeometry(1, 1, 1), matte(0xffffff, 0.16), tiles));
  }

  private window(): void {
    const { from, to, low, high } = WINDOW;
    const middle = EDGE - WALL_THICKNESS / 2;
    const bar = (tall: Range, along: Range, depth = 0.05): void =>
      this.span(M.greenDark, [middle - depth / 2, middle + depth / 2], tall, along, 0.01);
    bar([low, low + 0.05], [from, to], 0.1);
    bar([high - 0.05, high], [from, to], 0.1);
    bar([1.92, 1.95], [from, to]);
    const panes = Math.max(2, Math.round((to - from) / 0.75));
    for (let index = 0; index <= panes; index++) {
      const z = from + 0.02 + ((to - from - 0.04) * index) / panes;
      bar([low, high], [z - 0.02, z + 0.02]);
    }
    this.span(M.oak, [EDGE - 0.02, EDGE + 0.16], [low - 0.03, low + 0.02], [from - 0.06, to + 0.06]);
    const glass = new Mesh(new BoxGeometry(0.01, high - low, to - from), M.glass);
    glass.position.set(middle, (low + high) / 2, (from + to) / 2);
    const plant = trailingPlant();
    plant.position.set(EDGE + 0.1, low + 0.02, from + 0.35);
    this.group.add(glass, plant);
  }

  private doorway(): void {
    const outside = EDGE - WALL_THICKNESS;
    const frame: Range = [outside - 0.02, EDGE + 0.04];
    for (const z of [DOOR_FROM, DOOR_TO]) this.span(M.greenDark, frame, [0, 2.18], [z - 0.05, z + 0.05]);
    this.span(M.greenDark, frame, [2.13, 2.23], [DOOR_FROM - 0.05, DOOR_TO + 0.05]);
    this.kit.add(M.red, disc(0.36, 0.016, 0.006), { at: [DOOR.c + 0.02, 0, DOOR.r], scale: [1, 1, 1.1] });
    this.kit.add(M.cream, ring(0.29, 0.012, 6, 40), { at: [DOOR.c + 0.02, 0.014, DOOR.r], turn: [Math.PI / 2, 0, 0], scale: [1, 1.1, 0.5] });

    // The door itself, standing open against the wall outside the room
    const thick: Range = [DOOR_FROM - 0.05, DOOR_FROM];
    this.span(M.green, [outside - 0.92, outside], [0.02, 0.8], thick);
    for (const [near, far] of [[0, 0.08], [0.84, 0.92]]) this.span(M.green, [outside - far, outside - near], [0.8, 2.1], thick);
    this.span(M.green, [outside - 0.92, outside], [2.02, 2.12], thick);
  }

  private pendantLights(): void {
    const z = EDGE + 0.9;
    for (const x of [2.4, 3.6, 5.4, 6.6]) {
      if (x >= this.right) continue;
      this.span(M.brass, [x - 0.012, x + 0.012], [2.46, 2.484], [EDGE, EDGE + 0.92], 0.008);
      this.kit.add(M.black, cylinder(0.006, 0.006, 0.42, 8), { at: [x, 2.26, z] });
      this.kit.add(M.cream, lathe([[0.03, 0.14], [0.05, 0.13], [0.13, 0.05], [0.155, 0], [0.147, 0], [0.12, 0.045], [0.03, 0.12]]), { at: [x, 1.94, z] });
      this.kit.add(M.glow, ball(0.05), { at: [x, 1.97, z] });
      this.kit.add(M.brass, disc(0.035, 0.03), { at: [x, 2.06, z] });
    }
  }

  private shelf(middle: number, width: number, height: number): void {
    const [from, to] = [middle - width / 2, middle + width / 2];
    this.span(M.oak, [from, to], [height, height + 0.035], [EDGE, EDGE + 0.25]);
    for (const x of [from + 0.12, to - 0.12]) {
      this.kit.add(M.brass, tube([[x, height - 0.12, EDGE + 0.01], [x, height - 0.03, EDGE + 0.06], [x, height, EDGE + 0.2]], 0.01, 10));
    }
    for (let x = from + 0.12; x < to - 0.08; x += 0.15) this.crockery(x, height + 0.035, EDGE + 0.13);
  }

  private crockery(x: number, y: number, z: number): void {
    const { kit, random } = this;
    const pick = (...materials: readonly Material[]): Material => materials[Math.floor(random() * materials.length)];
    const kind = random();
    if (kind < 0.4) {
      addMug(kit, [x, y, z], pick(M.cream, M.green, M.red), { scale: 1.2 });
      if (random() < 0.6) addMug(kit, [x + 0.004, y + 0.09, z], M.cream, { scale: 1.1 });
    } else if (kind < 0.62) {
      for (let index = 0; index < 5; index++) kit.add(index % 2 ? M.blue : M.cream, disc(0.07, 0.014, 0.006), { at: [x, y + index * 0.016, z] });
    } else if (kind < 0.85) {
      kit.add(pick(M.coffee, M.cake, M.crumb), cylinder(0.05, 0.05, 0.13), { at: [x, y + 0.065, z] });
      kit.add(M.oak, disc(0.052, 0.03), { at: [x, y + 0.13, z] });
    } else {
      kit.add(M.greenDark, lathe([[0, 0], [0.04, 0], [0.042, 0.15], [0.016, 0.2], [0.016, 0.26], [0, 0.26]], 18), { at: [x, y, z] });
    }
  }

  private chalkboard(): void {
    const { cols } = this.layout;
    this.span(M.oakDark, [cols - 2.05, cols - 0.75], [1.3, 2.3], [EDGE, EDGE + 0.05]);
    this.span(M.slate, [cols - 1.99, cols - 0.81], [1.36, 2.24], [EDGE + 0.03, EDGE + 0.06], 0.005);
    const chalk = (across: Range, tall: Range): void => this.span(M.chalk, across, tall, [EDGE + 0.058, EDGE + 0.068], 0.002);
    for (let line = 0; line < 6; line++) {
      const y = 2.0 - line * 0.105;
      chalk([cols - 1.9, cols - 1.9 + 0.34 + this.random() * 0.24], [y, y + 0.032]);
      chalk([cols - 1.04, cols - 0.92], [y, y + 0.032]);
    }
    chalk([cols - 1.66, cols - 1.14], [2.1, 2.16]);
  }

  private poster(): void {
    this.kit.add(M.oakDark, roundedBox(0.62, 0.8, 0.04, 0.012), { at: [6, 2.08, EDGE + 0.02] });
    this.kit.add(M.crumb, roundedBox(0.52, 0.7, 0.02, 0.004), { at: [6, 2.08, EDGE + 0.036] });
    this.kit.add(M.red, ball(0.13), { at: [6, 2.13, EDGE + 0.046], scale: [1, 1, 0.05] });
    this.kit.add(M.green, roundedBox(0.3, 0.12, 0.006, 0.002), { at: [6, 1.93, EDGE + 0.05] });
  }
}

export function buildRoom(layout: Layout): Group {
  return new RoomBuilder(layout).build();
}
