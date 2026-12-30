// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { Builder } from "../cafe/builder";
import { newBusiness } from "../cafe/business";
import type { Day } from "../cafe/day";
import { Game } from "../cafe/game";
import { addControls } from "./controls";
import { element, money } from "./dom";
import { drawPanels } from "./panels";
import { drawTrading } from "./trading";

const SCALE = 10;
const PICTURES = { table: "table.png", chair: "chair.png", coffee: "coffee.png", kitchen: "kitchen.png", plant: "plant.png", lamp: "lamp.png", room: "room.png" };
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
  const [header, bar, panels, tip, pick] = ["top", "bar", "panels", "tip", "pick"].map((id) => element("div", { id }));
  floor = element("div", { tabIndex: 0 });
  document.body.append(header, floor, tip, pick, bar, panels);
  builder = new Builder(newBusiness());
  game = new Game(builder, () => 1);
  const [clock, alerts, foot, speeds] = ["clock", "alerts", "foot", "speed"].map((id) => element("div", { id }));
  const dialog = element("dialog");
  document.body.append(clock, alerts, foot, speeds, dialog);
  const closePanel = drawPanels({ header, bar, panels, tip, pick, floor }, game, PICTURES);
  drawTrading({ clock, alerts, foot, speeds, dialog }, game);
  const tileAt = (x: number, y: number) => ({ c: Math.round(x / SCALE), r: Math.round(y / SCALE) });
  const pieceAt = (x: number, y: number) => {
    const { c, r } = tileAt(x, y);
    return builder.business.layout.pieces.find((piece) => piece.c === c && piece.r === r)?.id;
  };
  addControls(floor, { tileAt, pieceAt }, builder, closePanel);
});

const hidden = (id: string): boolean => document.querySelector<HTMLElement>(`#${id}`)!.hidden === true;
const named = (label: string): HTMLButtonElement => document.querySelector(`[aria-label="${label}"]`)!;
const NAMES = ["Build", "Staff", "Menu", "Stock"];
/** The panels on show, which the buttons in the bar must agree with. */
function openPanels(): string[] {
  const open = NAMES.filter((name) => !hidden(`panel-${name.toLowerCase()}`));
  expect(NAMES.filter((name) => button(name).getAttribute("aria-expanded") === "true")).toEqual(open);
  return open;
}

describe("opening and closing panels", () => {
  it("starts with every panel closed", () => {
    expect(openPanels()).toEqual([]);
    for (const name of NAMES) expect(document.getElementById(button(name).getAttribute("aria-controls")!)).not.toBeNull();
  });

  it("opens one at a time, and puts down what was in hand", () => {
    button("Build").click();
    expect(openPanels()).toEqual(["Build"]);
    button("Floor lamp").click();
    button("Staff").click();
    expect(builder.held).toBeUndefined();
    expect(openPanels()).toEqual(["Staff"]);
  });

  it("closes with the same button, the close button or Escape, and goes back to the button", () => {
    const ways = [() => button("Menu").click(), () => named("Close Menu").click(), () => press("Escape")];
    for (const close of ways) {
      button("Menu").click();
      expect(openPanels()).toEqual(["Menu"]);
      named("Raise the price of Flat white").focus();
      close();
      expect(openPanels()).toEqual([]);
      expect(document.activeElement).toBe(button("Menu"));
    }
  });

  it("puts down what was in hand when Build is closed", () => {
    button("Build").click();
    button("Floor lamp").click();
    named("Close Build").click();
    expect(builder.held).toBeUndefined();
  });

  it("keeps Build open while pieces are placed, and Escape puts down a held or chosen piece first", () => {
    button("Build").click();
    button("Fiddle-leaf fig").click();
    click(1, 2);
    expect(openPanels()).toEqual(["Build"]);
    press("Escape");
    expect(builder.held).toBeUndefined();
    expect(openPanels()).toEqual(["Build"]);
    click(1, 2);
    expect(builder.picked).toBeDefined();
    button("Turn").focus();
    press("Escape");
    expect(document.activeElement).toBe(floor);
    expect(builder.picked).toBeUndefined();
    expect(openPanels()).toEqual(["Build"]);
    press("Escape");
    expect(openPanels()).toEqual([]);
    expect(document.activeElement).toBe(button("Build"));
  });

  it("leaves the focus alone when Escape has nothing to close", () => {
    floor.focus();
    press("Escape");
    expect(document.activeElement).toBe(floor);
  });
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
    expect(button("Bigger room").title).toBe("Two more columns, 11 to 13 tiles wide");
    expect(document.querySelector("#panel-build")!.textContent).toContain("7 seats. Charm 33%.");
  });

  it("shows a picture, name and price for each piece and for a bigger room", () => {
    const cards = [...document.querySelectorAll(".shop button")].map((card) => [card.querySelector("img")!.getAttribute("src"), card.textContent]);
    expect(cards).toEqual([
      ["table.png", "Table$80"],
      ["chair.png", "Chair$25"],
      ["coffee.png", "Coffee machine$400"],
      ["kitchen.png", "Kitchen bench$350"],
      ["plant.png", "Fiddle-leaf fig$45"],
      ["lamp.png", "Floor lamp$60"],
      ["room.png", "Bigger room$600"],
    ]);
  });

  it("says what the chosen piece is for", () => {
    button("Chair").click();
    expect(document.querySelector("#panel-build")!.textContent).toContain("Chair: must touch a table.");
    press("Escape");
    expect(document.querySelector("#panel-build")!.textContent).toContain("Click anything in the room");
  });

  it("stops selling room once it is as big as it goes", () => {
    builder.manage((business) => ({ ...business, cash: 5000 }));
    button("Bigger room").click();
    button("Bigger room").click();
    expect(button("Bigger room").textContent).toBe("Bigger roomAt its biggest");
    expect(button("Bigger room").disabled).toBe(true);
    expect(document.activeElement).toBe(floor);
  });
});

