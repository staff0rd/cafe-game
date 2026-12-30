import type { Builder } from "./builder";
import { type Business, isBroke, newBusiness } from "./business";
import { closeDay, type Day, isOver, openDay, stayClosed, stepDay, type Summary, takingsOf } from "./day";
import { type Need, whatIsMissing } from "./readiness";

export const SPEEDS = [0, 1, 2, 4] as const;
export type Speed = (typeof SPEEDS)[number];

export const STEP_SECONDS = 1 / 60;

const tomorrow = (business: Business): Business => ({ ...business, day: business.day + 1 });

/** Takes the cafe from being furnished, through a day of trading, to its summary and back. */
export class Game {
  speed: Speed = 1;
  /** The day being traded, while the cafe is open. */
  day?: Day;
  /** The day one step ago, to draw people part-way through a step. */
  before?: Day;
  /** How the day that has just ended went, until the player moves on. */
  summary?: Summary;
  private behind = 0;
  private readonly watchers: (() => void)[] = [];

  constructor(
    readonly builder: Builder,
    private readonly seed: () => number,
  ) {
    if (this.broke) builder.lock();
    builder.onChange(() => this.changed());
  }

  onChange(watcher: () => void): void {
    this.watchers.push(watcher);
    watcher();
  }

  get cash(): number {
    return this.builder.business.cash + (this.day ? takingsOf(this.day) : 0);
  }

  /** Whether too many days in debt have closed the cafe for good. */
  get broke(): boolean {
    return isBroke(this.builder.business);
  }

  /** What to bring back after a reload. A day cut short is not in it, so that day starts again. */
  get kept(): Business | undefined {
    if (this.day) return undefined;
    const { business } = this.builder;
    return this.summary && !this.broke ? tomorrow(business) : business;
  }

  /** How far the drawing has got from the last step to the next, from 0 to 1. */
  get progress(): number {
    return this.behind / STEP_SECONDS;
  }

  /** What the cafe still needs before it can open. */
  get missing(): Need[] {
    return whatIsMissing(this.builder.business, this.builder.service);
  }

  open(): void {
    if (this.day || this.summary || this.broke || this.missing.length > 0) return;
    const { business, floor } = this.builder;
    this.day = this.before = openDay(business, floor, this.seed());
    this.speed = 1;
    this.behind = 0;
    this.builder.lock();
  }

  /** Gets a cafe that can't open past the day, which still costs wages and rent. */
  stayClosed(): void {
    if (this.day || this.summary || this.broke || this.missing.length === 0) return;
    this.finish(stayClosed(this.builder.business));
    this.builder.lock();
  }

  setSpeed(speed: Speed): void {
    this.speed = speed;
    this.changed();
  }

  /** Moves the day on by some seconds of the player's time. */
  advance(seconds: number): void {
    if (!this.day || this.speed === 0) return;
    this.behind += seconds * this.speed;
    while (this.day && this.behind >= STEP_SECONDS) {
      this.behind -= STEP_SECONDS;
      this.before = this.day;
      this.day = stepDay(this.day, STEP_SECONDS);
      if (isOver(this.day)) this.finish(closeDay(this.builder.business, this.day));
    }
    this.changed();
  }

  /** Puts the summary away and gets ready for the next day. */
  next(): void {
    if (!this.summary || this.broke) return;
    this.summary = undefined;
    this.builder.unlock(tomorrow(this.builder.business));
  }

  /** Swaps a cafe that has gone broke for a new one. */
  startAgain(): void {
    if (!this.broke) return;
    this.summary = undefined;
    this.builder.restart(newBusiness());
  }

  private finish({ business, summary }: ReturnType<typeof closeDay>): void {
    this.builder.business = business;
    this.day = this.before = undefined;
    this.summary = summary;
  }

  private changed(): void {
    for (const watcher of this.watchers) watcher();
  }
}
