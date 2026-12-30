import { describe, expect, it, vi } from "vitest";
import { Builder } from "./builder";
import { type Business, newBusiness } from "./business";
import { Game } from "./game";
import { keepSaved, loadBusiness } from "./save";

function memory(text?: string) {
  const store = { text, getItem: () => store.text ?? null, setItem: vi.fn((_: string, value: string) => void (store.text = value)) };
  return store;
}
type Memory = ReturnType<typeof memory>;
const load = (store: Memory): Business | undefined => loadBusiness(() => store);

function play(store: Memory, business = load(store) ?? newBusiness()): Game {
  const game = new Game(new Builder(business), () => 1);
  keepSaved(game, () => store);
  return game;
}

describe("saving the cafe", () => {
  it("brings back what the player changed", () => {
    const store = memory();
    const { builder } = play(store);
    builder.take("plant");
    builder.aim({ c: 1, r: 1 });
    builder.use();
    builder.manage((business) => ({ ...business, reputation: 3.75 }));
    expect(load(store)).toEqual(builder.business);
    expect(load(store)!.layout.pieces).toHaveLength(15);
  });

  it("does not save again when nothing has changed", () => {
    const store = memory();
    const { builder } = play(store);
    builder.take("plant");
    builder.aim({ c: 1, r: 1 });
    expect(store.setItem).toHaveBeenCalledTimes(1);
  });

  it("starts a day that was cut short again, and moves on from one that had ended", { timeout: 60_000 }, () => {
    const store = memory();
    const game = play(store);
    game.open();
    game.advance(100);
    expect(load(store)).toEqual(newBusiness());
    while (!game.summary) game.advance(1);
    expect(load(store)).toEqual({ ...game.builder.business, day: 2 });
    game.next();
    expect(load(store)).toEqual(game.builder.business);
  });

  it("still offers a new cafe after a reload once the old one has gone broke", () => {
    const store = memory();
    play(store, { ...newBusiness(), day: 9, cash: -300, daysInDebt: 3 });
    const game = play(store);
    expect(game.broke).toBe(true);
    expect(game.builder.locked).toBe(true);
    game.startAgain();
    expect(load(store)).toEqual(newBusiness());
  });

  it("carries on when the browser won't keep anything", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const blocked = (): never => {
      throw new Error("blocked");
    };
    expect(loadBusiness(blocked)).toBeUndefined();
    const game = new Game(new Builder(newBusiness()), () => 1);
    keepSaved(game, blocked);
    game.open();
    expect(game.day).toBeDefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe("a save that can't be read", () => {
  const start = newBusiness();
  const [first, second] = start.layout.pieces;
  const pieces = (...changed: object[]) => ({ layout: { ...start.layout, pieces: changed } });
  const saved = (changes: object, version = 1): Memory => memory(JSON.stringify({ version, business: { ...start, ...changes } }));

  it("is read when nothing is wrong with it", () => {
    expect(load(saved({}))).toEqual(start);
  });

  it.each([
    ["nothing", memory()],
    ["broken text", memory("{")],
    ["something else", memory("[1]")],
    ["another version", saved({}, 2)],
    ["no cash", saved({ cash: null })],
    ["too many stars", saved({ reputation: 9 })],
    ["a room of the wrong size", saved({ layout: { ...start.layout, cols: 40 } })],
    ["an unknown piece", saved(pieces({ ...first, type: "throne" }))],
    ["two pieces on one tile", saved(pieces(first, { ...second, c: first.c, r: first.r }))],
    ["a piece in the doorway", saved(pieces({ ...first, c: 0, r: 5 }))],
    ["a piece numbered past the next one", saved({ nextPieceId: 3 })],
    ["an unknown role", saved({ staff: [{ ...start.staff[0], role: "toString" }] })],
    ["a dish missing from the menu", saved({ menu: { ...start.menu, tea: undefined } })],
    ["stock below nothing", saved({ stock: { ...start.stock, milk: -1 } })],
  ])("starts fresh from %s", (_, store) => {
    expect(load(store)).toBeUndefined();
  });
});
