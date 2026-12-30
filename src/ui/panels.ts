import type { Builder } from "../cafe/builder";
import { canAfford, canExpand, EXPANSION, sellingPrice, SHOP } from "../cafe/business";
import type { PieceType } from "../cafe/layout";
import { element, money } from "./dom";

interface Places {
  header: HTMLElement;
  body: HTMLElement;
  tip: HTMLElement;
  pick: HTMLElement;
  /** Where the keyboard goes to choose a tile. */
  floor: HTMLElement;
}

function drawHeader(header: HTMLElement, builder: Builder): void {
  const list = element("dl");
  const figure = (name: string): HTMLElement => {
    const value = element("dd");
    list.append(element("div", {}, element("dt", { textContent: name }), value));
    return value;
  };
  const [day, cash, reputation] = ["Day", "Cash", "Reputation"].map(figure);
  header.append(list);
  builder.onChange(() => {
    const { business } = builder;
    day.textContent = String(business.day);
    cash.textContent = money(business.cash);
    cash.className = business.cash < 0 ? "bad" : "";
    reputation.textContent = `${business.reputation.toFixed(1)} of 5 stars`;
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
    element("h2", { textContent: "Build" }),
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
    const seats = builder.floor.seats.length;
    summary.textContent = `${seats} ${seats === 1 ? "seat" : "seats"}. Click anything in the room to move, turn or sell it.`;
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
    const words = notice?.text ?? "";
    if (text.textContent !== words) text.textContent = words;
  });
}

export function drawPanels({ header, body, tip, pick, floor }: Places, builder: Builder): void {
  drawHeader(header, builder);
  drawBuildPanel(body, floor, builder);
  drawPicked(pick, floor, builder);
  drawTip(tip, builder);
}