describe("marks on the bar", () => {
  const marked = (): string[] => NAMES.filter((name) => !button(name).querySelector<HTMLElement>(".mark")!.hidden);

  it("marks each button whose panel holds something the cafe can't open without", () => {
    expect(marked()).toEqual([]);
    builder.manage((business) => ({ ...business, staff: [], layout: { ...business.layout, pieces: business.layout.pieces.filter(({ type }) => type !== "chair") } }));
    expect(marked()).toEqual(["Staff"]);
    builder.expand();
    expect(marked()).toEqual(["Build", "Staff"]);
    expect(button("Staff").textContent).toBe("Staff, needed before opening");
    named("Hire a waiter").click();
    named("Hire a barista").click();
    expect(marked()).toEqual(["Build"]);
  });

  it("marks Menu when nothing is on it, and Stock when nothing on it can be made", () => {
    const { menu, stock } = builder.business;
    const none = Object.fromEntries(Object.entries(menu).map(([dish, { price }]) => [dish, { price, on: false }])) as typeof menu;
    builder.manage((business) => ({ ...business, menu: none }));
    expect(marked()).toEqual(["Menu"]);
    builder.manage((business) => ({ ...business, menu, stock: Object.fromEntries(Object.keys(stock).map((good) => [good, 0])) as typeof stock }));
    expect(marked()).toEqual(["Stock"]);
  });
});

/** The figures in the top-left sign that are on show. */
const figures = (): string[] =>
  [...document.querySelectorAll<HTMLElement>("#top dl > div")].filter((figure) => !figure.hidden).map((figure) => figure.textContent!);
/** The signs on show, of those that come and go with the day. */
const signs = (): string[] => ["bar", "foot", "clock", "speed"].filter((id) => !hidden(id));

