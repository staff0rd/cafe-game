import { describe, expect, it } from "vitest";
import { Builder } from "./builder";
import { hire, letGo, newBusiness } from "./business";
import { Game } from "./game";

const starting = (): Game => new Game(new Builder(newBusiness()), () => 1);

describe("Game", () => {
  it("stops the player changing the cafe while it is open", () => {
    const game = starting();
    const { builder } = game;
    builder.take("plant");
    game.open();
    expect(builder.held).toBeUndefined();
    const before = builder.business;
    builder.take("plant");
    builder.aim({ c: 1, r: 1 });
    builder.use();
    builder.pick(1);
    builder.step(1, 0);
    builder.turn();
    builder.sell();
    builder.expand();
    builder.manage((business) => ({ ...business, staff: [] }));
    expect(builder).toMatchObject({ held: undefined, picked: undefined, notice: undefined, business: before });
  });

  it("stays closed while something is missing", () => {
    const game = starting();
    game.builder.manage((business) => letGo(business, 3));
    game.open();
    expect(game.day).toBeUndefined();
    game.builder.manage((business) => hire(business, "waiter"));
    game.open();
    expect(game.day).toBeDefined();
  });

  it("pauses, and runs faster at higher speeds", () => {
    const game = starting();
    game.open();
    game.advance(1);
    expect(game.day!.clock).toBeCloseTo(1, 1);
    game.setSpeed(4);
    game.advance(1);
    expect(game.day!.clock).toBeCloseTo(5, 1);
    game.setSpeed(0);
    game.advance(10);
    expect(game.day!.clock).toBeCloseTo(5, 1);
  });

  it("takes money as guests pay, ends with a summary, then lets the player build again", { timeout: 60_000 }, () => {
    const game = starting();
    const { builder } = game;
    const { cash } = builder.business;
    game.open();
    let most = cash;
    while (!game.summary) {
      game.advance(1);
      most = Math.max(most, game.cash);
    }
    expect(most).toBeGreaterThan(cash);
    expect(builder.locked).toBe(true);
    expect(game.day).toBeUndefined();
    expect(game.cash).toBe(cash + game.summary.profit);
    game.open();
    expect(game.day).toBeUndefined();
    game.next();
    expect(builder).toMatchObject({ locked: false, business: { day: 2, cash: game.cash } });
    game.open();
    expect(game.day?.clock).toBe(0);
  });
});
