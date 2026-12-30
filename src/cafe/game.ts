import type { Builder } from "./builder";
import { closeDay, type Day, isOver, openDay, stepDay, type Summary, takingsOf } from "./day";
import { whatIsMissing } from "./readiness";

export const SPEEDS = [0, 1, 2, 4] as const;
export type Speed = (typeof SPEEDS)[number];

export const STEP_SECONDS = 1 / 60;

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
    builder.onChange(() => this.changed());
  }

  onChange(watcher: () => void): void {
    this.watchers.push(watcher);
    watcher();
  }

  get cash(): number {
    return this.builder.business.cash + (this.day ? takingsOf(this.day) : 0);
  }

  /** How far the drawing has got from the last step to the next, from 0 to 1. */
  get progress(): number {
    return this.behind / STEP_SECONDS;
  }

  /** What the cafe still needs before it can open. */
  get missing(): string[] {
    return whatIsMissing(this.builder.business, this.builder.service);
  }

  open(): void {
    if (this.day || this.summary || this.missing.length > 0) return;
    const { business, floor } = this.builder;
    this.day = this.before = openDay(business, floor, this.seed());
    this.speed = 1;
    this.behind = 0;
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
      if (isOver(this.day)) this.close(this.day);
    }
    this.changed();
  }

  /** Puts the summary away and gets ready for the next day. */
  next(): void {
    if (!this.summary) return;
    this.summary = undefined;
    const { business } = this.builder;
    this.builder.unlock({ ...business, day: business.day + 1 });
  }

  private close(day: Day): void {
    const { business, summary } = closeDay(this.builder.business, day);
    this.builder.business = business;
    this.day = this.before = undefined;
    this.summary = summary;
  }

  private changed(): void {
    for (const watcher of this.watchers) watcher();
  }
}