describe("opening for the day", () => {
  it("swaps building for the day's figures and the speed controls", () => {
    expect(document.querySelector("#foot")!.textContent).toContain("About 17 guests today. Wages and rent come to $85.");
    expect(signs()).toEqual(["bar", "foot"]);
    expect(figures()).toEqual(["Day1", "Cash$700", "Reputation2.8 of 5 stars"]);
    button("Build").click();
    button("Fiddle-leaf fig").click();
    button("Open for the day").click();
    expect(signs()).toEqual(["clock", "speed"]);
    expect(figures()).toEqual(["Day1", "Cash$700", "Served0", "Unhappy0"]);
    expect(openPanels()).toEqual([]);
    expect(document.querySelector("#clock")!.textContent).toBe("8:00 amCloses 4 pm");
    expect(document.activeElement).toBe(button("1×"));
    click(1, 2);
    press("Enter", floor);
    expect(builder.business.layout.pieces).toHaveLength(14);
    button("Pause").click();
    expect(button("Pause").getAttribute("aria-pressed")).toBe("true");
    expect(game.speed).toBe(0);
  });

  it("sums the day up, then goes back to building on the next day", { timeout: 60_000 }, () => {
    button("Staff").click();
    button("Open for the day").click();
    let served = 0;
    while (!game.summary) {
      game.advance(1);
      if (!game.day) break;
      served = game.day.sales.length;
      expect(figures().slice(2)).toEqual([`Served${served}`, `Unhappy${game.day.complaints.length}`]);
    }
    expect(served).toBeGreaterThan(0);
    expect(signs()).toEqual([]);
    expect(openPanels()).toEqual([]);
    const dialog = document.querySelector("dialog")!;
    expect(dialog.open).toBe(true);
    for (const words of ["Day 1 is done", "Wages−$70", "Rent−$15", "Made today"]) expect(dialog.textContent).toContain(words);
    button("Get ready for day 2").click();
    expect(dialog.open).toBe(false);
    expect(signs()).toEqual(["bar", "foot"]);
    expect(figures()[2]).toMatch(/^Reputation/);
    expect(openPanels()).toEqual([]);
    expect(document.querySelector("#top")!.textContent).toContain(`Day2Cash${money(builder.business.cash)}`);
    expect(document.activeElement).toBe(button("Open for the day"));
  });
});

describe("reputation and debt", () => {
  const dialog = (): HTMLDialogElement => document.querySelector("dialog")!;
  const sellOut = (cash: number): void =>
    builder.manage((business) => ({ ...business, cash, stock: { ...business.stock, beans: 0, tea: 0, cake: 0, bread: 0 } }));

  it("explains what moved the reputation", { timeout: 60_000 }, () => {
    button("Open for the day").click();
    while (!game.summary) game.advance(1);
    const { after } = game.summary.reputation;
    expect(dialog().textContent).toMatch(new RegExp(`Reputation (up|down) 0\\.\\d to ${after.toFixed(1)} stars`));
    expect(dialog().textContent).toMatch(/Guests gave the day \d\.\d of 5 stars\./);
    expect(dialog().textContent).toMatch(/Too few plants and lamps: −0\.\d/);
    expect(document.querySelector("#top")!.textContent).toContain(`${after.toFixed(1)} of 5 stars`);
  });

  it("warns about debt, then closes the cafe and offers a new one", () => {
    sellOut(0);
    expect(button("Open for the day").disabled).toBe(true);
    button("Stay closed today, for $85").click();
    expect(dialog().textContent).toContain("You are in debt. 2 more days like this and the cafe closes.");
    expect(dialog().textContent).toContain("Reputation steady at 2.8 stars");
    button("Get ready for day 2").click();
    expect(document.querySelector("#foot")!.textContent).toContain("In debt for 1 of 3 days.");
    button("Stay closed today").click();
    expect(dialog().textContent).toContain("1 more day like this");
    button("Get ready for day 3").click();
    button("Stay closed today").click();
    expect(dialog().textContent).toContain("The cafe has closed3 days in debt in a row, −$255 at the end. You kept it going for 3 days");
    expect(dialog().textContent).toContain("Lost today$85");
    button("Start a new cafe").click();
    expect(dialog().open).toBe(false);
    expect(document.querySelector("#top")!.textContent).toContain("Day1Cash$700");
    expect(document.activeElement).toBe(button("Open for the day"));
  });
});

