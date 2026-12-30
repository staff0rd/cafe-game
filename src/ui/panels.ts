import type { Builder } from "../cafe/builder";
import { canAfford, canExpand, EXPANSION, sellingPrice, SHOP } from "../cafe/business";
import type { Game } from "../cafe/game";
import type { PieceType } from "../cafe/layout";
import { charmOf } from "../cafe/reputation";
import { count, element, money, write } from "./dom";
import { icon } from "./icons";
import { drawMenuPanel } from "./menu";
import { drawStaffPanel } from "./staff";
import { drawStockPanel } from "./stock";
import { drawBar } from "./tabs";

export type Pictures = Record<PieceType | "room", string>;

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
  const stars = element("span");
  reputation.append(stars, icon("star"), element("span", { className: "unseen", textContent: " of 5 stars" }));
  header.append(list);
  game.onChange(() => {
    const { cash: held, day: trading, builder: { business } } = game;
    write(day, String(business.day));
    write(cash, money(held));
    cash.className = held < 0 ? "bad" : "";
    write(stars, business.reputation.toFixed(1));
    reputation.parentElement!.hidden = Boolean(trading);
    served.parentElement!.hidden = unhappy.parentElement!.hidden = !trading;
    if (!trading) return;
    write(served, String(trading.sales.length));
    write(unhappy, String(trading.complaints.length));
    unhappy.className = trading.complaints.length > 0 ? "bad" : "";
  });
}

function drawBuildPanel(
  { panel, title, floor }: { panel: HTMLElement; title: HTMLElement; floor: HTMLElement },
  builder: Builder,
  pictures: Pictures,
): void {
  const shop = element("div", { className: "shop" });
  const addCard = (picture: keyof Pictures, name: string, cost: number, act: () => void): { button: HTMLButtonElement; price: HTMLElement } => {
    const price = element("b", { textContent: money(cost) });
    const button = element("button", { type: "button" }, element("img", { src: pictures[picture], alt: "" }), element("span", { textContent: name }), price);
    button.addEventListener("click", act);
    shop.append(button);
    return { button, price };
  };
  const buttons = (Object.keys(SHOP) as PieceType[]).map((type) => {
    const { name, cost, note } = SHOP[type];
    const { button } = addCard(type, name, cost, () => {
      builder.take(type);
      if (builder.held) floor.focus({ preventScroll: true });
    });
    button.title = note;
    return { type, button };
  });
  const expand = addCard("room", "Bigger room", EXPANSION.cost, () => {
    builder.expand();
    if (expand.button.disabled) floor.focus({ preventScroll: true });
  });
  const summary = element("p", { className: "soft" });
  title.after(summary);
  panel.append(shop);

  builder.onChange(() => {
    const { business, held, moving } = builder;
    const chosen = moving ? undefined : held?.type;
    for (const { type, button } of buttons) {
      button.disabled = !canAfford(business, type);
      button.setAttribute("aria-pressed", String(chosen === type));
    }
    const { cols } = business.layout;
    const biggest = cols >= EXPANSION.mostCols;
    expand.button.disabled = !canExpand(business);
    expand.button.title = biggest ? "" : `Two more columns, ${cols} to ${cols + EXPANSION.cols} tiles wide`;
    write(expand.price, biggest ? "At its biggest" : money(EXPANSION.cost));
    const advice = chosen ? `${SHOP[chosen].name}: ${SHOP[chosen].note.toLowerCase()}.` : "Click anything in the room to move, turn or sell it.";
    write(summary, `${count(builder.service.seats.length, "seat")}. Charm ${Math.round(charmOf(business.layout) * 100)}%. ${advice}`);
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
export function drawPanels({ header, bar, panels, tip, pick, floor }: Places, game: Game, pictures: Pictures): () => void {
  const { builder } = game;
  drawHeader(header, game);
  const closePanel = drawBar({ bar, panels }, game, [
    { id: "build", name: "Build", draw: (panel, title) => drawBuildPanel({ panel, title, floor }, builder, pictures) },
    { id: "staff", name: "Staff", draw: (panel) => drawStaffPanel(panel, builder) },
    { id: "menu", name: "Menu", draw: (panel) => drawMenuPanel(panel, builder) },
    { id: "stock", name: "Stock", draw: (panel) => drawStockPanel(panel, builder) },
  ]);
  drawPicked(pick, floor, builder);
  drawTip(tip, builder);
  return closePanel;
}
