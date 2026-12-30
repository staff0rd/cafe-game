import type { Builder, Tile } from "../cafe/builder";

interface Sight {
  tileAt: (x: number, y: number) => Tile | undefined;
  pieceAt: (x: number, y: number) => number | undefined;
}

/** Further than this between pressing and letting go is looking around, not a click. */
const CLICK_REACH = 4;
const STEPS: Record<string, readonly [across: number, down: number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

export function addControls(floor: HTMLElement, { tileAt, pieceAt }: Sight, builder: Builder, closePanel: () => void): void {
  let pressed: { x: number; y: number } | undefined;
  floor.addEventListener("pointermove", ({ buttons, offsetX, offsetY }) => {
    if (!builder.held || buttons) return;
    const tile = tileAt(offsetX, offsetY);
    if (tile) builder.aim(tile);
  });
  floor.addEventListener("pointerdown", ({ button, offsetX, offsetY }) => {
    pressed = button === 0 ? { x: offsetX, y: offsetY } : undefined;
  });
  floor.addEventListener("pointerup", ({ offsetX, offsetY }) => {
    const from = pressed;
    pressed = undefined;
    if (!from || Math.hypot(offsetX - from.x, offsetY - from.y) > CLICK_REACH) return;
    if (!builder.held) return builder.pick(pieceAt(offsetX, offsetY));
    const tile = tileAt(offsetX, offsetY);
    if (!tile) return;
    builder.aim(tile);
    builder.use();
  });

  floor.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const step = STEPS[event.key];
    if (step) builder.step(...step);
    else if (event.key === "Enter" && !event.repeat) builder.use();
    else return;
    event.preventDefault();
  });
  document.addEventListener("keydown", ({ key, ctrlKey, metaKey, altKey }) => {
    if (ctrlKey || metaKey || altKey) return;
    if (key === "Escape") {
      const busy = builder.held ?? builder.picked;
      builder.cancel();
      if (!busy) closePanel();
      else if (!builder.locked) floor.focus({ preventScroll: true });
    }
    if (key.toLowerCase() === "r" && (builder.held || builder.picked)) builder.turn();
  });
}
