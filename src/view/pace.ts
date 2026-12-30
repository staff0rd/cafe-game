/** Slower than this is visibly choppy. */
const SLOW_FRAME_SECONDS = 1 / 40;
/** Longer than this is a hidden tab or a one-off pause, not slow drawing. */
const PAUSE_SECONDS = 0.5;
const SLOW_FRAMES = 45;

/** Gives things up one at a time, the least missed first, while a computer can't keep up. */
export class Pace {
  private slow = 0;

  constructor(private readonly savings: (() => void)[]) {}

  /** Takes note of how long a frame took. */
  frame(seconds: number): void {
    if (seconds > PAUSE_SECONDS) return;
    this.slow = seconds > SLOW_FRAME_SECONDS ? this.slow + 1 : Math.max(0, this.slow - 1);
    if (this.slow < SLOW_FRAMES) return;
    this.slow = 0;
    this.savings.shift()?.();
  }
}
