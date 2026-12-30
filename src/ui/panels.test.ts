// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { Builder } from "../cafe/builder";
import { newBusiness } from "../cafe/business";
import { Game } from "../cafe/game";
import { addControls } from "./controls";
import { element, money } from "./dom";
import { drawPanels } from "./panels";
import { drawTrading } from "./trading";

const SCALE = 10;
let builder: Builder;
let game: Game;
let floor: HTMLElement;

const button = (text: string): HTMLButtonElement =>
  [...document.querySelectorAll("button")].find(({ textContent }) => textContent?.includes(text))!;
const press = (key: string, on: Element = document.activeElement!): void => {
  on.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
};
function point(type: string, c: number, r: number, more: PointerEventInit = {}): void {
  const event = new PointerEvent(type, { bubbles: true, button: 0, ...more });
  Object.defineProperties(event, { offsetX: { value: c * SCALE }, offsetY: { value: r * SCALE } });
  floor.dispatchEvent(event);
}
const click = (c: number, r: number): void => {
  point("pointerdown", c, r);
  point("pointerup", c, r);
};

beforeEach(() => {
  document.body.replaceChildren();
  const [header, body, tip, pick] = ["top", "body", "tip", "pick"].map((id) => element("div", { id }));
  floor = element("div", { tabIndex: 0 });
  document.body.append(header, floor, tip, pick, body);
  builder = new Builder(newBusiness());
  game = new Game(builder, () => 1);
  const [trade, foot] = ["trade", "foot"].map((id) => element("div", { id }));
  const dialog = element("dialog");
  document.body.append(trade, foot, dialog);
  drawPanels({ header, body, tip, pick, floor }, game);
  drawTrading({ panel: trade, foot, dialog }, game);
  const tileAt = (x: number, y: number) => ({ c: Math.round(x / SCALE), r: Math.round(y / SCALE) });
  const pieceAt = (x: number, y: number) => {
    const { c, r } = tileAt(x, y);
    return builder.business.layout.pieces.find((piece) => piece.c === c && piece.r === r)?.id;
  };
  addControls(floor, { tileAt, pieceAt }, builder);
});

describe("building by mouse", () => {
  it("buys, chooses, moves and sells", () => {
    button("Fiddle-leaf fig").click();
    point("pointermove", 1, 2);
    click(1, 2);
    press("Escape");
    expect(document.querySelector("#top")!.textContent).toContain("$655");
    click(1, 2);
    expect(document.querySelector("#pick")!.textContent).toContain("Fiddle-leaf fig");
    button("Move").click();
    click(1, 1);
    expect(builder.business.layout.pieces[14]).toMatchObject({ c: 1, r: 1 });
    click(1, 1);
    button("Sell for $22").click();
    expect(builder.business.cash).toBe(677);
    expect(document.querySelector<HTMLElement>("#pick")!.hidden).toBe(true);
  });

  it("does not take looking around for a click", () => {
    button("Fiddle-leaf fig").click();
    point("pointerdown", 1, 2);
    point("pointermove", 3, 2, { buttons: 1 });
    point("pointerup", 3, 2);
    expect(builder.business.layout.pieces).toHaveLength(14);
  });
});

describe("building by keyboard", () => {
  it("buys, turns, chooses, moves and sells without the mouse", () => {
    button("Floor lamp").click();
    expect(document.activeElement).toBe(floor);
    press("ArrowUp");
    press("ArrowUp");
    press("r");
    press("Enter");
    press("Escape");
    expect(builder.business.layout.pieces[14]).toMatchObject({ type: "lamp", c: 5, r: 2, rot: 1 });
    press("Enter");
    expect(builder.picked?.type).toBe("lamp");
    press("r");
    expect(builder.picked?.rot).toBe(2);
    button("Move").click();
    press("ArrowUp");
    press("Enter");
    expect(builder.business.layout.pieces[14]).toMatchObject({ c: 5, r: 1, rot: 2 });
    press("Enter");
    button("Sell").click();
    expect(builder.business.layout.pieces).toHaveLength(14);
    expect(document.activeElement).toBe(floor);
  });

  it("says why a piece can't go somewhere", () => {
    button("Floor lamp").click();
    press("ArrowRight");
    press("ArrowRight");
    const notice = document.querySelector("#tip span")!;
    expect(notice.textContent).toBe("Something is already here");
    expect(notice.className).toBe("no");
  });
});

describe("the Build panel", () => {
  it("offers only what the player can afford", () => {
    button("$600").click();
    expect(builder.business.layout.cols).toBe(11);
    expect(button("$600").disabled).toBe(true);
    expect(button("Coffee machine").disabled).toBe(true);
    expect(button("Table").disabled).toBe(false);
    expect(document.querySelector("#body")!.textContent).toContain("11 to 13 tiles wide");
  });
});

describe("opening for the day", () => {
  const hidden = (id: string): boolean => document.querySelector<HTMLElement>(`#${id}`)!.hidden === true;

  it("swaps building for the day's figures and the speed controls", () => {
    expect(document.querySelector("#foot")!.textContent).toContain("About 17 guests today. Wages and rent come to $85.");
    button("Fiddle-leaf fig").click();
    button("Open for the day").click();
    expect([hidden("body"), hidden("trade")]).toEqual([true, false]);
    expect(document.querySelector("#trade")!.textContent).toContain("8:00 am");
    expect(document.activeElement).toBe(button("1×"));
    click(1, 2);
    press("Enter", floor);
    expect(builder.business.layout.pieces).toHaveLength(14);
    button("Pause").click();
    expect(button("Pause").getAttribute("aria-pressed")).toBe("true");
    expect(game.speed).toBe(0);
  });

  it("sums the day up, then goes back to building on the next day", { timeout: 60_000 }, () => {
    button("Open for the day").click();
    while (!game.summary) game.advance(1);
    const dialog = document.querySelector("dialog")!;
    expect(dialog.open).toBe(true);
    for (const words of ["Day 1 is done", "Wages−$70", "Rent−$15", "Made today"]) expect(dialog.textContent).toContain(words);
    button("Get ready for day 2").click();
    expect(dialog.open).toBe(false);
    expect([hidden("body"), hidden("trade")]).toEqual([false, true]);
    expect(document.querySelector("#top")!.textContent).toContain(`Day2Cash${money(builder.business.cash)}`);
    expect(document.activeElement).toBe(button("Open for the day"));
  });
});

describe("money", () => {
  it("shows cents only when there are some", () => {
    expect([1200, 5.5, -260].map(money)).toEqual(["$1,200", "$5.50", "−$260"]);
  });
});