describe("managing the cafe", () => {
  const words = (id: string): string => document.querySelector(`#${id}`)!.textContent!;

  it("hires and lets go, following the wages, benches and what is missing", () => {
    button("Staff").click();
    named("Hire a barista").click();
    expect(words("panel-staff")).toContain("TomBarista, $25 a day. Has no coffee machine to work at");
    expect(words("foot")).toContain("Wages and rent come to $110.");
    named("Let Tom go").click();
    expect(document.activeElement).toBe(named("Let Mei go"));
    named("Let Kofi go").click();
    expect(words("panel-staff")).toContain("1 kitchen bench with no cook.");
    named("Let Mei go").click();
    expect(words("foot")).toContain("Before you open:Hire a waiter");
    expect(button("Open for the day").disabled).toBe(true);
    for (let hired = 0; hired < 9; hired++) named("Hire a waiter").click();
    expect(builder.business.staff).toHaveLength(10);
    expect(new Set(builder.business.staff.map(({ name }) => name)).size).toBe(10);
    expect(named("Hire a waiter").disabled).toBe(true);
    expect(button("Open for the day").disabled).toBe(false);
  });

  it("puts dishes on and off the menu and says how guests see each price", () => {
    button("Menu").click();
    const row = (): string => document.querySelector("#panel-menu .row")!.textContent!;
    expect(row()).toBe("Flat white−$5.50+Guests find this fairCosts $1");
    named("Raise the price of Flat white").click();
    named("Raise the price of Flat white").click();
    expect(row()).toContain("$6.50+Guests find this dear");
    for (let step = 0; step < 5; step++) named("Raise the price of Flat white").click();
    expect(row()).toContain("$9+Guests will walk out");
    for (let step = 0; step < 20; step++) named("Lower the price of Flat white").click();
    expect(row()).toContain("$0.50+Guests find this a bargain");
    expect(document.activeElement).toBe(named("Raise the price of Flat white"));
    document.querySelector<HTMLInputElement>("#panel-menu input")!.click();
    expect(row()).toContain("Not on the menu");
    expect(builder.business.menu.flatwhite.on).toBe(false);
  });

  it("orders stock the player can pay for", () => {
    button("Stock").click();
    expect(words("panel-stock")).toContain("Eggs0 left, running low. $1.60 each.");
    expect(button("Nothing to order yet").disabled).toBe(true);
    named("Order more: Eggs").click();
    named("Order more: Eggs").click();
    named("Order fewer: Eggs").click();
    button("Order for $8").click();
    expect(words("panel-stock")).toContain("Eggs5 left. $1.60 each.");
    expect(words("top")).toContain("$692");
    expect(words("tip")).toBe("Stock delivered");
    for (let step = 0; step < 70; step++) named("Order more: Carrot cake slices").click();
    expect(button("Not enough cash for this order").disabled).toBe(true);
  });

  it("warns while open when something on the menu is running low", () => {
    builder.manage((business) => ({ ...business, stock: { ...business.stock, cheese: 2 } }));
    button("Open for the day").click();
    expect(words("alerts")).toBe("Running low: cheese");
    expect(document.querySelector<HTMLElement>("#alerts p")!.hidden).toBe(false);
    game.day = { ...game.day!, stock: { ...game.day!.stock, cheese: 20 } };
    game.setSpeed(1);
    expect(document.querySelector<HTMLElement>("#alerts p")!.hidden).toBe(true);
  });

  it("shows the latest complaints for a while, and none once the day is over", () => {
    const complaints = (): string[] => [...document.querySelectorAll('#alerts [role="log"] p')].map((note) => note.textContent!);
    const at = (clock: number, ...reasons: Day["complaints"]): void => {
      game.day = { ...game.day!, clock, complaints: reasons };
      game.setSpeed(1);
    };
    button("Open for the day").click();
    at(10, "Waited too long");
    expect(complaints()).toEqual(["A guest left: waited too long"]);
    at(20, "Waited too long", "No free seat");
    expect(complaints()).toEqual(["A guest left: waited too long", "A guest left: no free seat"]);
    at(31, "Waited too long", "No free seat");
    expect(complaints()).toEqual(["A guest left: no free seat"]);
    at(32, "Waited too long", "No free seat", "No free seat", "No free seat", "Waited too long");
    expect(complaints()).toEqual(["A guest left: no free seat", "A guest left: no free seat", "A guest left: waited too long"]);
    game.day = undefined;
    game.setSpeed(1);
    expect(complaints()).toEqual([]);
  });
});

describe("money", () => {
  it("shows cents only when there are some", () => {
    expect([1200, 5.5, -260].map(money)).toEqual(["$1,200", "$5.50", "−$260"]);
  });
});
