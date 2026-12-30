import type { Builder } from "../cafe/builder";
import { canAfford, canExpand, EXPANSION, sellingPrice, SHOP } from "../cafe/business";
import type { Game } from "../cafe/game";
import type { PieceType } from "../cafe/layout";
import { charmOf } from "../cafe/reputation";
import { count, element, money, write } from "./dom";
import { drawMenuPanel } from "./menu";
import { drawStaffPanel } from "./staff";
import { drawStockPanel } from "./stock";
import { drawBar } from "./tabs";

interface Places {
  header: HTMLElement;
  bar: HTMLElement;
  panels: HTMLElement;
  tip: HTMLElement;
  pick: HTMLElement;
  /** Where the keyboard goes to choose a tile. */
  floor: HTMLElement;
}

function drawHeader(header: HTMLElement, game: Game): void {
  const list = element("dl");
  const figure = (name: string): HTMLElement => {
    const value = element("dd");
    list.append(element("div", {}, element("dt", { textContent: name }), value));
    return value;
  };
  const [day, cash, reputation, served, unhappy] = ["Day", "Cash", "Reputation", "Served", "Unhappy"].map(figure);
  header.append(list);
  game.onChange(() => {
    const { cash: held, day: trading, builder: { business } } = game;
    write(day, String(business.day));
    write(cash, money(held));
    cash.className = held < 0 ? "bad" : "";
    write(reputation, `${business.reputation.toFixed(1)} of 5 stars`);
    reputation.parentElement!.hidden = Boolean(trading);
    served.parentElement!.hidden = unhappy.parentElement!.hidden = !trading;
    if (!trading) return;
    write(served, String(trading.sales.length));
    write(unhappy, String(trading.complaints.length));
    unhappy.className = trading.complaints.length > 0 ? "bad" : "";
  });
}

function drawBuildPanel(body: HTMLElement, floor: HTMLElement, builder: Builder): void {
  const shop = element("div", { className: "shop" });
  const buttons = (Object.keys(SHOP) as PieceType[]).map((type) => {
    const { name, cost, note } = SHOP[type];
    const button = element("button", { type: "button" }, element("b", { textContent: name }), money(cost), element("span", { textContent: note }));
    button.addEventListener("click", () => {
      builder.take(type);
      if (builder.held) floor.focus({ preventScroll: true });
    });
    shop.append(button);
    return { type, button };
  });

  const bigger = element("p", { className: "soft" });
  const expand = element("button", { type: "button", textContent: money(EXPANSION.cost) });
  expand.setAttribute("aria-label", `Make the room bigger for ${money(EXPANSION.cost)}`);
  expand.addEventListener("click", () => {
    builder.expand();
    if (expand.disabled) floor.focus({ preventScroll: true });
  });
  const summary = element("p", { className: "soft" });
  body.append(
    shop,
    element("div", { className: "row" }, element("div", {}, element("h3", { textContent: "Make the room bigger" }), bigger), expand),
    summary,
  );

  builder.onChange(() => {
    const { business, held, moving } = builder;
    for (const { type, button } of buttons) {
      button.disabled = !canAfford(business, type);
      button.setAttribute("aria-pressed", String(held?.type === type && !moving));
    }
    const { cols } = business.layout;
    bigger.textContent =
      cols >= EXPANSION.mostCols ? "The room is as big as it goes." : `Two more columns, ${cols} to ${cols + EXPANSION.cols} tiles wide.`;
    expand.disabled = !canExpand(business);
    summary.textContent = `${count(builder.service.seats.length, "seat")}. Charm ${Math.round(charmOf(business.layout) * 100)}%. Click anything in the room to move, turn or sell it.`;
  });
}

function drawPicked(pick: HTMLElement, floor: HTMLElement, builder: Builder): void {
  const name = element("b");
  const action = (textContent: string, act: () => void, leaves: boolean): HTMLButtonElement => {
    const button = element("button", { type: "button", textContent });
    button.addEventListener("click", () => {
      act();
      if (leaves) floor.focus({ preventScroll: true });
    });
    return button;
  };
  const sell = action("Sell", () => builder.sell(), true);
  pick.append(name, action("Move", () => builder.move(), true), action("Turn", () => builder.turn(), false), sell);
  builder.onChange(() => {
    const { picked } = builder;
    pick.hidden = !picked;
    if (!picked) return;
    name.textContent = SHOP[picked.type].name;
    sell.textContent = `Sell for ${money(sellingPrice(picked.type))}`;
  });
}

function drawTip(tip: HTMLElement, builder: Builder): void {
  const text = element("span");
  tip.append(text);
  builder.onChange(() => {
    const { notice } = builder;
    text.hidden = !notice;
    text.className = notice?.bad ? "no" : "";
    write(text, notice?.text ?? "");
  });
}

/** Draws everything for managing the cafe, and returns what closes the open panel. */
export function drawPanels({ header, bar, panels, tip, pick, floor }: Places, game: Game): () => void {
  const { builder } = game;
  drawHeader(header, game);
  const closePanel = drawBar({ bar, panels }, builder, [
    { name: "Build", draw: (panel) => drawBuildPanel(panel, floor, builder) },
    { name: "Staff", draw: (panel) => drawStaffPanel(panel, builder) },
    { name: "Menu", draw: (panel) => drawMenuPanel(panel, builder) },
    { name: "Stock", draw: (panel) => drawStockPanel(panel, builder) },
  ]);
  drawPicked(pick, floor, builder);
  drawTip(tip, builder);
  return closePanel;
}
